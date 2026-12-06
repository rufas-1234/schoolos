import Link from "next/link";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { AdminActionDialog, AdminDataTable, AdminRecordDialog, type AdminTableColumn, type AdminTableRow } from "@/components/admin-data-table";
import { db } from "@/db";
import {
  examReportSignatures,
  examTeacherSignatures,
  schoolCommunications,
  schoolSignatureFiles,
  teachers,
  uploadedFiles,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { capitalizeWords } from "@/lib/capitalize-words";
import { CommunicationEditorForm, ArchiveCommunicationForm, type CommunicationEditorValues } from "./communication-forms";

const categoryLabels: Record<string, string> = {
  letter: "FORMAL LETTER",
  announcement: "Announcement",
  meeting_notice: "Meeting notice",
  circular: "Circular",
  memo: "Internal memo",
  invitation: "Invitation",
  other: "Other document",
};

const audienceLabels: Record<string, string> = {
  all: "Whole school",
  staff: "Staff",
  students: "Students",
  parents: "Parents and guardians",
};

const columns: AdminTableColumn[] = [
  { key: "reference", label: "Reference" },
  { key: "title", label: "Title" },
  { key: "subject", label: "Subject" },
  { key: "type", label: "Type" },
  { key: "audience", label: "Audience" },
  { key: "issueDate", label: "Issue date" },
  { key: "status", label: "Status" },
];

function schoolDate(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export default async function CommunicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string }>;
}) {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const params = await searchParams;
  const initialQuery = params.q?.trim().slice(0, 120) ?? "";
  const creatingNotice = params.action === "create-notice";
  const [records, reportSignatures, teacherSignatures, communicationSignatures, librarySignatures] = await Promise.all([
    db.select().from(schoolCommunications)
      .where(eq(schoolCommunications.schoolId, context.schoolId))
      .orderBy(desc(schoolCommunications.issueDate), desc(schoolCommunications.createdAt))
      .limit(1000),
    db.select({
      publicId: uploadedFiles.publicId,
      fileName: uploadedFiles.fileName,
      role: examReportSignatures.role,
    }).from(examReportSignatures)
      .innerJoin(uploadedFiles, and(
        eq(uploadedFiles.storageKey, examReportSignatures.storageKey),
        eq(uploadedFiles.schoolId, examReportSignatures.schoolId),
      ))
      .where(and(
        eq(examReportSignatures.schoolId, context.schoolId),
        inArray(examReportSignatures.role, ["headteacher", "director_of_studies"]),
      )),
    db.select({
      publicId: uploadedFiles.publicId,
      fileName: uploadedFiles.fileName,
      firstName: teachers.firstName,
      lastName: teachers.lastName,
      createdAt: examTeacherSignatures.createdAt,
    }).from(examTeacherSignatures)
      .innerJoin(teachers, and(
        eq(teachers.id, examTeacherSignatures.teacherId),
        eq(teachers.schoolId, examTeacherSignatures.schoolId),
      ))
      .innerJoin(uploadedFiles, and(
        eq(uploadedFiles.storageKey, examTeacherSignatures.storageKey),
        eq(uploadedFiles.schoolId, examTeacherSignatures.schoolId),
      ))
      .where(eq(examTeacherSignatures.schoolId, context.schoolId))
      .orderBy(desc(examTeacherSignatures.createdAt), desc(examTeacherSignatures.id))
      .limit(250),
    db.selectDistinct({
      publicId: uploadedFiles.publicId,
      fileName: uploadedFiles.fileName,
    }).from(schoolCommunications)
      .innerJoin(uploadedFiles, and(
        eq(uploadedFiles.schoolId, schoolCommunications.schoolId),
        or(
          eq(uploadedFiles.publicId, schoolCommunications.signerOneSignatureFilePublicId),
          eq(uploadedFiles.publicId, schoolCommunications.signerTwoSignatureFilePublicId),
          eq(uploadedFiles.publicId, schoolCommunications.signerThreeSignatureFilePublicId),
        ),
      ))
      .where(eq(schoolCommunications.schoolId, context.schoolId))
      .limit(250),
    db.select({
      publicId: uploadedFiles.publicId,
      fileName: uploadedFiles.fileName,
    }).from(schoolSignatureFiles)
      .innerJoin(uploadedFiles, and(
        eq(uploadedFiles.id, schoolSignatureFiles.uploadedFileId),
        eq(uploadedFiles.schoolId, schoolSignatureFiles.schoolId),
      ))
      .where(eq(schoolSignatureFiles.schoolId, context.schoolId))
      .orderBy(desc(schoolSignatureFiles.createdAt))
      .limit(250),
  ]);
  const signatureLabels = new Map([
    ["headteacher", "Headteacher"],
    ["director_of_studies", "Director of Studies"],
  ]);
  const savedSignaturesById = new Map([
    ...reportSignatures.map((signature) => ({
      publicId: signature.publicId,
      label: `${signatureLabels.get(signature.role) ?? "School"} · ${signature.fileName}`,
    })),
    ...teacherSignatures.map((signature) => ({
      publicId: signature.publicId,
      label: `${signature.firstName} ${signature.lastName} · ${signature.fileName}`,
    })),
    ...communicationSignatures.map((signature) => ({
      publicId: signature.publicId,
      label: `Communication signature · ${signature.fileName}`,
    })),
    ...librarySignatures.map((signature) => ({
      publicId: signature.publicId,
      label: `Uploaded signature · ${signature.fileName}`,
    })),
  ].map((signature) => [signature.publicId, signature] as const));
  const savedSignatures = [...savedSignaturesById.values()];

  const rows: AdminTableRow[] = records.map((record) => ({
    id: record.publicId,
    values: {
      reference: record.referenceNumber,
      title: capitalizeWords(record.title),
      subject: capitalizeWords(record.subject),
      type: categoryLabels[record.category] ?? "Other document",
      audience: audienceLabels[record.audience] ?? "Whole school",
      issueDate: record.issueDate,
      status: record.status[0]?.toLocaleUpperCase() + record.status.slice(1),
    },
    searchableText: [record.referenceNumber, record.title, record.subject, record.recipientName, record.recipientDetails, record.body, categoryLabels[record.category], audienceLabels[record.audience], record.status].filter(Boolean).join(" "),
    actions: <div className="flex flex-wrap items-center gap-2">
      <Link href={`/admin/communications/${record.publicId}/print`} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50">Print / PDF</Link>
      {record.status === "draft" && <AdminRecordDialog title={`Edit ${record.referenceNumber}`}>
        <CommunicationEditorForm
          defaultIssueDate={schoolDate(context.schoolTimezone)}
          initial={record as CommunicationEditorValues}
          savedSignatures={savedSignatures}
        />
      </AdminRecordDialog>}
      {record.status !== "archived" && <ArchiveCommunicationForm publicId={record.publicId} title={record.title} />}
    </div>,
  }));

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-violet-700">School workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Letters and notices</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">Create formal correspondence, announcements, meeting notices, circulars, memos, and invitations with a consistent school letterhead and printable signatures.</p>
        </div>
        <AdminActionDialog
          label={creatingNotice ? "Create a notice" : "Create document"}
          title={creatingNotice ? "Create a school notice" : "Create a school document"}
          openWhenSearchParam={{ name: "action", value: "create-notice" }}
          className="w-[min(96vw,64rem)]"
        >
          <CommunicationEditorForm
            defaultCategory={creatingNotice ? "announcement" : undefined}
            defaultIssueDate={schoolDate(context.schoolTimezone)}
            savedSignatures={savedSignatures}
          />
        </AdminActionDialog>
      </header>
      <section className="rounded-2xl border border-violet-100 bg-violet-50 p-4 text-sm leading-6 text-violet-950">
        <strong>Publication workflow:</strong> Save drafts while preparing a document. Publishing marks it as an official school communication and makes it available for printing. Archived records stay in the register for reference.
      </section>
      <AdminDataTable
        title="School communications"
        mobileCardView
        columns={columns}
        rows={rows}
        initialQuery={initialQuery}
        filters={[{
          key: "type",
          label: "document type",
          options: [...new Set(records.map((record) => record.category))].map((category) => ({
            value: categoryLabels[category] ?? "Other document",
            label: categoryLabels[category] ?? "Other document",
          })),
        }, {
          key: "status",
          label: "status",
          options: [...new Set(records.map((record) => record.status))].map((status) => ({
            value: status[0]?.toLocaleUpperCase() + status.slice(1),
            label: status[0]?.toLocaleUpperCase() + status.slice(1),
          })),
        }]}
        emptyMessage="No letters or notices have been created yet. Create a document to begin."
      />
    </main>
  );
}
