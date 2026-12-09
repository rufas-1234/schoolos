import { and, asc, desc, eq, inArray, isNull, lte } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  permissions,
  rolePermissions,
  roles,
  schoolCommunications,
  schools,
  staffMembers,
  subscriptionInvoices,
  user,
  userRoles,
  userStudentLinks,
} from "@/db/schema";
import { requireSchoolMember } from "@/lib/access-control";
import { auth } from "@/lib/auth";
import { isMultiSchoolEnabled } from "@/lib/school-context-policy";
import { getVisibleNoticeAudiences } from "@/lib/notification-policy";
import { isPlatformAdminEmail } from "@/lib/platform-admin-policy";

export const dynamic = "force-dynamic";

const categoryLabels: Record<string, string> = {
  announcement: "Announcement",
  circular: "Circular",
  invitation: "Invitation",
  letter: "Formal letter",
  meeting_notice: "Meeting notice",
  memo: "Internal memo",
};

function dateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}

async function getPlatformNotifications() {
  const now = new Date();
  const [pendingSchools, overdueInvoices] = await Promise.all([
    db.select({
      id: schools.publicId,
      name: schools.name,
      createdAt: schools.createdAt,
    }).from(schools).where(and(
      eq(schools.status, "pending"),
      eq(schools.isPracticeWorkspace, false),
      isNull(schools.archivedAt),
      isNull(schools.deletedAt),
    )).orderBy(asc(schools.createdAt)).limit(5),
    db.select({
      id: subscriptionInvoices.publicId,
      invoiceNumber: subscriptionInvoices.invoiceNumber,
      dueAt: subscriptionInvoices.dueAt,
      schoolName: schools.name,
    }).from(subscriptionInvoices)
      .innerJoin(schools, eq(schools.id, subscriptionInvoices.schoolId))
      .where(and(
        eq(subscriptionInvoices.status, "open"),
        lte(subscriptionInvoices.dueAt, now),
        eq(schools.isPracticeWorkspace, false),
        isNull(schools.archivedAt),
        isNull(schools.deletedAt),
      )).orderBy(asc(subscriptionInvoices.dueAt)).limit(5),
  ]);

  return [
    ...pendingSchools.map((school) => ({
      id: `school-${school.id}`,
      title: "School awaiting review",
      summary: `${school.name} is waiting for approval.`,
      category: "Workspace review",
      date: dateOnly(school.createdAt),
      href: "/platform/schools?status=pending#workspace-list",
    })),
    ...overdueInvoices.map((invoice) => ({
      id: `invoice-${invoice.id}`,
      title: `Overdue invoice ${invoice.invoiceNumber}`,
      summary: `${invoice.schoolName} has an unpaid invoice past its due date.`,
      category: "Subscription billing",
      date: dateOnly(invoice.dueAt),
      href: "/platform/subscriptions#platform-invoices",
    })),
  ];
}

async function getSchoolNotifications(userId: string) {
  const context = await requireSchoolMember();
  const [staff, links, grantedPermissions] = await Promise.all([
    db.select({ id: staffMembers.id }).from(staffMembers).where(and(
      eq(staffMembers.schoolId, context.schoolId),
      eq(staffMembers.linkedUserId, userId),
    )).limit(1),
    db.select({ accessType: userStudentLinks.accessType }).from(userStudentLinks).where(and(
      eq(userStudentLinks.schoolId, context.schoolId),
      eq(userStudentLinks.userId, userId),
    )),
    db.select({ key: permissions.key }).from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .innerJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(and(
        eq(userRoles.membershipId, context.membershipId),
        eq(roles.schoolId, context.schoolId),
      )),
  ]);
  const permissionKeys = grantedPermissions.map((permission) => permission.key);
  const canManageCommunications = [
    "communications.manage",
    "roles.manage",
    "school.settings.manage",
  ].some((permission) => permissionKeys.includes(permission));
  const enabledAccessTypes = links
    .map((link) => link.accessType)
    .filter((accessType) =>
      (accessType !== "student" || context.studentPortalEnabled) &&
      (accessType !== "parent" || context.parentPortalEnabled),
    );
  const audiences = getVisibleNoticeAudiences({
    isStaff: staff.length > 0,
    accessTypes: enabledAccessTypes,
    canManageCommunications,
  });
  const records = await db.select({
    id: schoolCommunications.publicId,
    title: schoolCommunications.title,
    subject: schoolCommunications.subject,
    category: schoolCommunications.category,
    issueDate: schoolCommunications.issueDate,
  }).from(schoolCommunications).where(and(
    eq(schoolCommunications.schoolId, context.schoolId),
    eq(schoolCommunications.status, "published"),
    inArray(schoolCommunications.audience, audiences),
  )).orderBy(desc(schoolCommunications.publishedAt), desc(schoolCommunications.issueDate)).limit(10);

  return records.map((record) => ({
    id: record.id,
    title: record.title,
    summary: record.subject,
    category: categoryLabels[record.category] ?? "School notice",
    date: record.issueDate,
    href: canManageCommunications
      ? `/admin/communications/${record.id}/print`
      : `/portal/communications#portal-communication-${record.id}`,
  }));
}

export async function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get("scope");
  if (scope !== "school" && scope !== "platform") {
    return Response.json({ error: "Choose a valid notification scope." }, { status: 400 });
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return Response.json({ error: "Sign in to view notifications." }, { status: 401 });
  }
  const [activeUser] = await db.select({
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
  }).from(user).where(eq(user.id, session.user.id)).limit(1);
  if (!activeUser?.isActive) {
    return Response.json({ error: "This account cannot view notifications." }, { status: 401 });
  }
  if (activeUser.mustChangePassword) {
    return Response.json({ error: "Update your password before viewing notifications." }, { status: 403 });
  }

  if (scope === "platform") {
    if (!isMultiSchoolEnabled() || !isPlatformAdminEmail(session.user.email)) {
      return Response.json({ error: "Platform administrator access is required." }, { status: 403 });
    }
    const items = await getPlatformNotifications();
    return Response.json({ items }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const items = await getSchoolNotifications(session.user.id);
  return Response.json({ items }, { headers: { "Cache-Control": "private, no-store" } });
}
