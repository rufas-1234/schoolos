import {
  bigint,
  boolean,
  date,
  decimal,
  foreignKey,
  index,
  int,
  json,
  mysqlTable,
  timestamp,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { schoolWorkspaceStatuses } from "../lib/school-lifecycle-policy";
import type {
  FeeStructureBillingCategory,
  StudentBillingCategory,
} from "../lib/fee-structure-targeting";

const id = () => bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey();
const createdAt = () => timestamp("createdAt").notNull().defaultNow();
const updatedAt = () => timestamp("updatedAt").notNull().defaultNow().onUpdateNow();

export const user = mysqlTable("user", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: varchar("image", { length: 2048 }),
  isActive: boolean("isActive").notNull().default(true),
  mustChangePassword: boolean("mustChangePassword").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = mysqlTable(
  "session",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    expiresAt: timestamp("expiresAt").notNull(),
    token: varchar("token", { length: 255 }).notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: varchar("ipAddress", { length: 255 }),
    userAgent: varchar("userAgent", { length: 1000 }),
    userId: varchar("userId", { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const authKnownDevices = mysqlTable(
  "authKnownDevices",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("userId", { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    deviceHash: varchar("deviceHash", { length: 64 }).notNull(),
    userAgent: varchar("userAgent", { length: 500 }),
    firstSeenAt: timestamp("firstSeenAt").notNull().defaultNow(),
    lastSeenAt: timestamp("lastSeenAt").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("authKnownDevices_user_device_uq").on(table.userId, table.deviceHash),
    index("authKnownDevices_userId_idx").on(table.userId),
  ],
);

export const account = mysqlTable(
  "account",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    accountId: varchar("accountId", { length: 255 }).notNull(),
    providerId: varchar("providerId", { length: 100 }).notNull(),
    userId: varchar("userId", { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: varchar("accessToken", { length: 4096 }),
    refreshToken: varchar("refreshToken", { length: 4096 }),
    idToken: varchar("idToken", { length: 4096 }),
    accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
    refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
    scope: varchar("scope", { length: 2000 }),
    password: varchar("password", { length: 255 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = mysqlTable(
  "verification",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: varchar("value", { length: 2048 }).notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const rateLimit = mysqlTable("rateLimit", {
  id: varchar("id", { length: 36 }).primaryKey(),
  key: varchar("key", { length: 255 }).notNull().unique(),
  count: int("count").notNull(),
  lastRequest: bigint("lastRequest", { mode: "number" }).notNull(),
});

export const platformBranding = mysqlTable("platform_branding", {
  id: int("id", { unsigned: true }).primaryKey().default(1),
  logoObjectKey: varchar("logoObjectKey", { length: 2048 }),
  logoFileName: varchar("logoFileName", { length: 160 }),
  logoContentType: varchar("logoContentType", { length: 100 }),
  updatedBy: varchar("updatedBy", { length: 36 }).references(() => user.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export const schools = mysqlTable("schools", {
  id: id(),
  publicId: varchar("publicId", { length: 36 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 40 }),
  address: varchar("address", { length: 1000 }),
  motto: varchar("motto", { length: 500 }),
  logoUrl: varchar("logoUrl", { length: 2048 }),
  sidebarColor: varchar("sidebarColor", { length: 20 }).notNull().default("none"),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  timezone: varchar("timezone", { length: 100 }).notNull().default("UTC"),
  studentPortalEnabled: boolean("studentPortalEnabled").notNull().default(true),
  parentPortalEnabled: boolean("parentPortalEnabled").notNull().default(true),
  status: varchar("status", { length: 20 }).notNull().default(schoolWorkspaceStatuses.active),
  approvedAt: timestamp("approvedAt"),
  approvedBy: varchar("approvedBy", { length: 36 }).references(() => user.id),
  archivedAt: timestamp("archivedAt"),
  archivedBy: varchar("archivedBy", { length: 36 }).references(() => user.id),
  suspendedAt: timestamp("suspendedAt"),
  suspensionEndsOn: date("suspensionEndsOn", { mode: "string" }),
  suspensionReason: varchar("suspensionReason", { length: 1000 }),
  suspendedBy: varchar("suspendedBy", { length: 36 }).references(() => user.id),
  deletedAt: timestamp("deletedAt"),
  isPracticeWorkspace: boolean("isPracticeWorkspace").notNull().default(false),
  practiceParentSchoolId: bigint("practiceParentSchoolId", { mode: "number", unsigned: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  foreignKey({
    columns: [table.practiceParentSchoolId],
    foreignColumns: [table.id],
    name: "schools_practice_parent_fk",
  }),
  index("schools_practice_parent_idx").on(table.practiceParentSchoolId),
]);

export const schoolSmtpSettings = mysqlTable(
  "school_smtp_settings",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    host: varchar("host", { length: 255 }).notNull(),
    port: int("port", { unsigned: true }).notNull(),
    username: varchar("username", { length: 320 }).notNull(),
    encryptedPassword: varchar("encryptedPassword", { length: 2048 }).notNull(),
    fromName: varchar("fromName", { length: 160 }).notNull(),
    fromEmail: varchar("fromEmail", { length: 320 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_smtp_settings_school_uq").on(table.schoolId),
  ],
);

export const schoolCommunications = mysqlTable(
  "school_communications",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    referenceNumber: varchar("referenceNumber", { length: 32 }).notNull(),
    category: varchar("category", { length: 32 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    title: varchar("title", { length: 255 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    recipientName: varchar("recipientName", { length: 255 }),
    recipientDetails: varchar("recipientDetails", { length: 1000 }),
    audience: varchar("audience", { length: 24 }).notNull().default("all"),
    issueDate: date("issueDate", { mode: "string" }).notNull(),
    eventDate: date("eventDate", { mode: "string" }),
    eventTime: varchar("eventTime", { length: 40 }),
    eventLocation: varchar("eventLocation", { length: 255 }),
    body: text("body").notNull(),
    footerNote: varchar("footerNote", { length: 500 }),
    signerOneName: varchar("signerOneName", { length: 255 }),
    signerOneTitle: varchar("signerOneTitle", { length: 160 }),
    signerOneSignatureFilePublicId: varchar("signerOneSignatureFilePublicId", { length: 36 }),
    signerTwoName: varchar("signerTwoName", { length: 255 }),
    signerTwoTitle: varchar("signerTwoTitle", { length: 160 }),
    signerTwoSignatureFilePublicId: varchar("signerTwoSignatureFilePublicId", { length: 36 }),
    signerThreeName: varchar("signerThreeName", { length: 255 }),
    signerThreeTitle: varchar("signerThreeTitle", { length: 160 }),
    signerThreeSignatureFilePublicId: varchar("signerThreeSignatureFilePublicId", { length: 36 }),
    createdBy: varchar("createdBy", { length: 36 }).references(() => user.id, { onDelete: "set null" }),
    updatedBy: varchar("updatedBy", { length: 36 }).references(() => user.id, { onDelete: "set null" }),
    publishedBy: varchar("publishedBy", { length: 36 }).references(() => user.id, { onDelete: "set null" }),
    publishedAt: timestamp("publishedAt"),
    archivedAt: timestamp("archivedAt"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_communications_school_reference_uq").on(table.schoolId, table.referenceNumber),
    index("school_communications_school_status_idx").on(table.schoolId, table.status, table.issueDate),
    index("school_communications_school_category_idx").on(table.schoolId, table.category, table.issueDate),
  ],
);

export const subscriptionPlans = mysqlTable(
  "subscription_plans",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    code: varchar("code", { length: 48 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: varchar("description", { length: 1000 }),
    billingInterval: varchar("billingInterval", { length: 20 }).notNull().default("monthly"),
    pricingModel: varchar("pricingModel", { length: 20 }).notNull().default("flat"),
    currency: varchar("currency", { length: 3 }).notNull().default("KES"),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
    studentLimit: int("studentLimit", { unsigned: true }),
    branchLimit: int("branchLimit", { unsigned: true }),
    trialDays: int("trialDays", { unsigned: true }).notNull().default(0),
    includedModules: json("includedModules").$type<string[]>().notNull(),
    isTrial: boolean("isTrial").notNull().default(false),
    isActive: boolean("isActive").notNull().default(true),
    sortOrder: int("sortOrder", { unsigned: true }).notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("subscription_plans_code_interval_currency_uq").on(table.code, table.billingInterval, table.currency),
    index("subscription_plans_active_sort_idx").on(table.isActive, table.sortOrder),
  ],
);

export const schoolPlanRequests = mysqlTable(
  "school_plan_requests",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    planId: bigint("planId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => subscriptionPlans.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("school_plan_requests_school_uq").on(table.schoolId),
    index("school_plan_requests_plan_idx").on(table.planId),
  ],
);

export const schoolSubscriptions = mysqlTable(
  "school_subscriptions",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    planId: bigint("planId", { mode: "number", unsigned: true }).notNull().references(() => subscriptionPlans.id),
    status: varchar("status", { length: 20 }).notNull().default("trialing"),
    billingMode: varchar("billingMode", { length: 20 }).notNull().default("manual"),
    currentPeriodStart: timestamp("currentPeriodStart"),
    currentPeriodEnd: timestamp("currentPeriodEnd"),
    trialEndsAt: timestamp("trialEndsAt"),
    graceUntil: timestamp("graceUntil"),
    cancelAtPeriodEnd: boolean("cancelAtPeriodEnd").notNull().default(false),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_subscriptions_school_uq").on(table.schoolId),
    index("school_subscriptions_plan_status_idx").on(table.planId, table.status),
    index("school_subscriptions_period_end_idx").on(table.status, table.currentPeriodEnd),
  ],
);

export const subscriptionInvoices = mysqlTable(
  "subscription_invoices",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    subscriptionId: bigint("subscriptionId", { mode: "number", unsigned: true }).references(() => schoolSubscriptions.id),
    invoiceNumber: varchar("invoiceNumber", { length: 48 }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    periodStart: timestamp("periodStart").notNull(),
    periodEnd: timestamp("periodEnd").notNull(),
    dueAt: timestamp("dueAt").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("open"),
    paidAt: timestamp("paidAt"),
    paymentMethod: varchar("paymentMethod", { length: 30 }),
    paymentReference: varchar("paymentReference", { length: 120 }),
    confirmedBy: varchar("confirmedBy", { length: 36 }).references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("subscription_invoices_school_number_uq").on(table.schoolId, table.invoiceNumber),
    uniqueIndex("subscription_invoices_subscription_period_uq").on(table.subscriptionId, table.periodStart, table.periodEnd),
    index("subscription_invoices_school_status_due_idx").on(table.schoolId, table.status, table.dueAt),
  ],
);

export const schoolCurrencies = mysqlTable(
  "school_currencies",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    code: varchar("code", { length: 3 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    symbol: varchar("symbol", { length: 12 }).notNull(),
    isDefault: boolean("isDefault").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_currencies_school_code_uq").on(table.schoolId, table.code),
    index("school_currencies_school_default_idx").on(table.schoolId, table.isDefault),
  ],
);

export const schoolMemberships = mysqlTable(
  "school_memberships",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    userId: varchar("userId", { length: 36 })
      .notNull()
      .references(() => user.id),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_memberships_school_user_uq").on(table.schoolId, table.userId),
    index("school_memberships_user_status_idx").on(table.userId, table.status),
  ],
);

export const userLoginIdentifiers = mysqlTable(
  "user_login_identifiers",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    userId: varchar("userId", { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 32 }).notNull(),
    identifier: varchar("identifier", { length: 320 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("user_login_identifiers_school_identifier_uq").on(table.schoolId, table.identifier),
    index("user_login_identifiers_user_idx").on(table.userId, table.schoolId),
  ],
);

export const roles = mysqlTable(
  "roles",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    name: varchar("name", { length: 80 }).notNull(),
    description: varchar("description", { length: 255 }),
    isSystem: boolean("isSystem").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("roles_school_name_uq").on(table.schoolId, table.name)],
);

export const permissions = mysqlTable(
  "permissions",
  {
    id: id(),
    key: varchar("key", { length: 120 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
  },
  (table) => [uniqueIndex("permissions_key_uq").on(table.key)],
);

export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    roleId: bigint("roleId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => roles.id),
    permissionId: bigint("permissionId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => permissions.id),
  },
  (table) => [uniqueIndex("role_permissions_role_permission_uq").on(table.roleId, table.permissionId)],
);

export const userRoles = mysqlTable(
  "user_roles",
  {
    membershipId: bigint("membershipId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schoolMemberships.id),
    roleId: bigint("roleId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => roles.id),
  },
  (table) => [uniqueIndex("user_roles_membership_role_uq").on(table.membershipId, table.roleId)],
);

export const schoolBranches = mysqlTable(
  "school_branches",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 30 }).notNull(),
    contactNumber: varchar("contactNumber", { length: 40 }),
    email: varchar("email", { length: 320 }),
    address: varchar("address", { length: 1000 }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_branches_school_code_uq").on(table.schoolId, table.code),
    uniqueIndex("school_branches_school_name_uq").on(table.schoolId, table.name),
    index("school_branches_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const studentCategories = mysqlTable(
  "student_categories",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schoolBranches.id),
    name: varchar("name", { length: 120 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_categories_school_branch_name_uq").on(
      table.schoolId,
      table.branchId,
      table.name,
    ),
    index("student_categories_school_branch_idx").on(table.schoolId, table.branchId),
  ],
);

export type StudentAdditionalDetails = {
  caste: string;
  heightInches: string;
  weightKg: string;
  nationalIdNumber: string;
  birthCertificateNumber: string;
  additionalNotes: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfscCode: string;
  profilePhoto: { fileName: string; objectKey: string } | null;
  documents: { title: string; fileName: string; objectKey: string }[];
  previousSchoolDetails: string;
  transportRoute: string;
  vehicleNumber: string;
  dormitoryName: string;
  dormitoryRoom: string;
  customFieldName: string;
  customFieldValue: string;
};

export type StudentFieldSetting = {
  enabled: boolean;
  required: boolean;
  publicVisible?: boolean;
};

export type StudentFieldSettings = Record<string, StudentFieldSetting>;

export const students = mysqlTable(
  "students",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(
      () => schoolBranches.id,
    ),
    categoryId: bigint("categoryId", { mode: "number", unsigned: true }).references(
      () => studentCategories.id,
    ),
    admissionNumber: varchar("admissionNumber", { length: 40 }),
    dateOfBirth: date("dateOfBirth", { mode: "string" }),
    admissionDate: date("admissionDate", { mode: "string" }),
    religion: varchar("religion", { length: 100 }),
    bloodGroup: varchar("bloodGroup", { length: 3 }),
    currentAddress: varchar("currentAddress", { length: 1000 }),
    permanentAddress: varchar("permanentAddress", { length: 1000 }),
    fatherName: varchar("fatherName", { length: 160 }),
    fatherOccupation: varchar("fatherOccupation", { length: 120 }),
    fatherPhone: varchar("fatherPhone", { length: 40 }),
    motherName: varchar("motherName", { length: 160 }),
    motherOccupation: varchar("motherOccupation", { length: 120 }),
    motherPhone: varchar("motherPhone", { length: 40 }),
    guardianName: varchar("guardianName", { length: 160 }),
    guardianRelation: varchar("guardianRelation", { length: 80 }),
    guardianEmail: varchar("guardianEmail", { length: 320 }),
    guardianPhone: varchar("guardianPhone", { length: 40 }),
    guardianOccupation: varchar("guardianOccupation", { length: 120 }),
    guardianAddress: varchar("guardianAddress", { length: 1000 }),
    additionalDetails: json("additionalDetails").$type<StudentAdditionalDetails>(),
    firstName: varchar("firstName", { length: 120 }).notNull(),
    lastName: varchar("lastName", { length: 120 }).notNull(),
    gender: varchar("gender", { length: 30 }),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("students_school_admission_number_uq").on(table.schoolId, table.admissionNumber),
    index("students_school_status_idx").on(table.schoolId, table.status),
    index("students_school_created_idx").on(table.schoolId, table.createdAt),
    index("students_school_category_idx").on(table.schoolId, table.categoryId),
  ],
);

export const studentBehaviorRecords = mysqlTable(
  "student_behavior_records",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    incidentDate: date("incidentDate", { mode: "string" }).notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    severity: varchar("severity", { length: 20 }).notNull(),
    details: varchar("details", { length: 3000 }).notNull(),
    actionTaken: varchar("actionTaken", { length: 40 }).notNull(),
    followUpDate: date("followUpDate", { mode: "string" }),
    recordedBy: varchar("recordedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("student_behavior_records_school_student_date_idx").on(table.schoolId, table.studentId, table.incidentDate),
    index("student_behavior_records_school_category_date_idx").on(table.schoolId, table.category, table.incidentDate),
    index("student_behavior_records_school_severity_date_idx").on(table.schoolId, table.severity, table.incidentDate),
  ],
);

export const studentBehaviorOptions = mysqlTable(
  "student_behavior_options",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    kind: varchar("kind", { length: 20 }).notNull(),
    name: varchar("name", { length: 40 }).notNull(),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_behavior_options_school_kind_name_uq").on(table.schoolId, table.kind, table.name),
    index("student_behavior_options_school_kind_idx").on(table.schoolId, table.kind),
  ],
);

export const dormitories = mysqlTable(
  "dormitories",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(() => schoolBranches.id),
    name: varchar("name", { length: 120 }).notNull(),
    genderPolicy: varchar("genderPolicy", { length: 20 }).notNull().default("mixed"),
    description: varchar("description", { length: 1000 }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("dormitories_school_name_uq").on(table.schoolId, table.name),
    index("dormitories_school_branch_status_idx").on(table.schoolId, table.branchId, table.status),
  ],
);

export const dormitoryRooms = mysqlTable(
  "dormitory_rooms",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    dormitoryId: bigint("dormitoryId", { mode: "number", unsigned: true }).notNull().references(() => dormitories.id),
    roomNumber: varchar("roomNumber", { length: 40 }).notNull(),
    capacity: int("capacity", { unsigned: true }).notNull().default(1),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("dormitory_rooms_dorm_room_uq").on(table.dormitoryId, table.roomNumber),
    index("dormitory_rooms_school_dorm_status_idx").on(table.schoolId, table.dormitoryId, table.status),
  ],
);

export const schoolClubs = mysqlTable(
  "school_clubs",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(() => schoolBranches.id, { onDelete: "set null" }),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    category: varchar("category", { length: 40 }).notNull().default("other"),
    description: varchar("description", { length: 1000 }),
    logoUrl: varchar("logoUrl", { length: 2048 }),
    meetingDay: varchar("meetingDay", { length: 20 }),
    meetingTime: varchar("meetingTime", { length: 10 }),
    meetingLocation: varchar("meetingLocation", { length: 255 }),
    advisorStaffId: bigint("advisorStaffId", { mode: "number", unsigned: true }).references(() => staffMembers.id, { onDelete: "set null" }),
    maxMembers: int("maxMembers", { unsigned: true }),
    registrationStartDate: date("registrationStartDate", { mode: "string" }),
    registrationEndDate: date("registrationEndDate", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_clubs_school_code_uq").on(table.schoolId, table.code),
    index("school_clubs_school_status_idx").on(table.schoolId, table.status),
    index("school_clubs_school_category_idx").on(table.schoolId, table.category),
    index("school_clubs_school_advisor_idx").on(table.schoolId, table.advisorStaffId),
  ],
);

export const schoolEvents = mysqlTable(
  "school_events",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    category: varchar("category", { length: 40 }).notNull().default("other"),
    description: text("description").notNull(),
    startDate: date("startDate", { mode: "string" }).notNull(),
    endDate: date("endDate", { mode: "string" }).notNull(),
    startTime: varchar("startTime", { length: 5 }),
    endTime: varchar("endTime", { length: 5 }),
    venue: varchar("venue", { length: 255 }),
    organizer: varchar("organizer", { length: 160 }),
    audience: varchar("audience", { length: 20 }).notNull().default("all"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    archivedAt: timestamp("archivedAt"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_events_school_status_date_idx").on(table.schoolId, table.status, table.startDate),
    index("school_events_school_category_idx").on(table.schoolId, table.category),
  ],
);

export const schoolGovernanceSettings = mysqlTable(
  "school_governance_settings",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().unique().references(() => schools.id, { onDelete: "cascade" }),
    jurisdiction: varchar("jurisdiction", { length: 20 }).notNull().default("unspecified"),
    schoolType: varchar("schoolType", { length: 30 }).notNull().default("unspecified"),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("school_governance_settings_jurisdiction_idx").on(table.jurisdiction)],
);

export const schoolGovernanceBodies = mysqlTable(
  "school_governance_bodies",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    bodyType: varchar("bodyType", { length: 40 }).notNull().default("other"),
    mandate: text("mandate"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    establishedOn: date("establishedOn", { mode: "string" }),
    termEndsOn: date("termEndsOn", { mode: "string" }),
    meetingFrequency: varchar("meetingFrequency", { length: 40 }),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_governance_bodies_school_name_uq").on(table.schoolId, table.name),
    index("school_governance_bodies_school_status_idx").on(table.schoolId, table.status),
    index("school_governance_bodies_school_type_idx").on(table.schoolId, table.bodyType),
  ],
);

export const schoolGovernanceMembers = mysqlTable(
  "school_governance_members",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    bodyId: bigint("bodyId", { mode: "number", unsigned: true }).notNull().references(() => schoolGovernanceBodies.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    position: varchar("position", { length: 100 }),
    representation: varchar("representation", { length: 100 }),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    appointedOn: date("appointedOn", { mode: "string" }),
    termEndsOn: date("termEndsOn", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    conflictDisclosure: text("conflictDisclosure"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_governance_members_school_body_status_idx").on(table.schoolId, table.bodyId, table.status),
    index("school_governance_members_school_name_idx").on(table.schoolId, table.name),
    index("school_governance_members_body_term_idx").on(table.bodyId, table.termEndsOn),
  ],
);

export const schoolGovernanceMeetings = mysqlTable(
  "school_governance_meetings",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    bodyId: bigint("bodyId", { mode: "number", unsigned: true }).notNull().references(() => schoolGovernanceBodies.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    meetingDate: date("meetingDate", { mode: "string" }).notNull(),
    startTime: varchar("startTime", { length: 5 }),
    venue: varchar("venue", { length: 255 }),
    chairName: varchar("chairName", { length: 160 }),
    attendanceNotes: text("attendanceNotes"),
    quorumMet: boolean("quorumMet"),
    agenda: text("agenda"),
    minutes: text("minutes"),
    decisions: text("decisions"),
    minuteStatus: varchar("minuteStatus", { length: 20 }).notNull().default("draft"),
    nextMeetingDate: date("nextMeetingDate", { mode: "string" }),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_governance_meetings_school_body_date_idx").on(table.schoolId, table.bodyId, table.meetingDate),
    index("school_governance_meetings_school_status_date_idx").on(table.schoolId, table.minuteStatus, table.meetingDate),
  ],
);

export const schoolGovernanceActions = mysqlTable(
  "school_governance_actions",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    bodyId: bigint("bodyId", { mode: "number", unsigned: true }).notNull().references(() => schoolGovernanceBodies.id, { onDelete: "cascade" }),
    meetingId: bigint("meetingId", { mode: "number", unsigned: true }),
    title: varchar("title", { length: 180 }).notNull(),
    ownerName: varchar("ownerName", { length: 160 }),
    dueDate: date("dueDate", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("open"),
    completionNotes: text("completionNotes"),
    completedAt: timestamp("completedAt"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: "school_governance_actions_meeting_fk",
      columns: [table.meetingId],
      foreignColumns: [schoolGovernanceMeetings.id],
    }).onDelete("set null"),
    index("school_governance_actions_school_status_due_idx").on(table.schoolId, table.status, table.dueDate),
    index("school_governance_actions_school_body_idx").on(table.schoolId, table.bodyId),
    index("school_governance_actions_meeting_idx").on(table.meetingId),
  ],
);

export const schoolGovernancePolicies = mysqlTable(
  "school_governance_policies",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    category: varchar("category", { length: 40 }).notNull().default("other"),
    version: varchar("version", { length: 40 }),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    ownerName: varchar("ownerName", { length: 160 }),
    approvedByName: varchar("approvedByName", { length: 160 }),
    approvedOn: date("approvedOn", { mode: "string" }),
    reviewDueDate: date("reviewDueDate", { mode: "string" }),
    sourceUrl: varchar("sourceUrl", { length: 2048 }),
    notes: text("notes"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_governance_policies_school_status_idx").on(table.schoolId, table.status),
    index("school_governance_policies_school_review_idx").on(table.schoolId, table.reviewDueDate),
    index("school_governance_policies_school_category_idx").on(table.schoolId, table.category),
  ],
);

export const schoolGovernanceRisks = mysqlTable(
  "school_governance_risks",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    category: varchar("category", { length: 40 }).notNull().default("operational"),
    description: text("description"),
    likelihood: varchar("likelihood", { length: 20 }).notNull().default("medium"),
    impact: varchar("impact", { length: 20 }).notNull().default("medium"),
    mitigation: text("mitigation"),
    ownerName: varchar("ownerName", { length: 160 }),
    reviewDueDate: date("reviewDueDate", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("open"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_governance_risks_school_status_idx").on(table.schoolId, table.status),
    index("school_governance_risks_school_review_idx").on(table.schoolId, table.reviewDueDate),
    index("school_governance_risks_school_category_idx").on(table.schoolId, table.category),
  ],
);

export const schoolGovernanceCompliance = mysqlTable(
  "school_governance_compliance",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    sourceName: varchar("sourceName", { length: 160 }),
    sourceUrl: varchar("sourceUrl", { length: 2048 }),
    obligation: text("obligation"),
    ownerName: varchar("ownerName", { length: 160 }),
    dueDate: date("dueDate", { mode: "string" }),
    evidenceUrl: varchar("evidenceUrl", { length: 2048 }),
    status: varchar("status", { length: 30 }).notNull().default("not_started"),
    lastReviewedOn: date("lastReviewedOn", { mode: "string" }),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_governance_compliance_school_status_idx").on(table.schoolId, table.status),
    index("school_governance_compliance_school_due_idx").on(table.schoolId, table.dueDate),
  ],
);

export const schoolClubCategories = mysqlTable(
  "school_club_categories",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("school_club_categories_school_code_uq").on(table.schoolId, table.code),
    uniqueIndex("school_club_categories_school_name_uq").on(table.schoolId, table.name),
    index("school_club_categories_school_name_idx").on(table.schoolId, table.name),
  ],
);

export const schoolClubMemberships = mysqlTable(
  "school_club_memberships",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    clubId: bigint("clubId", { mode: "number", unsigned: true }).notNull().references(() => schoolClubs.id, { onDelete: "cascade" }),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).notNull().references(() => students.id),
    leadershipTitle: varchar("leadershipTitle", { length: 80 }),
    role: varchar("role", { length: 30 }).notNull().default("member"),
    requestedAt: timestamp("requestedAt"),
    joinedAt: date("joinedAt", { mode: "string" }).notNull(),
    leftAt: date("leftAt", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    reviewedBy: varchar("reviewedBy", { length: 36 }).references(() => user.id),
    reviewedAt: timestamp("reviewedAt"),
    reviewNote: varchar("reviewNote", { length: 500 }),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_club_memberships_student_uq").on(table.schoolId, table.clubId, table.studentId),
    index("school_club_memberships_club_status_idx").on(table.schoolId, table.clubId, table.status),
    index("school_club_memberships_student_status_idx").on(table.schoolId, table.studentId, table.status),
    index("school_club_memberships_leadership_idx").on(table.schoolId, table.clubId, table.leadershipTitle),
  ],
);

export const schoolClubRoleHistory = mysqlTable(
  "school_club_role_history",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    clubId: bigint("clubId", { mode: "number", unsigned: true }).notNull().references(() => schoolClubs.id, { onDelete: "cascade" }),
    membershipId: bigint("membershipId", { mode: "number", unsigned: true }).notNull(),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).notNull().references(() => students.id),
    role: varchar("role", { length: 30 }).notNull(),
    title: varchar("title", { length: 80 }),
    appointedAt: date("appointedAt", { mode: "string" }).notNull(),
    endedAt: date("endedAt", { mode: "string" }),
    reason: varchar("reason", { length: 500 }),
    appointedBy: varchar("appointedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "club_role_membership_fk",
      columns: [table.membershipId],
      foreignColumns: [schoolClubMemberships.id],
    }).onDelete("cascade"),
    index("school_club_role_history_club_role_idx").on(table.schoolId, table.clubId, table.role),
    index("school_club_role_history_student_idx").on(table.schoolId, table.studentId, table.appointedAt),
  ],
);

export const schoolClubMeetings = mysqlTable(
  "school_club_meetings",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    clubId: bigint("clubId", { mode: "number", unsigned: true }).notNull().references(() => schoolClubs.id, { onDelete: "cascade" }),
    meetingDate: date("meetingDate", { mode: "string" }).notNull(),
    startTime: varchar("startTime", { length: 10 }).notNull(),
    endTime: varchar("endTime", { length: 10 }),
    venue: varchar("venue", { length: 255 }),
    agenda: text("agenda"),
    objectives: text("objectives"),
    minutes: text("minutes"),
    followUpActions: text("followUpActions"),
    teacherComments: text("teacherComments"),
    status: varchar("status", { length: 20 }).notNull().default("scheduled"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_club_meetings_club_date_idx").on(table.schoolId, table.clubId, table.meetingDate),
  ],
);

export const schoolClubMeetingAttendance = mysqlTable(
  "school_club_meeting_attendance",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    meetingId: bigint("meetingId", { mode: "number", unsigned: true }).notNull(),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).notNull().references(() => students.id),
    status: varchar("status", { length: 20 }).notNull().default("absent"),
    absenceReason: varchar("absenceReason", { length: 500 }),
    recordedBy: varchar("recordedBy", { length: 36 }).notNull().references(() => user.id),
    recordedAt: timestamp("recordedAt").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "club_attendance_meeting_fk",
      columns: [table.meetingId],
      foreignColumns: [schoolClubMeetings.id],
    }).onDelete("cascade"),
    uniqueIndex("school_club_attendance_meeting_student_uq").on(table.meetingId, table.studentId),
    index("school_club_attendance_student_idx").on(table.schoolId, table.studentId),
  ],
);

export const schoolClubActivities = mysqlTable(
  "school_club_activities",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    clubId: bigint("clubId", { mode: "number", unsigned: true }).notNull().references(() => schoolClubs.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    activityDate: date("activityDate", { mode: "string" }).notNull(),
    activityTime: varchar("activityTime", { length: 10 }),
    venue: varchar("venue", { length: 255 }),
    estimatedBudget: decimal("estimatedBudget", { precision: 12, scale: 2 }).notNull().default("0.00"),
    teacherInChargeId: bigint("teacherInChargeId", { mode: "number", unsigned: true }).references(() => staffMembers.id, { onDelete: "set null" }),
    approvalStatus: varchar("approvalStatus", { length: 20 }).notNull().default("pending"),
    report: text("report"),
    outcomes: text("outcomes"),
    status: varchar("status", { length: 20 }).notNull().default("planned"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_club_activities_club_date_idx").on(table.schoolId, table.clubId, table.activityDate),
  ],
);

export const schoolClubActivityParticipants = mysqlTable(
  "school_club_activity_participants",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    activityId: bigint("activityId", { mode: "number", unsigned: true }).notNull(),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).notNull().references(() => students.id),
    consentStatus: varchar("consentStatus", { length: 20 }).notNull().default("not_required"),
    consentedBy: varchar("consentedBy", { length: 36 }).references(() => user.id),
    consentedAt: timestamp("consentedAt"),
    consentNote: varchar("consentNote", { length: 500 }),
  },
  (table) => [
    foreignKey({
      name: "club_activity_participants_activity_fk",
      columns: [table.activityId],
      foreignColumns: [schoolClubActivities.id],
    }).onDelete("cascade"),
    uniqueIndex("school_club_activity_student_uq").on(table.activityId, table.studentId),
  ],
);

export const schoolClubFinanceTransactions = mysqlTable(
  "school_club_finance_transactions",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    clubId: bigint("clubId", { mode: "number", unsigned: true }).notNull().references(() => schoolClubs.id, { onDelete: "cascade" }),
    transactionType: varchar("transactionType", { length: 20 }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    receiptNumber: varchar("receiptNumber", { length: 40 }),
    transactionDate: date("transactionDate", { mode: "string" }).notNull(),
    approvalStatus: varchar("approvalStatus", { length: 20 }).notNull().default("pending"),
    approvedBy: varchar("approvedBy", { length: 36 }).references(() => user.id),
    approvedAt: timestamp("approvedAt"),
    recordedBy: varchar("recordedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("school_club_finance_receipt_uq").on(table.schoolId, table.receiptNumber),
    index("school_club_finance_club_date_idx").on(table.schoolId, table.clubId, table.transactionDate),
  ],
);

export const schoolClubAnnouncements = mysqlTable(
  "school_club_announcements",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id, { onDelete: "cascade" }),
    clubId: bigint("clubId", { mode: "number", unsigned: true }).notNull().references(() => schoolClubs.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    message: text("message").notNull(),
    notifyParents: boolean("notifyParents").notNull().default(false),
    publishedAt: timestamp("publishedAt"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    index("school_club_announcements_club_status_idx").on(table.schoolId, table.clubId, table.status),
  ],
);

export const studentDormitoryAssignments = mysqlTable(
  "student_dormitory_assignments",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).notNull().references(() => students.id),
    roomId: bigint("roomId", { mode: "number", unsigned: true }).notNull().references(() => dormitoryRooms.id),
    assignedAt: date("assignedAt", { mode: "string" }).notNull(),
    leftAt: date("leftAt", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    assignedBy: varchar("assignedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("student_dormitory_assignments_school_student_status_idx").on(table.schoolId, table.studentId, table.status),
    index("student_dormitory_assignments_school_room_status_idx").on(table.schoolId, table.roomId, table.status),
  ],
);

export const userStudentLinks = mysqlTable(
  "user_student_links",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    userId: varchar("userId", { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    accessType: varchar("accessType", { length: 20 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("user_student_links_user_student_type_uq").on(table.userId, table.studentId, table.accessType),
    index("user_student_links_school_user_type_idx").on(table.schoolId, table.userId, table.accessType),
  ],
);

export const studentGroups = mysqlTable(
  "student_groups",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    description: varchar("description", { length: 1000 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_groups_school_name_uq").on(table.schoolId, table.name),
    index("student_groups_school_created_idx").on(table.schoolId, table.createdAt),
  ],
);

export const studentGroupMemberships = mysqlTable(
  "student_group_memberships",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    groupId: bigint("groupId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentGroups.id, { onDelete: "cascade" }),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("student_group_memberships_group_student_uq").on(table.groupId, table.studentId),
    index("student_group_memberships_school_student_idx").on(table.schoolId, table.studentId),
  ],
);

export const academicYears = mysqlTable(
  "academic_years",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    startDate: date("startDate", { mode: "string" }).notNull(),
    endDate: date("endDate", { mode: "string" }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("planned"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("academic_years_school_name_uq").on(table.schoolId, table.name),
    index("academic_years_school_dates_idx").on(table.schoolId, table.startDate, table.endDate),
  ],
);

export const academicTerms = mysqlTable(
  "academic_terms",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => academicYears.id),
    name: varchar("name", { length: 120 }).notNull(),
    startDate: date("startDate", { mode: "string" }).notNull(),
    endDate: date("endDate", { mode: "string" }).notNull(),
    examStartDate: date("examStartDate", { mode: "string" }),
    examEndDate: date("examEndDate", { mode: "string" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("academic_terms_year_name_uq").on(table.schoolId, table.academicYearId, table.name),
    index("academic_terms_school_dates_idx").on(table.schoolId, table.startDate, table.endDate),
  ],
);

export const academicHolidays = mysqlTable(
  "academic_holidays",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => academicYears.id),
    academicTermId: bigint("academicTermId", { mode: "number", unsigned: true })
      .references(() => academicTerms.id),
    name: varchar("name", { length: 120 }).notNull(),
    startDate: date("startDate", { mode: "string" }).notNull(),
    endDate: date("endDate", { mode: "string" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("academic_holidays_year_name_start_uq").on(
      table.schoolId,
      table.academicYearId,
      table.name,
      table.startDate,
    ),
    index("academic_holidays_school_year_dates_idx").on(
      table.schoolId,
      table.academicYearId,
      table.startDate,
      table.endDate,
    ),
  ],
);

export const classLevels = mysqlTable(
  "class_levels",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schoolBranches.id),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 30 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("class_levels_branch_code_uq").on(table.schoolId, table.branchId, table.code),
    index("class_levels_school_name_idx").on(table.schoolId, table.name),
  ],
);

export const subjects = mysqlTable(
  "subjects",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schoolBranches.id),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 20 }).notNull(),
    subjectType: varchar("subjectType", { length: 20 }).notNull().default("theory"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("subjects_branch_code_uq").on(table.schoolId, table.branchId, table.code),
    index("subjects_school_name_idx").on(table.schoolId, table.name),
  ],
);

export const teachers = mysqlTable(
  "teachers",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schoolBranches.id),
    staffMemberId: bigint("staffMemberId", { mode: "number", unsigned: true }).references(
      () => staffMembers.id,
      { onDelete: "set null" },
    ),
    firstName: varchar("firstName", { length: 120 }).notNull(),
    lastName: varchar("lastName", { length: 120 }).notNull(),
    employeeCode: varchar("employeeCode", { length: 40 }),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("teachers_staff_member_uq").on(table.staffMemberId),
    uniqueIndex("teachers_school_employee_code_uq").on(table.schoolId, table.employeeCode),
    uniqueIndex("teachers_school_email_uq").on(table.schoolId, table.email),
    index("teachers_school_status_name_idx").on(
      table.schoolId,
      table.status,
      table.lastName,
      table.firstName,
    ),
  ],
);

export const classRooms = mysqlTable(
  "class_rooms",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schoolBranches.id),
    roomNumber: varchar("roomNumber", { length: 80 }).notNull(),
    capacity: int("capacity", { unsigned: true }).notNull(),
    location: varchar("location", { length: 255 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("class_rooms_branch_room_uq").on(table.schoolId, table.branchId, table.roomNumber),
    index("class_rooms_school_branch_idx").on(table.schoolId, table.branchId),
  ],
);

export type StaffStoredFile = { fileName: string; objectKey: string };
export type StaffDocuments = {
  profilePhoto: StaffStoredFile | null;
  resume: StaffStoredFile | null;
  joiningLetter: StaffStoredFile | null;
  otherDocument: StaffStoredFile | null;
};
export type StaffCustomField = { label: string; value: string };

export const staffMembers = mysqlTable(
  "staff_members",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(
      () => schoolBranches.id,
    ),
    firstName: varchar("firstName", { length: 120 }).notNull(),
    lastName: varchar("lastName", { length: 120 }).notNull(),
    employeeCode: varchar("employeeCode", { length: 40 }),
    personnelRole: varchar("personnelRole", { length: 40 }),
    jobTitle: varchar("jobTitle", { length: 120 }).notNull(),
    department: varchar("department", { length: 120 }).notNull(),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    dateOfBirth: date("dateOfBirth", { mode: "string" }),
    fatherName: varchar("fatherName", { length: 160 }),
    motherName: varchar("motherName", { length: 160 }),
    gender: varchar("gender", { length: 20 }),
    maritalStatus: varchar("maritalStatus", { length: 20 }),
    address: varchar("address", { length: 1000 }),
    permanentAddress: varchar("permanentAddress", { length: 1000 }),
    emergencyContactName: varchar("emergencyContactName", { length: 160 }),
    emergencyContactPhone: varchar("emergencyContactPhone", { length: 40 }),
    drivingLicense: varchar("drivingLicense", { length: 80 }),
    showAsExpert: boolean("showAsExpert").notNull().default(false),
    qualification: varchar("qualification", { length: 2000 }),
    experience: varchar("experience", { length: 2000 }),
    epfNumber: varchar("epfNumber", { length: 80 }),
    basicSalary: decimal("basicSalary", { precision: 12, scale: 2 }),
    contractType: varchar("contractType", { length: 20 }),
    location: varchar("location", { length: 255 }),
    bankAccountName: varchar("bankAccountName", { length: 160 }),
    bankAccountNumber: varchar("bankAccountNumber", { length: 80 }),
    bankName: varchar("bankName", { length: 160 }),
    bankBranch: varchar("bankBranch", { length: 160 }),
    facebookUrl: varchar("facebookUrl", { length: 2048 }),
    twitterUrl: varchar("twitterUrl", { length: 2048 }),
    linkedinUrl: varchar("linkedinUrl", { length: 2048 }),
    instagramUrl: varchar("instagramUrl", { length: 2048 }),
    documents: json("documents").$type<StaffDocuments>(),
    customFields: json("customFields").$type<StaffCustomField[]>(),
    linkedUserId: varchar("linkedUserId", { length: 36 }).references(() => user.id, {
      onDelete: "set null",
    }),
    employmentType: varchar("employmentType", { length: 20 }).notNull().default("full_time"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    startDate: date("startDate", { mode: "string" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("staff_members_school_code_uq").on(table.schoolId, table.employeeCode),
    uniqueIndex("staff_members_school_email_uq").on(table.schoolId, table.email),
    uniqueIndex("staff_members_school_user_uq").on(table.schoolId, table.linkedUserId),
    index("staff_members_school_status_name_idx").on(
      table.schoolId,
      table.status,
      table.lastName,
      table.firstName,
    ),
    index("staff_members_school_department_idx").on(table.schoolId, table.department),
  ],
);

export const staffSettings = mysqlTable(
  "staff_settings",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    requiredFields: json("requiredFields").$type<string[]>().notNull(),
    visibleFields: json("visibleFields").$type<string[]>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("staff_settings_school_uq").on(table.schoolId)],
);

export const staffApplications = mysqlTable(
  "staff_applications",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    applicationData: json("applicationData").$type<Record<string, string>>().notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    reviewedBy: varchar("reviewedBy", { length: 36 }).references(() => user.id),
    reviewedAt: timestamp("reviewedAt"),
    staffMemberId: bigint("staffMemberId", { mode: "number", unsigned: true })
      .references(() => staffMembers.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("staff_applications_school_status_created_idx").on(
      table.schoolId,
      table.status,
      table.createdAt,
    ),
    uniqueIndex("staff_applications_school_staff_uq").on(table.schoolId, table.staffMemberId),
  ],
);

export const staffDepartments = mysqlTable(
  "staff_departments",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(
      () => schoolBranches.id,
    ),
    name: varchar("name", { length: 120 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("staff_departments_school_branch_name_uq").on(
      table.schoolId,
      table.branchId,
      table.name,
    ),
    index("staff_departments_school_idx").on(table.schoolId),
  ],
);

export const staffDesignations = mysqlTable(
  "staff_designations",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(
      () => schoolBranches.id,
    ),
    name: varchar("name", { length: 120 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("staff_designations_school_branch_name_uq").on(
      table.schoolId,
      table.branchId,
      table.name,
    ),
    index("staff_designations_school_idx").on(table.schoolId),
  ],
);

export const staffAttendance = mysqlTable(
  "staff_attendance",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    staffId: bigint("staffId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => staffMembers.id),
    attendanceDate: date("attendanceDate", { mode: "string" }).notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    note: varchar("note", { length: 500 }),
    recordedBy: varchar("recordedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("staff_attendance_school_staff_date_uq").on(
      table.schoolId,
      table.staffId,
      table.attendanceDate,
    ),
    index("staff_attendance_school_date_status_idx").on(
      table.schoolId,
      table.attendanceDate,
      table.status,
    ),
  ],
);

export const staffLeaveTypes = mysqlTable(
  "staff_leave_types",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(
      () => schoolBranches.id,
    ),
    name: varchar("name", { length: 100 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("staff_leave_types_school_branch_name_uq").on(
      table.schoolId,
      table.branchId,
      table.name,
    ),
    index("staff_leave_types_school_idx").on(table.schoolId),
  ],
);

export const staffLeaveBalances = mysqlTable(
  "staff_leave_balances",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    staffId: bigint("staffId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => staffMembers.id),
    leaveTypeId: bigint("leaveTypeId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => staffLeaveTypes.id),
    leaveYear: int("leaveYear", { unsigned: true }).notNull(),
    entitlementDays: decimal("entitlementDays", { precision: 6, scale: 2 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("staff_leave_balances_school_staff_type_uq").on(
      table.schoolId,
      table.staffId,
      table.leaveTypeId,
      table.leaveYear,
    ),
    index("staff_leave_balances_school_type_idx").on(table.schoolId, table.leaveTypeId),
  ],
);

export const staffLeaveRequests = mysqlTable(
  "staff_leave_requests",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    staffId: bigint("staffId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => staffMembers.id),
    leaveTypeId: bigint("leaveTypeId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => staffLeaveTypes.id),
    leaveYear: int("leaveYear", { unsigned: true }).notNull(),
    startDate: date("startDate", { mode: "string" }).notNull(),
    endDate: date("endDate", { mode: "string" }).notNull(),
    requestedDays: int("requestedDays", { unsigned: true }).notNull(),
    reason: varchar("reason", { length: 1000 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    reviewNote: varchar("reviewNote", { length: 500 }),
    reviewedBy: varchar("reviewedBy", { length: 36 }).references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewedAt"),
    createdBy: varchar("createdBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("staff_leave_requests_school_status_dates_idx").on(
      table.schoolId,
      table.status,
      table.startDate,
      table.endDate,
    ),
    index("staff_leave_requests_school_staff_idx").on(table.schoolId, table.staffId),
  ],
);

export const staffPayrollRecords = mysqlTable(
  "staff_payroll_records",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    staffId: bigint("staffId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => staffMembers.id),
    payPeriod: varchar("payPeriod", { length: 7 }).notNull(),
    baseSalary: decimal("baseSalary", { precision: 12, scale: 2 }).notNull().default("0.00"),
    allowances: decimal("allowances", { precision: 12, scale: 2 }).notNull().default("0.00"),
    deductions: decimal("deductions", { precision: 12, scale: 2 }).notNull().default("0.00"),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    paidDate: date("paidDate", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("recorded"),
    notes: varchar("notes", { length: 1000 }),
    recordedBy: varchar("recordedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("staff_payroll_school_staff_period_uq").on(
      table.schoolId,
      table.staffId,
      table.payPeriod,
    ),
    index("staff_payroll_school_period_status_idx").on(
      table.schoolId,
      table.payPeriod,
      table.status,
    ),
  ],
);

export const classSubjects = mysqlTable(
  "class_subjects",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    classLevelId: bigint("classLevelId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classLevels.id),
    subjectId: bigint("subjectId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => subjects.id),
    teacherId: bigint("teacherId", { mode: "number", unsigned: true }).references(
      () => teachers.id,
    ),
    isCompulsory: boolean("isCompulsory").notNull().default(true),
    weeklyLessons: int("weeklyLessons", { unsigned: true }).notNull().default(0),
    doubleLessonsPerWeek: int("doubleLessonsPerWeek", { unsigned: true }).notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("class_subjects_school_class_subject_uq").on(
      table.schoolId,
      table.classLevelId,
      table.subjectId,
    ),
    index("class_subjects_school_class_idx").on(table.schoolId, table.classLevelId),
  ],
);

export const classSections = mysqlTable(
  "class_sections",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => academicYears.id),
    classLevelId: bigint("classLevelId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classLevels.id),
    name: varchar("name", { length: 80 }).notNull(),
    capacity: int("capacity", { unsigned: true }),
    classTeacherId: bigint("classTeacherId", { mode: "number", unsigned: true }).references(
      () => teachers.id,
    ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("class_sections_year_level_name_uq").on(
      table.schoolId,
      table.academicYearId,
      table.classLevelId,
      table.name,
    ),
    index("class_sections_school_year_idx").on(table.schoolId, table.academicYearId),
  ],
);

export const classSectionSubjectTeachers = mysqlTable(
  "class_section_subject_teachers",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull(),
    classSubjectId: bigint("classSubjectId", { mode: "number", unsigned: true })
      .notNull(),
    classSectionId: bigint("classSectionId", { mode: "number", unsigned: true })
      .notNull(),
    teacherId: bigint("teacherId", { mode: "number", unsigned: true })
      .notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "csst_school_fk",
      columns: [table.schoolId],
      foreignColumns: [schools.id],
    }),
    foreignKey({
      name: "csst_class_subject_fk",
      columns: [table.classSubjectId],
      foreignColumns: [classSubjects.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "csst_class_section_fk",
      columns: [table.classSectionId],
      foreignColumns: [classSections.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "csst_teacher_fk",
      columns: [table.teacherId],
      foreignColumns: [teachers.id],
    }),
    uniqueIndex("csst_scope_teacher_uq").on(
      table.schoolId,
      table.classSubjectId,
      table.classSectionId,
      table.teacherId,
    ),
    index("csst_school_section_idx").on(table.schoolId, table.classSectionId),
    index("csst_school_teacher_idx").on(table.schoolId, table.teacherId),
  ],
);

export const classRoutines = mysqlTable(
  "class_routines",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    classSectionId: bigint("classSectionId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classSections.id),
    classSubjectId: bigint("classSubjectId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classSubjects.id),
    classRoomId: bigint("classRoomId", { mode: "number", unsigned: true }).references(
      () => classRooms.id,
    ),
    generationBatchId: varchar("generationBatchId", { length: 36 }),
    doubleGroupId: varchar("doubleGroupId", { length: 36 }),
    sourceFreePeriodLabel: varchar("sourceFreePeriodLabel", { length: 120 }),
    dayOfWeek: int("dayOfWeek", { unsigned: true }).notNull(),
    startsAt: varchar("startsAt", { length: 5 }).notNull(),
    endsAt: varchar("endsAt", { length: 5 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("class_routines_school_section_day_idx").on(
      table.schoolId,
      table.classSectionId,
      table.dayOfWeek,
    ),
    index("class_routines_school_room_day_idx").on(
      table.schoolId,
      table.classRoomId,
      table.dayOfWeek,
    ),
  ],
);

export const classRoutineBlocks = mysqlTable(
  "class_routine_blocks",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    classSectionId: bigint("classSectionId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classSections.id),
    blockType: varchar("blockType", { length: 20 }).notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    dayOfWeek: int("dayOfWeek", { unsigned: true }).notNull(),
    startsAt: varchar("startsAt", { length: 5 }).notNull(),
    endsAt: varchar("endsAt", { length: 5 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("class_routine_blocks_school_section_day_idx").on(
      table.schoolId,
      table.classSectionId,
      table.dayOfWeek,
    ),
  ],
);

export const studentEnrollments = mysqlTable(
  "student_enrollments",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => academicYears.id),
    classSectionId: bigint("classSectionId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classSections.id),
    billingCategory: varchar("billingCategory", { length: 20 })
      .$type<StudentBillingCategory>()
      .notNull()
      .default("day_scholar"),
    rollNumber: varchar("rollNumber", { length: 40 }),
    status: varchar("status", { length: 20 }).notNull().default("enrolled"),
    enrolledAt: date("enrolledAt", { mode: "string" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_enrollments_school_student_year_section_uq").on(
      table.schoolId,
      table.studentId,
      table.academicYearId,
      table.classSectionId,
    ),
    index("student_enrollments_school_section_status_idx").on(
      table.schoolId,
      table.classSectionId,
      table.status,
    ),
    index("student_enrollments_school_year_status_idx").on(
      table.schoolId,
      table.academicYearId,
      table.status,
    ),
  ],
);

export const studentElectiveSelections = mysqlTable(
  "student_elective_selections",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull(),
    studentEnrollmentId: bigint("studentEnrollmentId", { mode: "number", unsigned: true })
      .notNull(),
    classSubjectId: bigint("classSubjectId", { mode: "number", unsigned: true })
      .notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: "ses_school_fk",
      columns: [table.schoolId],
      foreignColumns: [schools.id],
    }),
    foreignKey({
      name: "ses_student_enrollment_fk",
      columns: [table.studentEnrollmentId],
      foreignColumns: [studentEnrollments.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "ses_class_subject_fk",
      columns: [table.classSubjectId],
      foreignColumns: [classSubjects.id],
    }).onDelete("cascade"),
    uniqueIndex("ses_school_enrollment_subject_uq").on(
      table.schoolId,
      table.studentEnrollmentId,
      table.classSubjectId,
    ),
    index("ses_school_subject_status_idx").on(table.schoolId, table.classSubjectId, table.status),
  ],
);

export const studentCertificates = mysqlTable(
  "student_certificates",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => academicYears.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id),
    certificateNumber: varchar("certificateNumber", { length: 48 }).notNull(),
    category: varchar("category", { length: 120 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    achievement: varchar("achievement", { length: 2000 }).notNull(),
    issuedAt: date("issuedAt", { mode: "string" }).notNull(),
    issuedBy: varchar("issuedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("student_certificates_school_number_uq").on(table.schoolId, table.certificateNumber),
    index("student_certificates_school_year_issued_idx").on(table.schoolId, table.academicYearId, table.issuedAt),
    index("student_certificates_school_student_year_idx").on(table.schoolId, table.studentId, table.academicYearId),
    index("student_certificates_school_category_idx").on(table.schoolId, table.category),
  ],
);

export const staffCertificates = mysqlTable(
  "staff_certificates",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    staffId: bigint("staffId", { mode: "number", unsigned: true }).notNull().references(() => staffMembers.id),
    certificateNumber: varchar("certificateNumber", { length: 48 }).notNull(),
    category: varchar("category", { length: 120 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    achievement: varchar("achievement", { length: 2000 }).notNull(),
    issuedAt: date("issuedAt", { mode: "string" }).notNull(),
    issuedBy: varchar("issuedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("staff_certificates_school_number_uq").on(table.schoolId, table.certificateNumber),
    index("staff_certificates_school_staff_issued_idx").on(table.schoolId, table.staffId, table.issuedAt),
    index("staff_certificates_school_category_idx").on(table.schoolId, table.category),
  ],
);

export const transportDrivers = mysqlTable(
  "transport_drivers",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    staffId: bigint("staffId", { mode: "number", unsigned: true }).references(() => staffMembers.id),
    name: varchar("name", { length: 160 }).notNull(),
    phone: varchar("phone", { length: 40 }).notNull(),
    licenseNumber: varchar("licenseNumber", { length: 80 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("transport_drivers_school_license_uq").on(table.schoolId, table.licenseNumber),
    index("transport_drivers_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const transportRoutes = mysqlTable(
  "transport_routes",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(() => schoolBranches.id),
    driverId: bigint("driverId", { mode: "number", unsigned: true }).references(() => transportDrivers.id),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 40 }).notNull(),
    description: varchar("description", { length: 500 }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("transport_routes_school_code_uq").on(table.schoolId, table.code),
    index("transport_routes_school_branch_idx").on(table.schoolId, table.branchId),
    index("transport_routes_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const transportPickupPoints = mysqlTable(
  "transport_pickup_points",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    routeId: bigint("routeId", { mode: "number", unsigned: true }).notNull().references(() => transportRoutes.id),
    name: varchar("name", { length: 160 }).notNull(),
    sequence: int("sequence", { unsigned: true }).notNull().default(1),
    pickupTime: varchar("pickupTime", { length: 8 }),
    dropoffTime: varchar("dropoffTime", { length: 8 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("transport_pickup_route_name_uq").on(table.routeId, table.name),
    index("transport_pickup_school_route_sequence_idx").on(table.schoolId, table.routeId, table.sequence),
  ],
);

export const transportFeeMasters = mysqlTable(
  "transport_fee_masters",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true }).notNull().references(() => academicYears.id),
    academicTermId: bigint("academicTermId", { mode: "number", unsigned: true }).notNull().references(() => academicTerms.id),
    routeId: bigint("routeId", { mode: "number", unsigned: true }).notNull().references(() => transportRoutes.id),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("transport_fee_route_term_uq").on(table.schoolId, table.routeId, table.academicTermId),
    index("transport_fee_school_year_term_idx").on(table.schoolId, table.academicYearId, table.academicTermId),
  ],
);

export const transportAssignments = mysqlTable(
  "transport_assignments",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).notNull().references(() => students.id),
    enrollmentId: bigint("enrollmentId", { mode: "number", unsigned: true }).notNull().references(() => studentEnrollments.id),
    feeMasterId: bigint("feeMasterId", { mode: "number", unsigned: true }).notNull().references(() => transportFeeMasters.id),
    routeId: bigint("routeId", { mode: "number", unsigned: true }).notNull().references(() => transportRoutes.id),
    pickupPointId: bigint("pickupPointId", { mode: "number", unsigned: true }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    assignedBy: varchar("assignedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("transport_assignment_student_fee_uq").on(table.schoolId, table.studentId, table.feeMasterId),
    index("transport_assignment_school_status_idx").on(table.schoolId, table.status),
    index("transport_assignment_school_route_idx").on(table.schoolId, table.routeId),
    foreignKey({
      name: "transport_assign_pickup_point_fk",
      columns: [table.pickupPointId],
      foreignColumns: [transportPickupPoints.id],
    }),
  ],
);

export const studentSettings = mysqlTable(
  "student_settings",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    admissionFormat: varchar("admissionFormat", { length: 40 }).notNull().default("S{YY}{SEQ:4}"),
    rollFormat: varchar("rollFormat", { length: 40 }).notNull().default("{SEQ:3}"),
    nextAdmissionSequence: int("nextAdmissionSequence", { unsigned: true }).notNull().default(1),
    nextRollSequence: int("nextRollSequence", { unsigned: true }).notNull().default(1),
    fields: json("fields").$type<StudentFieldSettings>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_settings_school_uq").on(table.schoolId),
  ],
);

export const studentAcademicEvents = mysqlTable(
  "student_academic_events",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id),
    fromEnrollmentId: bigint("fromEnrollmentId", { mode: "number", unsigned: true }),
    toEnrollmentId: bigint("toEnrollmentId", { mode: "number", unsigned: true }).references(
      () => studentEnrollments.id,
    ),
    fromClassSectionId: bigint("fromClassSectionId", { mode: "number", unsigned: true }).references(
      () => classSections.id,
    ),
    toClassSectionId: bigint("toClassSectionId", { mode: "number", unsigned: true }).references(
      () => classSections.id,
    ),
    eventType: varchar("eventType", { length: 30 }).notNull(),
    eventDate: date("eventDate", { mode: "string" }).notNull(),
    reason: varchar("reason", { length: 1000 }).notNull(),
    externalInstitution: varchar("externalInstitution", { length: 255 }),
    createdBy: varchar("createdBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "student_academic_events_from_enrollment_fk",
      columns: [table.fromEnrollmentId],
      foreignColumns: [studentEnrollments.id],
    }),
    index("student_academic_events_school_student_date_idx").on(
      table.schoolId,
      table.studentId,
      table.eventDate,
    ),
    index("student_academic_events_from_enrollment_idx").on(table.fromEnrollmentId),
    index("student_academic_events_to_enrollment_idx").on(table.toEnrollmentId),
  ],
);

export const studentAttendance = mysqlTable(
  "student_attendance",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id),
    enrollmentId: bigint("enrollmentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentEnrollments.id),
    classSectionId: bigint("classSectionId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classSections.id),
    attendanceDate: date("attendanceDate", { mode: "string" }).notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    note: varchar("note", { length: 500 }),
    recordedBy: varchar("recordedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_attendance_school_student_date_uq").on(
      table.schoolId,
      table.studentId,
      table.attendanceDate,
    ),
    index("student_attendance_school_section_date_idx").on(
      table.schoolId,
      table.classSectionId,
      table.attendanceDate,
    ),
  ],
);

export const examGradingScales = mysqlTable(
  "exam_grading_scales",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    allowRanking: boolean("allowRanking").notNull().default(false),
    isDefault: boolean("isDefault").notNull().default(false),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_grading_scales_school_name_uq").on(table.schoolId, table.name),
    index("exam_grading_scales_school_default_idx").on(table.schoolId, table.isDefault),
  ],
);

export const examTypes = mysqlTable(
  "exam_types",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(
      () => schoolBranches.id,
    ),
    name: varchar("name", { length: 120 }).notNull(),
    averagePassing: boolean("averagePassing").notNull().default(false),
    averageMark: decimal("averageMark", { precision: 8, scale: 2 }).notNull().default("0"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_types_school_branch_name_uq").on(table.schoolId, table.branchId, table.name),
    index("exam_types_school_branch_created_idx").on(table.schoolId, table.branchId, table.createdAt),
  ],
);

export const examGradeBands = mysqlTable(
  "exam_grade_bands",
  {
    id: id(),
    gradingScaleId: bigint("gradingScaleId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examGradingScales.id, { onDelete: "cascade" }),
    minPercent: decimal("minPercent", { precision: 5, scale: 2 }).notNull(),
    maxPercent: decimal("maxPercent", { precision: 5, scale: 2 }).notNull(),
    grade: varchar("grade", { length: 8 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    performanceRemark: varchar("performanceRemark", { length: 255 }).notNull(),
    sortOrder: int("sortOrder", { unsigned: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("exam_grade_bands_scale_grade_uq").on(table.gradingScaleId, table.grade),
    index("exam_grade_bands_scale_range_idx").on(table.gradingScaleId, table.minPercent, table.maxPercent),
  ],
);

export const examinations = mysqlTable(
  "examinations",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(
      () => schoolBranches.id,
    ),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => academicYears.id),
    academicTermId: bigint("academicTermId", { mode: "number", unsigned: true })
      .references(() => academicTerms.id),
    examTypeId: bigint("examTypeId", { mode: "number", unsigned: true })
      .references(() => examTypes.id),
    gradingScaleId: bigint("gradingScaleId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examGradingScales.id),
    entryMode: varchar("entryMode", { length: 20 }).notNull().default("enrolled"),
    examSystem: varchar("examSystem", { length: 10 }).notNull().default("single"),
    name: varchar("name", { length: 120 }).notNull(),
    startDate: date("startDate", { mode: "string" }).notNull(),
    endDate: date("endDate", { mode: "string" }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("open"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    publishedBy: varchar("publishedBy", { length: 36 }).references(() => user.id),
    publishedAt: timestamp("publishedAt"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("examinations_school_name_year_uq").on(table.schoolId, table.academicYearId, table.name),
    index("examinations_school_year_status_idx").on(table.schoolId, table.academicYearId, table.status),
    index("examinations_school_branch_year_idx").on(table.schoolId, table.branchId, table.academicYearId),
  ],
);

export const examClasses = mysqlTable(
  "exam_classes",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examinationId: bigint("examinationId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examinations.id, { onDelete: "cascade" }),
    classLevelId: bigint("classLevelId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classLevels.id),
    classTeacherId: bigint("classTeacherId", { mode: "number", unsigned: true })
      .references(() => teachers.id),
    classTeacherRemark: varchar("classTeacherRemark", { length: 1000 }),
    principalRemark: varchar("principalRemark", { length: 1000 }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("exam_classes_school_exam_class_uq").on(table.schoolId, table.examinationId, table.classLevelId),
    index("exam_classes_school_class_idx").on(table.schoolId, table.classLevelId),
  ],
);

export const examOnlyCandidates = mysqlTable(
  "exam_only_candidates",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    examinationId: bigint("examinationId", { mode: "number", unsigned: true }).notNull().references(() => examinations.id, { onDelete: "cascade" }),
    groupName: varchar("groupName", { length: 120 }).notNull(),
    candidateNumber: varchar("candidateNumber", { length: 60 }).notNull(),
    firstName: varchar("firstName", { length: 120 }).notNull(),
    lastName: varchar("lastName", { length: 120 }).notNull(),
    gender: varchar("gender", { length: 30 }),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_only_candidates_exam_number_uq").on(table.schoolId, table.examinationId, table.candidateNumber),
    index("exam_only_candidates_exam_group_idx").on(table.schoolId, table.examinationId, table.groupName),
  ],
);

export const examOnlySubjects = mysqlTable(
  "exam_only_subjects",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    examinationId: bigint("examinationId", { mode: "number", unsigned: true }).notNull().references(() => examinations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 40 }),
    maxMarks: decimal("maxMarks", { precision: 8, scale: 2 }).notNull().default("100"),
    weight: decimal("weight", { precision: 6, scale: 2 }).notNull().default("1"),
    sortOrder: int("sortOrder", { unsigned: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_only_subjects_exam_name_uq").on(table.schoolId, table.examinationId, table.name),
    uniqueIndex("exam_only_subjects_exam_order_uq").on(table.schoolId, table.examinationId, table.sortOrder),
  ],
);

export const examOnlyMarks = mysqlTable(
  "exam_only_marks",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    examinationId: bigint("examinationId", { mode: "number", unsigned: true }).notNull().references(() => examinations.id, { onDelete: "cascade" }),
    candidateId: bigint("candidateId", { mode: "number", unsigned: true }).notNull().references(() => examOnlyCandidates.id, { onDelete: "cascade" }),
    subjectId: bigint("subjectId", { mode: "number", unsigned: true }).notNull().references(() => examOnlySubjects.id, { onDelete: "cascade" }),
    marks: decimal("marks", { precision: 8, scale: 2 }),
    resultCode: varchar("resultCode", { length: 20 }),
    remark: varchar("remark", { length: 1000 }),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_only_marks_candidate_subject_uq").on(table.schoolId, table.candidateId, table.subjectId),
    index("exam_only_marks_exam_subject_idx").on(table.schoolId, table.examinationId, table.subjectId),
  ],
);

export const examSubjects = mysqlTable(
  "exam_subjects",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examClassId: bigint("examClassId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examClasses.id, { onDelete: "cascade" }),
    classSubjectId: bigint("classSubjectId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classSubjects.id),
    examDate: date("examDate", { mode: "string" }).notNull(),
    maxMarks: decimal("maxMarks", { precision: 8, scale: 2 }).notNull().default("100"),
    weight: decimal("weight", { precision: 6, scale: 2 }).notNull().default("1"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    submittedBy: varchar("submittedBy", { length: 36 }).references(() => user.id),
    submittedAt: timestamp("submittedAt"),
    reviewedBy: varchar("reviewedBy", { length: 36 }).references(() => user.id),
    reviewedAt: timestamp("reviewedAt"),
    reviewNote: varchar("reviewNote", { length: 1000 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_subjects_school_class_subject_uq").on(table.schoolId, table.examClassId, table.classSubjectId),
    index("exam_subjects_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const examComponents = mysqlTable(
  "exam_components",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examSubjectId: bigint("examSubjectId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examSubjects.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    maxMarks: decimal("maxMarks", { precision: 8, scale: 2 }).notNull(),
    sortOrder: int("sortOrder", { unsigned: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("exam_components_subject_order_uq").on(table.examSubjectId, table.sortOrder),
    uniqueIndex("exam_components_subject_title_uq").on(table.examSubjectId, table.title),
    index("exam_components_school_subject_idx").on(table.schoolId, table.examSubjectId),
  ],
);

export const examMarks = mysqlTable(
  "exam_marks",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examSubjectId: bigint("examSubjectId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examSubjects.id, { onDelete: "cascade" }),
    enrollmentId: bigint("enrollmentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentEnrollments.id),
    marks: decimal("marks", { precision: 8, scale: 2 }),
    teacherRemark: varchar("teacherRemark", { length: 1000 }),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_marks_school_subject_enrollment_uq").on(table.schoolId, table.examSubjectId, table.enrollmentId),
    index("exam_marks_school_enrollment_idx").on(table.schoolId, table.enrollmentId),
  ],
);

export const examComponentMarks = mysqlTable(
  "exam_component_marks",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examMarkId: bigint("examMarkId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examMarks.id, { onDelete: "cascade" }),
    examComponentId: bigint("examComponentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examComponents.id, { onDelete: "cascade" }),
    marks: decimal("marks", { precision: 8, scale: 2 }),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_component_marks_mark_component_uq").on(table.schoolId, table.examMarkId, table.examComponentId),
    index("exam_component_marks_school_component_idx").on(table.schoolId, table.examComponentId),
  ],
);

export const examAttendance = mysqlTable(
  "exam_attendance",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examSubjectId: bigint("examSubjectId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examSubjects.id, { onDelete: "cascade" }),
    enrollmentId: bigint("enrollmentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentEnrollments.id),
    status: varchar("status", { length: 20 }).notNull(),
    note: varchar("note", { length: 500 }),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_attendance_school_subject_enrollment_uq").on(table.schoolId, table.examSubjectId, table.enrollmentId),
    index("exam_attendance_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const examFeeClearances = mysqlTable(
  "exam_fee_clearances",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examinationId: bigint("examinationId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examinations.id, { onDelete: "cascade" }),
    enrollmentId: bigint("enrollmentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentEnrollments.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 1000 }).notNull(),
    approvedBy: varchar("approvedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_fee_clearances_school_exam_enrollment_uq").on(
      table.schoolId,
      table.examinationId,
      table.enrollmentId,
    ),
    index("exam_fee_clearances_school_exam_idx").on(table.schoolId, table.examinationId),
  ],
);

export const examStudentRemarks = mysqlTable(
  "exam_student_remarks",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examClassId: bigint("examClassId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examClasses.id, { onDelete: "cascade" }),
    enrollmentId: bigint("enrollmentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentEnrollments.id),
    classTeacherRemark: varchar("classTeacherRemark", { length: 1000 }),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_student_remarks_class_enrollment_uq").on(table.schoolId, table.examClassId, table.enrollmentId),
  ],
);

export const examMarkCorrections = mysqlTable(
  "exam_mark_corrections",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examMarkId: bigint("examMarkId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examMarks.id),
    previousMarks: decimal("previousMarks", { precision: 8, scale: 2 }).notNull(),
    requestedMarks: decimal("requestedMarks", { precision: 8, scale: 2 }).notNull(),
    reason: varchar("reason", { length: 1000 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    requestedBy: varchar("requestedBy", { length: 36 }).notNull().references(() => user.id),
    reviewedBy: varchar("reviewedBy", { length: 36 }).references(() => user.id),
    reviewNote: varchar("reviewNote", { length: 1000 }),
    requestedAt: timestamp("requestedAt").notNull().defaultNow(),
    reviewedAt: timestamp("reviewedAt"),
  },
  (table) => [
    index("exam_mark_corrections_school_status_idx").on(table.schoolId, table.status),
    index("exam_mark_corrections_mark_idx").on(table.examMarkId, table.requestedAt),
  ],
);

export const examMarkAudits = mysqlTable(
  "exam_mark_audits",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    examMarkId: bigint("examMarkId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => examMarks.id),
    examComponentId: bigint("examComponentId", { mode: "number", unsigned: true })
      .references(() => examComponents.id),
    previousMarks: decimal("previousMarks", { precision: 8, scale: 2 }),
    updatedMarks: decimal("updatedMarks", { precision: 8, scale: 2 }),
    action: varchar("action", { length: 30 }).notNull(),
    reason: varchar("reason", { length: 1000 }),
    actorUserId: varchar("actorUserId", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    index("exam_mark_audits_school_mark_created_idx").on(table.schoolId, table.examMarkId, table.createdAt),
  ],
);

export const feeGroups = mysqlTable(
  "fee_groups",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    description: varchar("description", { length: 1000 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("fee_groups_school_name_uq").on(table.schoolId, table.name),
    index("fee_groups_school_idx").on(table.schoolId),
  ],
);

export const feeTypes = mysqlTable(
  "fee_types",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    feeGroupId: bigint("feeGroupId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feeGroups.id),
    name: varchar("name", { length: 120 }).notNull(),
    description: varchar("description", { length: 1000 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("fee_types_school_name_uq").on(table.schoolId, table.name),
    index("fee_types_school_group_idx").on(table.schoolId, table.feeGroupId),
  ],
);

export const feeDiscounts = mysqlTable(
  "fee_discounts",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 40 }).notNull(),
    description: varchar("description", { length: 1000 }),
    scholarshipCategory: varchar("scholarshipCategory", { length: 20 }),
    discountType: varchar("discountType", { length: 20 }).notNull(),
    value: decimal("value", { precision: 10, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    frequency: varchar("frequency", { length: 20 }).notNull().default("yearly"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("fee_discounts_school_name_uq").on(table.schoolId, table.name),
    uniqueIndex("fee_discounts_school_code_uq").on(table.schoolId, table.code),
    index("fee_discounts_school_idx").on(table.schoolId),
  ],
);

export const studentFeeDiscounts = mysqlTable(
  "student_fee_discounts",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id),
    feeTypeId: bigint("feeTypeId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feeTypes.id),
    discountId: bigint("discountId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feeDiscounts.id),
    note: varchar("note", { length: 500 }),
    assignedBy: varchar("assignedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_fee_discounts_school_student_type_uq").on(
      table.schoolId,
      table.studentId,
      table.feeTypeId,
    ),
    index("student_fee_discounts_school_discount_idx").on(table.schoolId, table.discountId),
  ],
);

export const feeStructures = mysqlTable(
  "fee_structures",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schoolBranches.id),
    academicYearId: bigint("academicYearId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => academicYears.id),
    academicTermId: bigint("academicTermId", { mode: "number", unsigned: true }).references(
      () => academicTerms.id,
    ),
    classLevelId: bigint("classLevelId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classLevels.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .references(() => students.id),
    billingCategory: varchar("billingCategory", { length: 20 })
      .$type<FeeStructureBillingCategory>()
      .notNull()
      .default("all"),
    feeGroupId: bigint("feeGroupId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feeGroups.id),
    feeTypeId: bigint("feeTypeId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feeTypes.id),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    dueDate: date("dueDate", { mode: "string" }).notNull(),
    fineType: varchar("fineType", { length: 20 }).notNull().default("none"),
    fineValue: decimal("fineValue", { precision: 10, scale: 2 }).notNull().default("0"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("fee_structures_school_year_class_group_type_term_uq").on(
      table.schoolId,
      table.academicYearId,
      table.classLevelId,
      table.feeGroupId,
      table.feeTypeId,
      table.academicTermId,
      table.studentId,
      table.billingCategory,
    ),
    index("fee_structures_school_branch_year_idx").on(
      table.schoolId,
      table.branchId,
      table.academicYearId,
    ),
    index("fee_structures_school_term_idx").on(table.schoolId, table.academicTermId),
  ],
);

export const studentFeeInvoices = mysqlTable(
  "student_fee_invoices",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    invoiceNumber: varchar("invoiceNumber", { length: 40 }).notNull(),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id),
    enrollmentId: bigint("enrollmentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentEnrollments.id),
    feeStructureId: bigint("feeStructureId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feeStructures.id),
    discountId: bigint("discountId", { mode: "number", unsigned: true })
      .references(() => feeDiscounts.id),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    discountAmount: decimal("discountAmount", { precision: 12, scale: 2 }).notNull().default("0"),
    fineType: varchar("fineType", { length: 20 }).notNull().default("none"),
    fineValue: decimal("fineValue", { precision: 10, scale: 2 }).notNull().default("0"),
    dueDate: date("dueDate", { mode: "string" }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("unpaid"),
    generatedBy: varchar("generatedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("student_fee_invoices_school_enrollment_structure_uq").on(
      table.schoolId,
      table.enrollmentId,
      table.feeStructureId,
    ),
    uniqueIndex("student_fee_invoices_school_number_uq").on(table.schoolId, table.invoiceNumber),
    index("student_fee_invoices_school_status_due_idx").on(
      table.schoolId,
      table.status,
      table.dueDate,
    ),
    index("student_fee_invoices_school_student_idx").on(table.schoolId, table.studentId),
  ],
);

export const studentFeeInvoiceItems = mysqlTable(
  "student_fee_invoice_items",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    invoiceId: bigint("invoiceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentFeeInvoices.id, { onDelete: "cascade" }),
    feeStructureId: bigint("feeStructureId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feeStructures.id),
    discountId: bigint("discountId", { mode: "number", unsigned: true })
      .references(() => feeDiscounts.id),
    description: varchar("description", { length: 255 }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    discountAmount: decimal("discountAmount", { precision: 12, scale: 2 }).notNull().default("0"),
    fineType: varchar("fineType", { length: 20 }).notNull().default("none"),
    fineValue: decimal("fineValue", { precision: 10, scale: 2 }).notNull().default("0"),
    dueDate: date("dueDate", { mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("student_fee_invoice_items_invoice_structure_uq").on(table.invoiceId, table.feeStructureId),
    index("student_fee_invoice_items_school_structure_idx").on(table.schoolId, table.feeStructureId),
    index("student_fee_invoice_items_school_invoice_idx").on(table.schoolId, table.invoiceId),
  ],
);

export const feePayments = mysqlTable(
  "fee_payments",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    invoiceId: bigint("invoiceId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => studentFeeInvoices.id),
    invoiceItemId: bigint("invoiceItemId", { mode: "number", unsigned: true })
      .references(() => studentFeeInvoiceItems.id),
    receiptNumber: varchar("receiptNumber", { length: 40 }).notNull(),
    idempotencyKey: varchar("idempotencyKey", { length: 64 }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    fineAmount: decimal("fineAmount", { precision: 12, scale: 2 }).notNull().default("0"),
    reversedAmount: decimal("reversedAmount", { precision: 12, scale: 2 }).notNull().default("0"),
    paymentMethod: varchar("paymentMethod", { length: 30 }).notNull(),
    reference: varchar("reference", { length: 120 }),
    notes: varchar("notes", { length: 500 }),
    paidAt: timestamp("paidAt").notNull().defaultNow(),
    recordedBy: varchar("recordedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("fee_payments_school_receipt_uq").on(table.schoolId, table.receiptNumber),
    uniqueIndex("fee_payments_school_idempotency_uq").on(table.schoolId, table.idempotencyKey),
    index("fee_payments_school_paid_at_idx").on(table.schoolId, table.paidAt),
    index("fee_payments_school_invoice_idx").on(table.schoolId, table.invoiceId),
    index("fee_payments_school_invoice_item_idx").on(table.schoolId, table.invoiceId, table.invoiceItemId),
  ],
);

export const feePaymentReversals = mysqlTable(
  "fee_payment_reversals",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    paymentId: bigint("paymentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feePayments.id),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    fineAmount: decimal("fineAmount", { precision: 12, scale: 2 }).notNull().default("0"),
    reversalType: varchar("reversalType", { length: 20 }).notNull(),
    reason: varchar("reason", { length: 500 }).notNull(),
    reference: varchar("reference", { length: 120 }),
    idempotencyKey: varchar("idempotencyKey", { length: 64 }).notNull(),
    recordedBy: varchar("recordedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("fee_payment_reversals_school_idempotency_uq").on(table.schoolId, table.idempotencyKey),
    index("fee_payment_reversals_school_payment_idx").on(table.schoolId, table.paymentId),
  ],
);

export const feeAdvanceTransactions = mysqlTable(
  "fee_advance_transactions",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => students.id),
    invoiceId: bigint("invoiceId", { mode: "number", unsigned: true })
      .references(() => studentFeeInvoices.id),
    paymentId: bigint("paymentId", { mode: "number", unsigned: true })
      .references(() => feePayments.id),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    transactionType: varchar("transactionType", { length: 20 }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    receiptNumber: varchar("receiptNumber", { length: 40 }),
    idempotencyKey: varchar("idempotencyKey", { length: 64 }).notNull(),
    paymentMethod: varchar("paymentMethod", { length: 30 }),
    reference: varchar("reference", { length: 120 }),
    notes: varchar("notes", { length: 500 }),
    recordedBy: varchar("recordedBy", { length: 36 })
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("fee_advance_transactions_school_receipt_uq").on(table.schoolId, table.receiptNumber),
    uniqueIndex("fee_advance_transactions_school_idempotency_uq").on(table.schoolId, table.idempotencyKey),
    index("fee_advance_transactions_school_student_idx").on(table.schoolId, table.studentId, table.createdAt),
    index("fee_advance_transactions_school_invoice_idx").on(table.schoolId, table.invoiceId),
    index("fee_advance_transactions_school_payment_idx").on(table.schoolId, table.paymentId),
  ],
);

export const uploadedFiles = mysqlTable(
  "uploaded_files",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    uploadedBy: varchar("uploadedBy", { length: 36 })
      .references(() => user.id),
    storageKey: varchar("storageKey", { length: 700 }).notNull(),
    fileName: varchar("fileName", { length: 255 }).notNull(),
    contentType: varchar("contentType", { length: 150 }).notNull(),
    byteSize: int("byteSize", { unsigned: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("uploaded_files_storage_key_uq").on(table.storageKey),
    index("uploaded_files_school_created_idx").on(table.schoolId, table.createdAt),
  ],
);

export const schoolSignatureFiles = mysqlTable(
  "school_signature_files",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    uploadedFileId: bigint("uploadedFileId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => uploadedFiles.id, { onDelete: "cascade" }),
    uploadedBy: varchar("uploadedBy", { length: 36 }).references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("school_signature_files_school_file_uq").on(table.schoolId, table.uploadedFileId),
    index("school_signature_files_school_created_idx").on(table.schoolId, table.createdAt),
  ],
);

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => schools.id),
    actorUserId: varchar("actorUserId", { length: 36 })
      .notNull()
      .references(() => user.id),
    action: varchar("action", { length: 120 }).notNull(),
    resourceType: varchar("resourceType", { length: 100 }).notNull(),
    resourcePublicId: varchar("resourcePublicId", { length: 36 }).notNull(),
    changedFields: json("changedFields").$type<string[]>().notNull(),
    metadata: json("metadata").$type<Record<string, string | null> | null>(),
    createdAt: createdAt(),
  },
  (table) => [
    index("audit_logs_school_created_idx").on(table.schoolId, table.createdAt),
    index("audit_logs_actor_created_idx").on(table.actorUserId, table.createdAt),
  ],
);

export const platformSchoolDeletionAudits = mysqlTable(
  "platform_school_deletion_audits",
  {
    id: id(),
    schoolPublicId: varchar("schoolPublicId", { length: 36 }).notNull(),
    schoolName: varchar("schoolName", { length: 255 }).notNull(),
    deletedBy: varchar("deletedBy", { length: 36 }).notNull().references(() => user.id),
    deletedAt: timestamp("deletedAt").notNull().defaultNow(),
  },
  (table) => [
    index("platform_school_deletion_audits_school_idx").on(table.schoolPublicId),
    index("platform_school_deletion_audits_deleted_at_idx").on(table.deletedAt),
  ],
);

export const inventoryCategories = mysqlTable(
  "inventory_categories",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    description: varchar("description", { length: 500 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("inventory_categories_school_name_uq").on(table.schoolId, table.name),
    index("inventory_categories_school_idx").on(table.schoolId),
  ],
);

export const inventorySuppliers = mysqlTable(
  "inventory_suppliers",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    name: varchar("name", { length: 160 }).notNull(),
    contactName: varchar("contactName", { length: 160 }),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    address: varchar("address", { length: 1000 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("inventory_suppliers_school_name_uq").on(table.schoolId, table.name),
    index("inventory_suppliers_school_idx").on(table.schoolId),
  ],
);

export const inventoryLocations = mysqlTable(
  "inventory_locations",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    description: varchar("description", { length: 500 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("inventory_locations_school_name_uq").on(table.schoolId, table.name),
    index("inventory_locations_school_idx").on(table.schoolId),
  ],
);

export const inventoryItems = mysqlTable(
  "inventory_items",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    categoryId: bigint("categoryId", { mode: "number", unsigned: true }).notNull().references(() => inventoryCategories.id),
    supplierId: bigint("supplierId", { mode: "number", unsigned: true }).references(() => inventorySuppliers.id),
    locationId: bigint("locationId", { mode: "number", unsigned: true }).references(() => inventoryLocations.id),
    sku: varchar("sku", { length: 80 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: varchar("description", { length: 1000 }),
    unit: varchar("unit", { length: 40 }).notNull(),
    quantityOnHand: decimal("quantityOnHand", { precision: 12, scale: 3 }).notNull().default("0"),
    reorderLevel: decimal("reorderLevel", { precision: 12, scale: 3 }).notNull().default("0"),
    averageUnitCost: decimal("averageUnitCost", { precision: 12, scale: 2 }).notNull().default("0"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("inventory_items_school_sku_uq").on(table.schoolId, table.sku),
    index("inventory_items_school_category_idx").on(table.schoolId, table.categoryId),
    index("inventory_items_school_stock_idx").on(table.schoolId, table.quantityOnHand),
  ],
);

export const inventoryMovements = mysqlTable(
  "inventory_movements",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    itemId: bigint("itemId", { mode: "number", unsigned: true }).notNull().references(() => inventoryItems.id),
    supplierId: bigint("supplierId", { mode: "number", unsigned: true }).references(() => inventorySuppliers.id),
    locationId: bigint("locationId", { mode: "number", unsigned: true }).references(() => inventoryLocations.id),
    movementType: varchar("movementType", { length: 20 }).notNull(),
    quantity: decimal("quantity", { precision: 12, scale: 3 }).notNull(),
    quantityBefore: decimal("quantityBefore", { precision: 12, scale: 3 }).notNull(),
    quantityAfter: decimal("quantityAfter", { precision: 12, scale: 3 }).notNull(),
    unitCost: decimal("unitCost", { precision: 12, scale: 2 }).notNull().default("0"),
    reference: varchar("reference", { length: 120 }),
    note: varchar("note", { length: 500 }),
    recordedBy: varchar("recordedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    index("inventory_movements_school_item_date_idx").on(table.schoolId, table.itemId, table.createdAt),
    index("inventory_movements_school_type_date_idx").on(table.schoolId, table.movementType, table.createdAt),
  ],
);

export const inventoryAssets = mysqlTable(
  "inventory_assets",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    itemId: bigint("itemId", { mode: "number", unsigned: true }).references(() => inventoryItems.id),
    locationId: bigint("locationId", { mode: "number", unsigned: true }).references(() => inventoryLocations.id),
    assetTag: varchar("assetTag", { length: 80 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: varchar("description", { length: 1000 }),
    acquiredAt: date("acquiredAt", { mode: "string" }).notNull(),
    acquisitionCost: decimal("acquisitionCost", { precision: 12, scale: 2 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("inventory_assets_school_tag_uq").on(table.schoolId, table.assetTag),
    index("inventory_assets_school_location_idx").on(table.schoolId, table.locationId),
  ],
);

export const assetMaintenance = mysqlTable(
  "asset_maintenance",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    assetId: bigint("assetId", { mode: "number", unsigned: true }).notNull().references(() => inventoryAssets.id),
    maintenanceDate: date("maintenanceDate", { mode: "string" }).notNull(),
    description: varchar("description", { length: 1000 }).notNull(),
    cost: decimal("cost", { precision: 12, scale: 2 }).notNull().default("0"),
    performedBy: varchar("performedBy", { length: 160 }),
    recordedBy: varchar("recordedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [index("asset_maintenance_school_asset_date_idx").on(table.schoolId, table.assetId, table.maintenanceDate)],
);

export const libraryCategories = mysqlTable(
  "library_categories",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(() => schoolBranches.id),
    name: varchar("name", { length: 120 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("library_categories_school_name_uq").on(table.schoolId, table.name),
    index("library_categories_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const librarySubjects = mysqlTable(
  "library_subjects",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(() => schoolBranches.id),
    name: varchar("name", { length: 120 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("library_subjects_school_name_uq").on(table.schoolId, table.name),
    index("library_subjects_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const libraryMembers = mysqlTable(
  "library_members",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(() => schoolBranches.id),
    memberType: varchar("memberType", { length: 20 }).notNull().default("student"),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).references(() => students.id),
    staffMemberId: bigint("staffMemberId", { mode: "number", unsigned: true }).references(() => staffMembers.id),
    memberName: varchar("memberName", { length: 200 }),
    memberPhone: varchar("memberPhone", { length: 40 }),
    memberEmail: varchar("memberEmail", { length: 320 }),
    memberNumber: varchar("memberNumber", { length: 40 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("library_members_school_student_uq").on(table.schoolId, table.studentId),
    uniqueIndex("library_members_school_staff_uq").on(table.schoolId, table.staffMemberId),
    uniqueIndex("library_members_school_number_uq").on(table.schoolId, table.memberNumber),
    index("library_members_school_branch_status_idx").on(table.schoolId, table.branchId, table.status),
  ],
);

export const examReportSignatures = mysqlTable(
  "exam_report_signatures",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    role: varchar("role", { length: 30 }).notNull(),
    storageKey: varchar("storageKey", { length: 500 }).notNull(),
    fileName: varchar("fileName", { length: 160 }).notNull(),
    contentType: varchar("contentType", { length: 100 }).notNull(),
    updatedBy: varchar("updatedBy", { length: 36 }).notNull().references(() => user.id),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_report_signatures_school_role_uq").on(table.schoolId, table.role),
  ],
);

export const examTeacherSignatures = mysqlTable(
  "exam_teacher_signatures",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    teacherId: bigint("teacherId", { mode: "number", unsigned: true }).notNull().references(() => teachers.id),
    storageKey: varchar("storageKey", { length: 500 }).notNull(),
    fileName: varchar("fileName", { length: 160 }).notNull(),
    contentType: varchar("contentType", { length: 100 }).notNull(),
    uploadedBy: varchar("uploadedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    index("exam_teacher_signatures_school_teacher_created_idx").on(table.schoolId, table.teacherId, table.createdAt),
  ],
);

export const libraryBooks = mysqlTable(
  "library_books",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    branchId: bigint("branchId", { mode: "number", unsigned: true }).references(() => schoolBranches.id),
    categoryId: bigint("categoryId", { mode: "number", unsigned: true }).references(() => libraryCategories.id),
    subjectId: bigint("subjectId", { mode: "number", unsigned: true }).references(() => librarySubjects.id),
    bookNumber: varchar("bookNumber", { length: 40 }),
    isbn: varchar("isbn", { length: 20 }),
    title: varchar("title", { length: 200 }).notNull(),
    author: varchar("author", { length: 160 }).notNull(),
    publisher: varchar("publisher", { length: 160 }),
    category: varchar("category", { length: 100 }),
    description: varchar("description", { length: 1000 }),
    shelfLocation: varchar("shelfLocation", { length: 80 }),
    price: decimal("price", { precision: 12, scale: 2 }),
    totalCopies: int("totalCopies", { unsigned: true }).notNull().default(1),
    availableCopies: int("availableCopies", { unsigned: true }).notNull().default(1),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("library_books_school_isbn_uq").on(table.schoolId, table.isbn),
    uniqueIndex("library_books_school_number_uq").on(table.schoolId, table.bookNumber),
    index("library_books_school_title_idx").on(table.schoolId, table.title),
    index("library_books_school_status_idx").on(table.schoolId, table.status),
    index("library_books_school_category_idx").on(table.schoolId, table.categoryId),
    index("library_books_school_subject_idx").on(table.schoolId, table.subjectId),
  ],
);

export const libraryLoans = mysqlTable(
  "library_loans",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    bookId: bigint("bookId", { mode: "number", unsigned: true }).notNull().references(() => libraryBooks.id),
    studentId: bigint("studentId", { mode: "number", unsigned: true }).references(() => students.id),
    memberId: bigint("memberId", { mode: "number", unsigned: true }).references(() => libraryMembers.id),
    issuedAt: date("issuedAt", { mode: "string" }).notNull(),
    dueDate: date("dueDate", { mode: "string" }).notNull(),
    returnedAt: date("returnedAt", { mode: "string" }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    issuedBy: varchar("issuedBy", { length: 36 }).notNull().references(() => user.id),
    returnedBy: varchar("returnedBy", { length: 36 }).references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("library_loans_school_status_due_idx").on(table.schoolId, table.status, table.dueDate),
    index("library_loans_school_student_status_idx").on(table.schoolId, table.studentId, table.status),
    index("library_loans_school_book_status_idx").on(table.schoolId, table.bookId, table.status),
  ],
);

export const chartOfAccounts = mysqlTable(
  "chart_of_accounts",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    code: varchar("code", { length: 30 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    accountType: varchar("accountType", { length: 20 }).notNull(),
    description: varchar("description", { length: 500 }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("chart_of_accounts_school_code_uq").on(table.schoolId, table.code),
    index("chart_of_accounts_school_type_idx").on(table.schoolId, table.accountType),
  ],
);

export const schoolBankAccounts = mysqlTable(
  "school_bank_accounts",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    chartAccountId: bigint("chartAccountId", { mode: "number", unsigned: true }).notNull().references(() => chartOfAccounts.id),
    bankName: varchar("bankName", { length: 160 }).notNull(),
    accountName: varchar("accountName", { length: 160 }).notNull(),
    accountNumberLast4: varchar("accountNumberLast4", { length: 4 }),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    openingBalance: decimal("openingBalance", { precision: 12, scale: 2 }).notNull().default("0"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_bank_accounts_school_name_uq").on(table.schoolId, table.accountName),
    index("school_bank_accounts_school_status_idx").on(table.schoolId, table.status),
  ],
);

export const accountTransactions = mysqlTable(
  "account_transactions",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    transactionType: varchar("transactionType", { length: 20 }).notNull(),
    categoryAccountId: bigint("categoryAccountId", { mode: "number", unsigned: true }).notNull().references(() => chartOfAccounts.id),
    bankAccountId: bigint("bankAccountId", { mode: "number", unsigned: true }).references(() => schoolBankAccounts.id),
    payrollRecordId: bigint("payrollRecordId", { mode: "number", unsigned: true })
      .references(() => staffPayrollRecords.id),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    transactionDate: date("transactionDate", { mode: "string" }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    description: varchar("description", { length: 1000 }).notNull(),
    payee: varchar("payee", { length: 200 }),
    reference: varchar("reference", { length: 120 }),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    submittedBy: varchar("submittedBy", { length: 36 }).notNull().references(() => user.id),
    approvedBy: varchar("approvedBy", { length: 36 }).references(() => user.id),
    approvedAt: timestamp("approvedAt"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("account_transactions_school_type_date_idx").on(table.schoolId, table.transactionType, table.transactionDate),
    index("account_transactions_school_status_date_idx").on(table.schoolId, table.status, table.transactionDate),
    index("account_transactions_school_bank_idx").on(table.schoolId, table.bankAccountId),
    uniqueIndex("account_transactions_school_payroll_uq").on(table.schoolId, table.payrollRecordId),
  ],
);

export const fundTransfers = mysqlTable(
  "fund_transfers",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    sourceBankAccountId: bigint("sourceBankAccountId", { mode: "number", unsigned: true }).notNull().references(() => schoolBankAccounts.id),
    destinationBankAccountId: bigint("destinationBankAccountId", { mode: "number", unsigned: true }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    transferDate: date("transferDate", { mode: "string" }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    reference: varchar("reference", { length: 120 }),
    note: varchar("note", { length: 500 }),
    recordedBy: varchar("recordedBy", { length: 36 }).notNull().references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "fund_transfers_destination_bank_fk",
      columns: [table.destinationBankAccountId],
      foreignColumns: [schoolBankAccounts.id],
    }),
    index("fund_transfers_school_date_idx").on(table.schoolId, table.transferDate),
  ],
);

export const generalLedgerEntries = mysqlTable(
  "general_ledger_entries",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    entryNumber: varchar("entryNumber", { length: 40 }).notNull(),
    sourceType: varchar("sourceType", { length: 40 }).notNull(),
    sourcePublicId: varchar("sourcePublicId", { length: 36 }).notNull(),
    reversalOfPublicId: varchar("reversalOfPublicId", { length: 36 }),
    postingDate: date("postingDate", { mode: "string" }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    description: varchar("description", { length: 1000 }).notNull(),
    createdBy: varchar("createdBy", { length: 36 }).references(() => user.id),
    postedAt: timestamp("postedAt").notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("general_ledger_entries_school_number_uq").on(table.schoolId, table.entryNumber),
    uniqueIndex("general_ledger_entries_school_source_uq").on(table.schoolId, table.sourceType, table.sourcePublicId),
    index("general_ledger_entries_school_date_idx").on(table.schoolId, table.postingDate, table.id),
    index("general_ledger_entries_school_reversal_idx").on(table.schoolId, table.reversalOfPublicId),
  ],
);

export const generalLedgerLines = mysqlTable(
  "general_ledger_lines",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    entryId: bigint("entryId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => generalLedgerEntries.id),
    lineNumber: int("lineNumber", { unsigned: true }).notNull(),
    accountId: bigint("accountId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => chartOfAccounts.id),
    bankAccountId: bigint("bankAccountId", { mode: "number", unsigned: true })
      .references(() => schoolBankAccounts.id),
    debitAmount: decimal("debitAmount", { precision: 12, scale: 2 }).notNull().default("0"),
    creditAmount: decimal("creditAmount", { precision: 12, scale: 2 }).notNull().default("0"),
    description: varchar("description", { length: 500 }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("general_ledger_lines_entry_number_uq").on(table.entryId, table.lineNumber),
    index("general_ledger_lines_school_account_entry_idx").on(table.schoolId, table.accountId, table.entryId),
    index("general_ledger_lines_school_bank_entry_idx").on(table.schoolId, table.bankAccountId, table.entryId),
  ],
);

export const bankReconciliations = mysqlTable(
  "bank_reconciliations",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    bankAccountId: bigint("bankAccountId", { mode: "number", unsigned: true }).notNull().references(() => schoolBankAccounts.id),
    statementStartDate: date("statementStartDate", { mode: "string" }).notNull(),
    statementEndDate: date("statementEndDate", { mode: "string" }).notNull(),
    openingBalance: decimal("openingBalance", { precision: 12, scale: 2 }).notNull(),
    closingBalance: decimal("closingBalance", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    completedBy: varchar("completedBy", { length: 36 }).references(() => user.id),
    completedAt: timestamp("completedAt"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("bank_reconciliations_school_bank_period_uq")
      .on(table.schoolId, table.bankAccountId, table.statementStartDate, table.statementEndDate),
    index("bank_reconciliations_school_status_end_idx")
      .on(table.schoolId, table.status, table.statementEndDate),
  ],
);

export const bankReconciliationItems = mysqlTable(
  "bank_reconciliation_items",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    reconciliationId: bigint("reconciliationId", { mode: "number", unsigned: true })
      .notNull(),
    lineNumber: int("lineNumber", { unsigned: true }).notNull(),
    transactionDate: date("transactionDate", { mode: "string" }).notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    reference: varchar("reference", { length: 120 }),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    matchedLedgerLineId: bigint("matchedLedgerLineId", { mode: "number", unsigned: true }),
    matchedBy: varchar("matchedBy", { length: 36 }).references(() => user.id),
    matchedAt: timestamp("matchedAt"),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: "bank_recon_items_reconciliation_fk",
      columns: [table.reconciliationId],
      foreignColumns: [bankReconciliations.id],
    }),
    foreignKey({
      name: "bank_recon_items_ledger_line_fk",
      columns: [table.matchedLedgerLineId],
      foreignColumns: [generalLedgerLines.id],
    }),
    uniqueIndex("bank_reconciliation_items_recon_line_uq").on(table.reconciliationId, table.lineNumber),
    uniqueIndex("bank_reconciliation_items_matched_line_uq").on(table.matchedLedgerLineId),
    index("bank_reconciliation_items_school_recon_date_idx")
      .on(table.schoolId, table.reconciliationId, table.transactionDate),
  ],
);

export const schoolBudgets = mysqlTable(
  "school_budgets",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    name: varchar("name", { length: 160 }).notNull(),
    startDate: date("startDate", { mode: "string" }).notNull(),
    endDate: date("endDate", { mode: "string" }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    createdBy: varchar("createdBy", { length: 36 }).notNull().references(() => user.id),
    approvedBy: varchar("approvedBy", { length: 36 }).references(() => user.id),
    approvedAt: timestamp("approvedAt"),
    archivedBy: varchar("archivedBy", { length: 36 }).references(() => user.id),
    archivedAt: timestamp("archivedAt"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("school_budgets_school_name_idx").on(table.schoolId, table.name),
    index("school_budgets_school_status_period_idx").on(table.schoolId, table.status, table.startDate, table.endDate),
  ],
);

export const schoolBudgetLines = mysqlTable(
  "school_budget_lines",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    budgetId: bigint("budgetId", { mode: "number", unsigned: true }).notNull().references(() => schoolBudgets.id),
    accountId: bigint("accountId", { mode: "number", unsigned: true }).notNull().references(() => chartOfAccounts.id),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    note: varchar("note", { length: 500 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_budget_lines_budget_account_uq").on(table.budgetId, table.accountId),
    index("school_budget_lines_school_budget_idx").on(table.schoolId, table.budgetId),
  ],
);

export const schoolPrintSettings = mysqlTable(
  "school_print_settings",
  {
    id: id(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().unique().references(() => schools.id),
    pageSize: varchar("pageSize", { length: 20 }).notNull().default("A4"),
    orientation: varchar("orientation", { length: 20 }).notNull().default("portrait"),
    reportCardTemplate: varchar("reportCardTemplate", { length: 30 }).notNull().default("minimal-editorial"),
    marginMm: int("marginMm", { unsigned: true }).notNull().default(12),
    showSchoolLogo: boolean("showSchoolLogo").notNull().default(true),
    footerText: varchar("footerText", { length: 500 }),
    showFooterLogo: boolean("showFooterLogo").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
);

export const schoolPrintHeadings = mysqlTable(
  "school_print_headings",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    title: varchar("title", { length: 120 }).notNull(),
    subtitle: varchar("subtitle", { length: 250 }).notNull().default(""),
    isDefault: boolean("isDefault").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("school_print_heading_school_title_uq").on(table.schoolId, table.title),
    index("school_print_heading_school_default_idx").on(table.schoolId, table.isDefault),
  ],
);

export const schoolPrintFormats = mysqlTable(
  "school_print_formats",
  {
    id: id(),
    publicId: varchar("publicId", { length: 36 }).notNull().unique(),
    schoolId: bigint("schoolId", { mode: "number", unsigned: true }).notNull().references(() => schools.id),
    name: varchar("name", { length: 120 }).notNull(),
    documentType: varchar("documentType", { length: 40 }).notNull(),
    pageSize: varchar("pageSize", { length: 20 }).notNull().default("A4"),
    orientation: varchar("orientation", { length: 20 }).notNull().default("portrait"),
    marginMm: int("marginMm", { unsigned: true }).notNull().default(12),
    headingId: bigint("headingId", { mode: "number", unsigned: true }),
    showSchoolLogo: boolean("showSchoolLogo").notNull().default(true),
    footerText: varchar("footerText", { length: 500 }),
    showFooterLogo: boolean("showFooterLogo"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: "school_print_formats_heading_fk",
      columns: [table.headingId],
      foreignColumns: [schoolPrintHeadings.id],
    }),
    uniqueIndex("school_print_formats_school_name_uq").on(table.schoolId, table.name),
    uniqueIndex("school_print_formats_school_type_uq").on(table.schoolId, table.documentType),
  ],
);
