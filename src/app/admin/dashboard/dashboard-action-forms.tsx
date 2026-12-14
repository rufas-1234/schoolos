import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import {
  academicYears,
  classLevels,
  classSections,
  classSubjects,
  examAttendance,
  examClasses,
  examComponentMarks,
  examComponents,
  examGradeBands,
  examGradingScales,
  examMarks,
  examSubjects,
  examinations,
  feePayments,
  schoolBranches,
  schoolCurrencies,
  schoolMemberships,
  schools,
  staffDepartments,
  staffDesignations,
  staffMembers,
  staffSettings,
  subjects,
  studentAttendance,
  studentCategories,
  studentElectiveSelections,
  studentEnrollments,
  studentFeeInvoices,
  studentFeeInvoiceItems,
  studentSettings,
  students,
  teachers,
  user,
} from "@/db/schema";
import { db } from "@/db";
import { AttendanceWorkspace } from "@/app/admin/academics/attendance-workspace";
import { TeacherClassAttendance } from "@/app/portal/teacher/teacher-class-attendance";
import { CommunicationEditorForm } from "@/app/admin/communications/communication-forms";
import { SchoolEventForm } from "@/app/admin/events/event-forms";
import { RecordFeePaymentForm, type PaymentInvoiceOption } from "@/app/admin/fees/fee-forms";
import {
  canEnterExamMarks,
  type GradeBand,
} from "@/lib/examination-policy";
import { getExamSubjectMarkEntryScope } from "@/lib/exam-subject-teacher-scope";
import { getSchoolAcademicYearSelection } from "@/lib/academic-year-selection";
import { isAttendanceStatus } from "@/lib/attendance-policy";
import { normalizeStudentFieldSettings } from "@/lib/student-settings";
import {
  defaultRequiredStaffFields,
  defaultVisibleStaffFields,
  normalizeRequiredStaffFields,
  normalizeVisibleStaffFields,
} from "@/lib/staff-settings";
import { todayInTimezone } from "@/lib/school-date";
import { calculateFineMinorUnits, parseMoneyToMinorUnits } from "@/lib/fees-policy";
import { allocateConsolidatedPayments } from "@/lib/consolidated-fee-invoicing";
import { requireSchoolPermission } from "@/lib/access-control";
import { SaveMarksForm } from "../examinations/examination-forms";
import { SchoolSettingsForm } from "../settings/school-settings-form";
import { StaffForm } from "../staff/staff-form";
import { StudentForm } from "../students/student-form";

export async function CreateNoticeActionForm() {
  const context = await requireSchoolPermission([
    "communications.manage",
    "school.settings.manage",
    "roles.manage",
  ]);
  return (
    <CommunicationEditorForm
      defaultCategory="announcement"
      defaultIssueDate={todayInTimezone(context.schoolTimezone)}
      savedSignatures={[]}
    />
  );
}

export async function AddStudentActionForm() {
  const context = await requireSchoolPermission(["students.view", "students.create"]);
  const [savedSettings, branches, years, classes, sections, categories] = await Promise.all([
    db.select({ fields: studentSettings.fields })
      .from(studentSettings)
      .where(eq(studentSettings.schoolId, context.schoolId))
      .limit(1),
    db.select({ id: schoolBranches.id, name: schoolBranches.name })
      .from(schoolBranches)
      .where(and(eq(schoolBranches.schoolId, context.schoolId), eq(schoolBranches.status, "active")))
      .orderBy(asc(schoolBranches.name)),
    db.select({ id: academicYears.id, name: academicYears.name })
      .from(academicYears)
      .where(and(eq(academicYears.schoolId, context.schoolId), eq(academicYears.status, "active")))
      .orderBy(desc(academicYears.startDate)),
    db.select({
      id: classLevels.id,
      branchId: classLevels.branchId,
      name: classLevels.name,
    })
      .from(classLevels)
      .innerJoin(schoolBranches, eq(classLevels.branchId, schoolBranches.id))
      .where(and(eq(classLevels.schoolId, context.schoolId), eq(schoolBranches.status, "active")))
      .orderBy(asc(schoolBranches.name), asc(classLevels.name)),
    db.select({
      id: classSections.id,
      academicYearId: classSections.academicYearId,
      classLevelId: classSections.classLevelId,
      branchId: classLevels.branchId,
      name: classSections.name,
      className: classLevels.name,
      yearName: academicYears.name,
    })
      .from(classSections)
      .innerJoin(academicYears, and(
        eq(classSections.academicYearId, academicYears.id),
        eq(academicYears.schoolId, context.schoolId),
        eq(academicYears.status, "active"),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .where(eq(classSections.schoolId, context.schoolId))
      .orderBy(asc(academicYears.startDate), asc(classLevels.name), asc(classSections.name)),
    db.select({
      id: studentCategories.id,
      branchId: studentCategories.branchId,
      name: studentCategories.name,
    })
      .from(studentCategories)
      .innerJoin(schoolBranches, eq(studentCategories.branchId, schoolBranches.id))
      .where(and(eq(studentCategories.schoolId, context.schoolId), eq(schoolBranches.status, "active")))
      .orderBy(asc(studentCategories.name)),
  ]);

  return (
    <StudentForm
      branches={branches.map((branch) => ({ id: branch.id, label: branch.name }))}
      years={years.map((year) => ({ id: year.id, label: year.name }))}
      classes={classes.map((classLevel) => ({
        id: classLevel.id,
        branchId: classLevel.branchId,
        label: classLevel.name,
      }))}
      sections={sections.map((section) => ({
        id: section.id,
        academicYearId: section.academicYearId,
        classLevelId: section.classLevelId,
        label: `${section.className} ${section.name} · ${section.yearName}`,
      }))}
      categories={categories.map((category) => ({
        id: category.id,
        branchId: category.branchId,
        label: category.name,
      }))}
      settings={normalizeStudentFieldSettings(savedSettings[0]?.fields)}
    />
  );
}

export async function AddStaffActionForm() {
  const context = await requireSchoolPermission(["staff.manage", "school.settings.manage"]);
  const branches = await db.select({
    id: schoolBranches.id,
    name: schoolBranches.name,
    code: schoolBranches.code,
  }).from(schoolBranches)
    .where(and(
      eq(schoolBranches.schoolId, context.schoolId),
      eq(schoolBranches.status, "active"),
    ))
    .orderBy(asc(schoolBranches.name));
  const [accounts, departments, designations, settings] = await Promise.all([
    db.select({
      id: user.id,
      name: user.name,
      email: user.email,
      membershipStatus: schoolMemberships.status,
    }).from(schoolMemberships)
      .innerJoin(user, eq(schoolMemberships.userId, user.id))
      .where(and(
        eq(schoolMemberships.schoolId, context.schoolId),
        eq(user.isActive, true),
      ))
      .orderBy(asc(user.name)),
    db.select({
      id: staffDepartments.id,
      name: staffDepartments.name,
      branchId: staffDepartments.branchId,
    }).from(staffDepartments)
      .where(eq(staffDepartments.schoolId, context.schoolId))
      .orderBy(asc(staffDepartments.name)),
    db.select({
      id: staffDesignations.id,
      name: staffDesignations.name,
      branchId: staffDesignations.branchId,
    }).from(staffDesignations)
      .where(eq(staffDesignations.schoolId, context.schoolId))
      .orderBy(asc(staffDesignations.name)),
    db.select({
      requiredFields: staffSettings.requiredFields,
      visibleFields: staffSettings.visibleFields,
    }).from(staffSettings)
      .where(eq(staffSettings.schoolId, context.schoolId))
      .limit(1),
  ]);

  return (
    <StaffForm
      accounts={accounts}
      branches={branches}
      departments={departments}
      designations={designations}
      requiredFields={normalizeRequiredStaffFields(settings[0]?.requiredFields ?? defaultRequiredStaffFields)}
      visibleFields={normalizeVisibleStaffFields(settings[0]?.visibleFields ?? defaultVisibleStaffFields)}
    />
  );
}

export async function SchoolSettingsActionForm() {
  const context = await requireSchoolPermission("school.settings.manage");
  const [school] = await db.select({
    name: schools.name,
    email: schools.email,
    phone: schools.phone,
    address: schools.address,
    currency: schools.currency,
    timezone: schools.timezone,
  }).from(schools)
    .where(eq(schools.id, context.schoolId))
    .limit(1);
  if (!school) throw new Error("School profile was not found.");
  const currencies = await db.select({
    code: schoolCurrencies.code,
    name: schoolCurrencies.name,
    symbol: schoolCurrencies.symbol,
    isDefault: schoolCurrencies.isDefault,
  }).from(schoolCurrencies)
    .where(eq(schoolCurrencies.schoolId, context.schoolId));
  return <SchoolSettingsForm school={school} currencies={currencies} />;
}

export async function CreateEventActionForm() {
  await requireSchoolPermission([
    "communications.manage",
    "school.settings.manage",
    "roles.manage",
  ]);
  return <SchoolEventForm />;
}

export async function RecordPaymentActionForm() {
  const context = await requireSchoolPermission(["payments.record", "fees.manage"]);
  const [school, invoices] = await Promise.all([
    db.select({ currency: schools.currency }).from(schools)
      .where(eq(schools.id, context.schoolId))
      .limit(1),
    db.select({
      id: studentFeeInvoices.id,
      invoiceNumber: studentFeeInvoices.invoiceNumber,
      firstName: students.firstName,
      lastName: students.lastName,
      currency: studentFeeInvoices.currency,
      amount: studentFeeInvoices.amount,
      discountAmount: studentFeeInvoices.discountAmount,
      dueDate: studentFeeInvoices.dueDate,
      fineType: studentFeeInvoices.fineType,
      fineValue: studentFeeInvoices.fineValue,
    }).from(studentFeeInvoices)
      .innerJoin(students, and(
        eq(students.id, studentFeeInvoices.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentFeeInvoices.schoolId, context.schoolId),
        inArray(studentFeeInvoices.status, ["unpaid", "partial"]),
      ))
      .orderBy(desc(studentFeeInvoices.dueDate), desc(studentFeeInvoices.id))
      .limit(100),
  ]);
  const [invoiceItemRows, invoicePaymentRows] = await Promise.all([
    invoices.length ? db.select({
      invoiceId: studentFeeInvoiceItems.invoiceId,
      id: studentFeeInvoiceItems.id,
      description: studentFeeInvoiceItems.description,
      amount: studentFeeInvoiceItems.amount,
      discountAmount: studentFeeInvoiceItems.discountAmount,
      fineType: studentFeeInvoiceItems.fineType,
      fineValue: studentFeeInvoiceItems.fineValue,
      dueDate: studentFeeInvoiceItems.dueDate,
    }).from(studentFeeInvoiceItems).where(and(
      eq(studentFeeInvoiceItems.schoolId, context.schoolId),
      inArray(studentFeeInvoiceItems.invoiceId, invoices.map((invoice) => invoice.id)),
    )).orderBy(asc(studentFeeInvoiceItems.dueDate), asc(studentFeeInvoiceItems.id)) : Promise.resolve([]),
    invoices.length ? db.select({
      id: feePayments.id,
      invoiceId: feePayments.invoiceId,
      invoiceItemId: feePayments.invoiceItemId,
      amount: feePayments.amount,
      reversedAmount: feePayments.reversedAmount,
    }).from(feePayments).where(and(
      eq(feePayments.schoolId, context.schoolId),
      inArray(feePayments.invoiceId, invoices.map((invoice) => invoice.id)),
    )).orderBy(asc(feePayments.paidAt), asc(feePayments.id)) : Promise.resolve([]),
  ]);
  const itemsByInvoice = new Map<number, typeof invoiceItemRows>();
  for (const item of invoiceItemRows) {
    const items = itemsByInvoice.get(item.invoiceId) ?? [];
    items.push(item);
    itemsByInvoice.set(item.invoiceId, items);
  }
  const paymentsByInvoice = new Map<number, typeof invoicePaymentRows>();
  for (const payment of invoicePaymentRows) {
    const payments = paymentsByInvoice.get(payment.invoiceId) ?? [];
    payments.push(payment);
    paymentsByInvoice.set(payment.invoiceId, payments);
  }
  const today = todayInTimezone(context.schoolTimezone);
  const payableInvoices: PaymentInvoiceOption[] = invoices.flatMap((invoice) => {
    const storedItems = itemsByInvoice.get(invoice.id)?.length
      ? itemsByInvoice.get(invoice.id)!
      : [{
        invoiceId: invoice.id,
        id: 0,
        description: "Fee",
        amount: invoice.amount,
        discountAmount: invoice.discountAmount,
        fineType: invoice.fineType,
        fineValue: invoice.fineValue,
        dueDate: invoice.dueDate,
      }];
    const itemLines = storedItems.map((item) => {
      const amountMinor = parseMoneyToMinorUnits(item.amount);
      const discountMinor = parseMoneyToMinorUnits(item.discountAmount);
      if (amountMinor === null || discountMinor === null) {
        throw new Error(`Invoice item amount for ${invoice.invoiceNumber} is invalid.`);
      }
      const fineMinor = today > item.dueDate
        ? calculateFineMinorUnits(amountMinor - discountMinor, item.fineType, item.fineValue)
        : 0;
      if (fineMinor === null) throw new Error(`Invoice item fine for ${invoice.invoiceNumber} is invalid.`);
      return { id: item.id, amountMinor, discountMinor, fineMinor };
    });
    const allocations = allocateConsolidatedPayments(itemLines, (paymentsByInvoice.get(invoice.id) ?? []).map((payment) => {
      const amountMinor = parseMoneyToMinorUnits(payment.amount);
      const reversedMinor = parseMoneyToMinorUnits(payment.reversedAmount);
      if (amountMinor === null || reversedMinor === null) {
        throw new Error(`Payment total for invoice ${invoice.invoiceNumber} is invalid.`);
      }
      return { amountMinor, reversedMinor, invoiceItemId: payment.invoiceItemId };
    }));
    const balanceMinor = allocations.reduce((total, item) => total + item.balanceMinor, 0);
    if (balanceMinor <= 0) return [];
    return [{
      id: invoice.id,
      label: `${invoice.invoiceNumber} · ${invoice.firstName} ${invoice.lastName} · ${invoice.currency}`,
      currency: invoice.currency,
      suggestedAmount: (balanceMinor / 100).toFixed(2),
      items: storedItems.flatMap((item, index) => allocations[index].balanceMinor > 0
        ? [{
          id: item.id,
          label: item.description,
          balance: (allocations[index].balanceMinor / 100).toFixed(2),
        }]
        : []),
    }];
  });
  if (!payableInvoices.length) {
    return <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">There are no unpaid invoices available for payment.</p>;
  }
  return (
    <RecordFeePaymentForm
      currency={school[0]?.currency ?? "USD"}
      idempotencyKey={randomUUID()}
      invoices={payableInvoices}
    />
  );
}

export async function TakeAttendanceActionForm() {
  const context = await requireSchoolPermission([
    "academics.manage",
    "school.settings.manage",
    "results.enter",
  ]);
  const canManageAttendance = context.grantedPermissions.some((permission) =>
    permission === "academics.manage" || permission === "school.settings.manage",
  );
  const today = todayInTimezone(context.schoolTimezone);
  const yearSelection = await getSchoolAcademicYearSelection(context.schoolId);

  if (canManageAttendance) {
    if (!yearSelection.selectedYear) {
      return <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">Select an active academic year before taking attendance.</p>;
    }
    const sections = await db.select({
      id: classSections.id,
      classLevelId: classSections.classLevelId,
      name: classSections.name,
      className: classLevels.name,
      yearName: academicYears.name,
    }).from(classSections)
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
        eq(classLevels.status, "active"),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
        eq(academicYears.status, "active"),
      ))
      .where(and(
        eq(classSections.schoolId, context.schoolId),
        eq(classSections.academicYearId, yearSelection.selectedYear.id),
      ))
      .orderBy(asc(classLevels.name), asc(classSections.name));
    const selected = sections[0];
    if (!selected) {
      return <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">No active class sections are available for this academic year.</p>;
    }
    const roster = await db.select({
      studentId: students.id,
      firstName: students.firstName,
      lastName: students.lastName,
      admissionNumber: students.admissionNumber,
      status: studentAttendance.status,
      note: studentAttendance.note,
    }).from(studentEnrollments)
      .innerJoin(students, and(
        eq(students.id, studentEnrollments.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .leftJoin(studentAttendance, and(
        eq(studentAttendance.schoolId, context.schoolId),
        eq(studentAttendance.studentId, students.id),
        eq(studentAttendance.classSectionId, selected.id),
        eq(studentAttendance.attendanceDate, today),
      ))
      .where(and(
        eq(studentEnrollments.schoolId, context.schoolId),
        eq(studentEnrollments.classSectionId, selected.id),
        eq(studentEnrollments.academicYearId, yearSelection.selectedYear.id),
        eq(studentEnrollments.status, "enrolled"),
        ne(students.status, "disabled"),
      ))
      .orderBy(asc(students.lastName), asc(students.firstName));
    return (
      <AttendanceWorkspace
        key={`${selected.id}:${today}`}
        sections={[{ id: selected.id, label: `${selected.className} ${selected.name} · ${selected.yearName}` }]}
        schoolName={context.schoolName}
        schoolLogoUrl={context.schoolLogoUrl}
        selectedSectionId={String(selected.id)}
        attendanceDate={today}
        roster={roster.map((student) => ({
          ...student,
          status: typeof student.status === "string" && isAttendanceStatus(student.status)
            ? student.status
            : null,
        }))}
        canManageAttendance
        dashboardMode
      />
    );
  }

  const teacherRecords = await db.select({ id: teachers.id })
    .from(teachers)
    .innerJoin(staffMembers, and(
      eq(staffMembers.id, teachers.staffMemberId!),
      eq(staffMembers.schoolId, context.schoolId),
      eq(staffMembers.linkedUserId, context.user.id),
      eq(staffMembers.status, "active"),
    ))
    .where(and(
      eq(teachers.schoolId, context.schoolId),
      eq(teachers.status, "active"),
    ));
  const teacherIds = teacherRecords.map((teacher) => teacher.id);
  if (!teacherIds.length || !yearSelection.selectedYear) {
    return <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">No assigned class register is available for your account.</p>;
  }
  const sections = await db.select({
    id: classSections.id,
    classLevelId: classSections.classLevelId,
    name: classSections.name,
    className: classLevels.name,
    yearName: academicYears.name,
  }).from(classSections)
    .innerJoin(classLevels, and(
      eq(classLevels.id, classSections.classLevelId),
      eq(classLevels.schoolId, context.schoolId),
    ))
    .innerJoin(academicYears, and(
      eq(academicYears.id, classSections.academicYearId),
      eq(academicYears.schoolId, context.schoolId),
      eq(academicYears.status, "active"),
    ))
    .where(and(
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.academicYearId, yearSelection.selectedYear.id),
      inArray(classSections.classTeacherId, teacherIds),
    ))
    .orderBy(asc(classLevels.name), asc(classSections.name));
  const selected = sections[0];
  if (!selected) {
    return <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">No class-teacher attendance register is assigned to your account.</p>;
  }
  const roster = await db.select({
    id: students.id,
    enrollmentId: studentEnrollments.id,
    firstName: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    rollNumber: studentEnrollments.rollNumber,
    status: studentAttendance.status,
    note: studentAttendance.note,
  }).from(studentEnrollments)
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .leftJoin(studentAttendance, and(
      eq(studentAttendance.enrollmentId, studentEnrollments.id),
      eq(studentAttendance.classSectionId, selected.id),
      eq(studentAttendance.attendanceDate, today),
      eq(studentAttendance.schoolId, context.schoolId),
    ))
    .where(and(
      eq(studentEnrollments.schoolId, context.schoolId),
      eq(studentEnrollments.classSectionId, selected.id),
      eq(studentEnrollments.academicYearId, yearSelection.selectedYear.id),
      eq(studentEnrollments.status, "enrolled"),
      ne(students.status, "disabled"),
    ))
    .orderBy(asc(students.lastName), asc(students.firstName));
  return (
    <div>
      <p className="mb-3 text-sm font-medium text-slate-700">{selected.className} {selected.name} · {selected.yearName}</p>
      <TeacherClassAttendance
        sections={[{ id: selected.id, label: `${selected.className} ${selected.name} · ${selected.yearName}` }]}
        selectedSectionId={String(selected.id)}
        attendanceDate={today}
        students={roster.map((student) => ({
          ...student,
          status: typeof student.status === "string" && isAttendanceStatus(student.status)
            ? student.status
            : null,
          absencesInLast30Days: 0,
          publishedReports: [],
        }))}
        dashboardMode
      />
    </div>
  );
}

export async function EnterMarksActionForm() {
  const context = await requireSchoolPermission(["results.enter", "results.publish"]);
  if (!context.grantedPermissions.includes("results.enter")) {
    return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Your account can publish results but does not have permission to enter marks.</p>;
  }
  const yearSelection = await getSchoolAcademicYearSelection(context.schoolId);
  const candidates = await db.select({
    id: examSubjects.id,
    examClassId: examClasses.id,
    className: classLevels.name,
    classLevelId: classLevels.id,
    subjectName: subjects.name,
    maxMarks: examSubjects.maxMarks,
    classSubjectId: classSubjects.id,
    isCompulsory: classSubjects.isCompulsory,
    status: examSubjects.status,
    examName: examinations.name,
    examStatus: examinations.status,
    yearId: examinations.academicYearId,
    scaleId: examGradingScales.id,
  }).from(examSubjects)
    .innerJoin(examClasses, and(
      eq(examClasses.id, examSubjects.examClassId),
      eq(examClasses.schoolId, context.schoolId),
    ))
    .innerJoin(examinations, and(
      eq(examinations.id, examClasses.examinationId),
      eq(examinations.schoolId, context.schoolId),
      eq(examinations.status, "open"),
    ))
    .innerJoin(classLevels, and(
      eq(classLevels.id, examClasses.classLevelId),
      eq(classLevels.schoolId, context.schoolId),
    ))
    .innerJoin(classSubjects, and(
      eq(classSubjects.id, examSubjects.classSubjectId),
      eq(classSubjects.schoolId, context.schoolId),
    ))
    .innerJoin(subjects, and(
      eq(subjects.id, classSubjects.subjectId),
      eq(subjects.schoolId, context.schoolId),
    ))
    .innerJoin(examGradingScales, and(
      eq(examGradingScales.id, examinations.gradingScaleId),
      eq(examGradingScales.schoolId, context.schoolId),
    ))
    .where(and(
      eq(examSubjects.schoolId, context.schoolId),
      eq(examSubjects.status, "draft"),
      yearSelection.selectedYear
        ? eq(examinations.academicYearId, yearSelection.selectedYear.id)
        : undefined,
    ))
    .orderBy(desc(examinations.startDate), asc(subjects.name))
    .limit(50);

  let selectedSubject: (typeof candidates)[number] | null = null;
  let selectedScope: Awaited<ReturnType<typeof getExamSubjectMarkEntryScope>>;
  for (const candidate of candidates) {
    const scope = await getExamSubjectMarkEntryScope(candidate.id, context.schoolId, context.user.id);
    if (canEnterExamMarks(context.grantedPermissions, Boolean(scope?.isSubjectTeacher))) {
      selectedSubject = candidate;
      selectedScope = scope;
      break;
    }
  }
  if (!selectedSubject) {
    return <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">No open assessment assigned to your account is available for marks entry.</p>;
  }

  const rosterSectionIds = !context.grantedPermissions.some((permission) =>
    permission === "examinations.create" || permission === "results.publish",
  )
    ? selectedScope?.sectionIds ?? []
    : null;
  const roster = await db.select({
    markId: examMarks.id,
    enrollmentId: studentEnrollments.id,
    firstName: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    marks: examMarks.marks,
    teacherRemark: examMarks.teacherRemark,
    attendanceStatus: examAttendance.status,
  }).from(examMarks)
    .innerJoin(studentEnrollments, and(
      eq(studentEnrollments.id, examMarks.enrollmentId),
      eq(studentEnrollments.schoolId, context.schoolId),
    ))
    .leftJoin(examAttendance, and(
      eq(examAttendance.examSubjectId, examMarks.examSubjectId),
      eq(examAttendance.enrollmentId, studentEnrollments.id),
      eq(examAttendance.schoolId, context.schoolId),
    ))
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .innerJoin(classSections, and(
      eq(classSections.id, studentEnrollments.classSectionId),
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, selectedSubject.classLevelId),
      eq(classSections.academicYearId, selectedSubject.yearId),
    ))
    .leftJoin(studentElectiveSelections, and(
      eq(studentElectiveSelections.studentEnrollmentId, studentEnrollments.id),
      eq(studentElectiveSelections.classSubjectId, selectedSubject.classSubjectId),
      eq(studentElectiveSelections.schoolId, context.schoolId),
    ))
    .where(and(
      eq(examMarks.examSubjectId, selectedSubject.id),
      eq(examMarks.schoolId, context.schoolId),
      ...(!selectedSubject.isCompulsory
        ? [eq(studentElectiveSelections.status, "selected")]
        : []),
      ...(rosterSectionIds ? [inArray(classSections.id, rosterSectionIds)] : []),
    ))
    .orderBy(asc(students.lastName), asc(students.firstName));
  const attendanceComplete = roster.length > 0 && roster.every((student) => student.attendanceStatus !== null);
  const componentDefinitions = await db.select({
    id: examComponents.id,
    title: examComponents.title,
    maxMarks: examComponents.maxMarks,
  }).from(examComponents)
    .where(and(
      eq(examComponents.schoolId, context.schoolId),
      eq(examComponents.examSubjectId, selectedSubject.id),
    ))
    .orderBy(asc(examComponents.sortOrder));
  const componentRows = roster.length
    ? await db.select({
      markId: examComponentMarks.examMarkId,
      componentId: examComponents.id,
      title: examComponents.title,
      maxMarks: examComponents.maxMarks,
      marks: examComponentMarks.marks,
    }).from(examComponentMarks)
      .innerJoin(examComponents, and(
        eq(examComponents.id, examComponentMarks.examComponentId),
        eq(examComponents.schoolId, context.schoolId),
      ))
      .where(and(
        eq(examComponentMarks.schoolId, context.schoolId),
        inArray(examComponentMarks.examMarkId, roster.map((student) => student.markId)),
      ))
      .orderBy(asc(examComponents.sortOrder))
    : [];
  const componentsByMark = new Map<number, typeof componentRows>();
  for (const component of componentRows) {
    const current = componentsByMark.get(component.markId) ?? [];
    current.push(component);
    componentsByMark.set(component.markId, current);
  }
  const gradeBandRows = await db.select({
    minPercent: examGradeBands.minPercent,
    maxPercent: examGradeBands.maxPercent,
    grade: examGradeBands.grade,
    description: examGradeBands.description,
    performanceRemark: examGradeBands.performanceRemark,
  }).from(examGradeBands)
    .where(eq(examGradeBands.gradingScaleId, selectedSubject.scaleId))
    .orderBy(asc(examGradeBands.sortOrder));
  const gradeBands: GradeBand[] = gradeBandRows.map((band) => ({
    minPercent: Number(band.minPercent),
    maxPercent: Number(band.maxPercent),
    grade: band.grade,
    description: band.description,
    performanceRemark: band.performanceRemark,
  }));

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-slate-800">
        {selectedSubject.examName} · {selectedSubject.className} · {selectedSubject.subjectName}
      </p>
      {!attendanceComplete ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Record attendance for every student before entering marks.</p>
      ) : (
        <SaveMarksForm
          examSubjectId={selectedSubject.id}
          maxMarks={selectedSubject.maxMarks}
          students={roster.map((student) => ({
            ...student,
            name: `${student.firstName} ${student.lastName}`,
            components: (componentsByMark.get(student.markId) ?? []).map((component) => ({
              id: component.componentId,
              title: component.title,
              maxMarks: component.maxMarks,
              marks: component.marks,
            })),
          }))}
          gradeBands={gradeBands}
          componentMarkCount={componentRows.length}
          editable={selectedSubject.status === "draft" && selectedSubject.examStatus === "open"}
          teacherWorkflow={!context.grantedPermissions.includes("examinations.create") &&
            !context.grantedPermissions.includes("results.publish")}
          approvalDetails={{
            examName: selectedSubject.examName,
            className: selectedSubject.className,
            subjectName: selectedSubject.subjectName,
          }}
        />
      )}
      {!roster.length && <p className="text-sm text-slate-600">No enrolled students are assigned to this assessment.</p>}
      {!componentDefinitions.length && <p className="text-xs text-slate-500">This assessment uses a single mark per student.</p>}
    </div>
  );
}

export function DashboardActionUnavailable({ children }: { children: string }) {
  return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{children}</p>;
}
