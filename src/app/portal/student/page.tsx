import { and, asc, desc, eq, inArray, isNull, like, or } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
} from "lucide-react";
import { db } from "@/db";
import {
  academicTerms,
  academicYears,
  classRooms,
  classRoutineBlocks,
  classRoutines,
  classLevels,
  classSections,
  classSubjects,
  examClasses,
  examGradeBands,
  examGradingScales,
  examMarks,
  examSubjects,
  examinations,
  feeGroups,
  feePayments,
  feePaymentReversals,
  feeStructures,
  feeTypes,
  dormitories,
  dormitoryRooms,
  examReportSignatures,
  libraryBooks,
  libraryLoans,
  studentAttendance,
  studentDormitoryAssignments,
  studentEnrollments,
  studentFeeInvoiceItems,
  studentFeeInvoices,
  schoolBranches,
  schools,
  students,
  subjects,
  userStudentLinks,
} from "@/db/schema";
import { PrintButton } from "@/components/print-button";
import { SchoolPrintLetterhead } from "@/components/school-print-letterhead";
import { StudentProfilePrintout } from "@/components/student-profile-printout";
import { ReportSignatureStrip } from "@/app/admin/examinations/signatures/report-signature-strip";
import { GradeScaleGuide } from "@/app/admin/examinations/grade-scale-guide";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { requireFamilyPortalMember } from "@/lib/access-control";
import {
  calculateAnnualProgress,
  calculateWeightedAverage,
  formatGradeLabel,
  gradeForPercentage,
  type GradeBand,
} from "@/lib/examination-policy";
import {
  calculateFineMinorUnits,
  calculateOutstandingInvoiceBalance,
  feeDisplayName,
  feeInvoiceStatus,
  formatFeeReportDate,
  formatFeeReportDateLabel,
  parseMoneyToMinorUnits,
} from "@/lib/fees-policy";
import { allocateConsolidatedPayments } from "@/lib/consolidated-fee-invoicing";
import { getExamTeacherSignatures } from "@/lib/exam-report-signatures";
import {
  resolveExamReportRemark,
} from "@/lib/exam-report-remarks";
import { schoolLogoSource } from "@/lib/school-logo";
import { FamilyPortalShell } from "../family-portal-shell";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  section?: string | string[];
  results?: string;
  fees?: string;
  library?: string;
  timetable?: string;
}>;

export default async function StudentPortalPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [context, query] = await Promise.all([requireFamilyPortalMember("student"), searchParams]);
  const requestedSection = typeof query.section === "string" ? query.section : "overview";
  const activeSection = [
    "overview",
    "learning",
    "timetable",
    "results",
    "fees",
    "receipts",
    "profile",
    "library",
    "attendance",
  ].includes(requestedSection) ? requestedSection : "overview";
  const linkedStudentRecords = await db.select({ studentId: userStudentLinks.studentId })
    .from(userStudentLinks)
    .where(and(
      eq(userStudentLinks.schoolId, context.schoolId),
      eq(userStudentLinks.userId, context.user.id),
      eq(userStudentLinks.accessType, "student"),
    ));
  const linkedStudentIds = linkedStudentRecords.map(({ studentId }) => studentId);
  const libraryFilter = query.library?.trim().slice(0, 100) ?? "";
  const timetableFilter = typeof query.timetable === "string" ? query.timetable : "all";
  const linkedStudents = linkedStudentIds.length || context.user.email
    ? await db.select({
    id: students.id,
    publicId: students.publicId,
    firstName: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    dateOfBirth: students.dateOfBirth,
    admissionDate: students.admissionDate,
    gender: students.gender,
    email: students.email,
    phone: students.phone,
    religion: students.religion,
    bloodGroup: students.bloodGroup,
    currentAddress: students.currentAddress,
    permanentAddress: students.permanentAddress,
    fatherName: students.fatherName,
    fatherPhone: students.fatherPhone,
    motherName: students.motherName,
    motherPhone: students.motherPhone,
    guardianName: students.guardianName,
    guardianRelation: students.guardianRelation,
    guardianEmail: students.guardianEmail,
    guardianPhone: students.guardianPhone,
    guardianAddress: students.guardianAddress,
    fatherOccupation: students.fatherOccupation,
    motherOccupation: students.motherOccupation,
    guardianOccupation: students.guardianOccupation,
    additionalDetails: students.additionalDetails,
    status: students.status,
  }).from(students)
    .where(and(
      eq(students.schoolId, context.schoolId),
      inArray(students.status, ["admitted", "active"]),
      linkedStudentIds.length
        ? inArray(students.id, linkedStudentIds)
        : eq(students.email, context.user.email!),
    ))
    : [];
  const studentIds = linkedStudents.map((student) => student.id);

  const [enrollments, attendance, resultRows, invoices, loans, books, dormitoryRows] = studentIds.length
    ? await Promise.all([
      db.select({
        id: studentEnrollments.id,
        studentId: studentEnrollments.studentId,
        classSectionId: studentEnrollments.classSectionId,
        className: classLevels.name,
        sectionName: classSections.name,
        yearName: academicYears.name,
        academicYearId: studentEnrollments.academicYearId,
        rollNumber: studentEnrollments.rollNumber,
      }).from(studentEnrollments)
        .innerJoin(classSections, and(
          eq(classSections.id, studentEnrollments.classSectionId),
          eq(classSections.schoolId, context.schoolId),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSections.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
        ))
        .innerJoin(students, and(
          eq(students.id, studentEnrollments.studentId),
          eq(students.schoolId, context.schoolId),
        ))
        .innerJoin(academicYears, and(
          eq(academicYears.id, studentEnrollments.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
          eq(academicYears.status, "active"),
        ))
        .where(and(
          eq(studentEnrollments.schoolId, context.schoolId),
          inArray(studentEnrollments.studentId, studentIds),
          inArray(studentEnrollments.status, ["pending", "enrolled"]),
        ))
        .orderBy(desc(academicYears.startDate)),
      db.select({
        studentId: studentAttendance.studentId,
        attendanceDate: studentAttendance.attendanceDate,
        status: studentAttendance.status,
      }).from(studentAttendance)
        .where(and(
          eq(studentAttendance.schoolId, context.schoolId),
          inArray(studentAttendance.studentId, studentIds),
        ))
        .orderBy(desc(studentAttendance.attendanceDate))
        .limit(40),
      db.select({
        studentId: studentEnrollments.studentId,
        enrollmentId: studentEnrollments.id,
        examId: examinations.id,
        examName: examinations.name,
        yearName: academicYears.name,
        className: classLevels.name,
        sectionName: classSections.name,
        classTeacherId: classSections.classTeacherId,
        rollNumber: studentEnrollments.rollNumber,
        admissionNumber: students.admissionNumber,
        termName: academicTerms.name,
        examClassId: examClasses.id,
        gradingScaleId: examGradingScales.id,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        subjectTeacherId: classSubjects.teacherId,
        marks: examMarks.marks,
        teacherRemark: examMarks.teacherRemark,
        maxMarks: examSubjects.maxMarks,
        weight: examSubjects.weight,
        examDate: examSubjects.examDate,
      }).from(examMarks)
        .innerJoin(studentEnrollments, and(
          eq(studentEnrollments.id, examMarks.enrollmentId),
          eq(studentEnrollments.schoolId, context.schoolId),
        ))
        .innerJoin(classSections, and(
          eq(classSections.id, studentEnrollments.classSectionId),
          eq(classSections.schoolId, context.schoolId),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSections.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
        ))
        .innerJoin(students, and(
          eq(students.id, studentEnrollments.studentId),
          eq(students.schoolId, context.schoolId),
        ))
        .innerJoin(academicYears, and(
          eq(academicYears.id, studentEnrollments.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
        ))
        .innerJoin(examinations, and(
          eq(examinations.schoolId, context.schoolId),
          eq(examinations.academicYearId, studentEnrollments.academicYearId),
          eq(examinations.status, "published"),
          or(
            isNull(examinations.branchId),
            eq(examinations.branchId, students.branchId!),
          ),
        ))
        .innerJoin(examGradingScales, and(
          eq(examGradingScales.id, examinations.gradingScaleId),
          eq(examGradingScales.schoolId, context.schoolId),
        ))
        .innerJoin(examClasses, and(
          eq(examClasses.examinationId, examinations.id),
          eq(examClasses.classLevelId, classLevels.id),
          eq(examClasses.schoolId, context.schoolId),
        ))
        .innerJoin(examSubjects, and(
          eq(examSubjects.id, examMarks.examSubjectId),
          eq(examSubjects.examClassId, examClasses.id),
          eq(examSubjects.schoolId, context.schoolId),
          eq(examSubjects.status, "published"),
        ))
        .innerJoin(classSubjects, and(
          eq(classSubjects.id, examSubjects.classSubjectId),
          eq(classSubjects.schoolId, context.schoolId),
        ))
        .innerJoin(subjects, and(
          eq(subjects.id, classSubjects.subjectId),
          eq(subjects.schoolId, context.schoolId),
        ))
        .leftJoin(academicTerms, and(
          eq(academicTerms.id, examinations.academicTermId!),
          eq(academicTerms.schoolId, context.schoolId),
        ))
        .where(and(
          eq(examMarks.schoolId, context.schoolId),
          eq(studentEnrollments.schoolId, context.schoolId),
          inArray(studentEnrollments.studentId, studentIds),
          eq(studentEnrollments.status, "enrolled"),
        ))
        .orderBy(asc(subjects.name)),
      db.select({
        id: studentFeeInvoices.id,
        studentId: studentFeeInvoices.studentId,
        invoiceNumber: studentFeeInvoices.invoiceNumber,
        currency: studentFeeInvoices.currency,
        amount: studentFeeInvoices.amount,
        discountAmount: studentFeeInvoices.discountAmount,
        fineType: studentFeeInvoices.fineType,
        fineValue: studentFeeInvoices.fineValue,
        dueDate: studentFeeInvoices.dueDate,
        createdAt: studentFeeInvoices.createdAt,
        typeName: feeTypes.name,
        groupName: feeGroups.name,
        branchName: schoolBranches.name,
        className: classLevels.name,
        sectionName: classSections.name,
        yearName: academicYears.name,
        termName: academicTerms.name,
        admissionNumber: students.admissionNumber,
        rollNumber: studentEnrollments.rollNumber,
        studentFirstName: students.firstName,
        studentLastName: students.lastName,
        guardianName: students.guardianName,
        guardianAddress: students.guardianAddress,
        guardianPhone: students.guardianPhone,
        fatherName: students.fatherName,
        fatherPhone: students.fatherPhone,
      }).from(studentFeeInvoices)
        .innerJoin(students, and(
          eq(students.id, studentFeeInvoices.studentId),
          eq(students.schoolId, context.schoolId),
        ))
        .innerJoin(studentEnrollments, and(
          eq(studentEnrollments.id, studentFeeInvoices.enrollmentId),
          eq(studentEnrollments.schoolId, context.schoolId),
        ))
        .innerJoin(classSections, and(
          eq(classSections.id, studentEnrollments.classSectionId),
          eq(classSections.schoolId, context.schoolId),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSections.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
        ))
        .innerJoin(schoolBranches, and(
          eq(schoolBranches.id, classLevels.branchId),
          eq(schoolBranches.schoolId, context.schoolId),
        ))
        .innerJoin(feeStructures, and(
          eq(feeStructures.id, studentFeeInvoices.feeStructureId),
          eq(feeStructures.schoolId, context.schoolId),
        ))
        .innerJoin(academicYears, and(
          eq(academicYears.id, feeStructures.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
        ))
        .leftJoin(academicTerms, and(
          eq(academicTerms.id, feeStructures.academicTermId!),
          eq(academicTerms.schoolId, context.schoolId),
        ))
        .innerJoin(feeGroups, and(
          eq(feeGroups.id, feeStructures.feeGroupId),
          eq(feeGroups.schoolId, context.schoolId),
        ))
        .innerJoin(feeTypes, and(
          eq(feeTypes.id, feeStructures.feeTypeId),
          eq(feeTypes.schoolId, context.schoolId),
        ))
        .where(and(
          eq(studentFeeInvoices.schoolId, context.schoolId),
          inArray(studentFeeInvoices.studentId, studentIds),
        ))
        .orderBy(desc(studentFeeInvoices.dueDate)),
      db.select({
        studentId: libraryLoans.studentId,
        title: libraryBooks.title,
        author: libraryBooks.author,
        issuedAt: libraryLoans.issuedAt,
        dueDate: libraryLoans.dueDate,
        returnedAt: libraryLoans.returnedAt,
        status: libraryLoans.status,
      }).from(libraryLoans)
        .innerJoin(libraryBooks, and(
          eq(libraryBooks.id, libraryLoans.bookId),
          eq(libraryBooks.schoolId, context.schoolId),
        ))
        .where(and(
          eq(libraryLoans.schoolId, context.schoolId),
          inArray(libraryLoans.studentId, studentIds),
        ))
        .orderBy(desc(libraryLoans.issuedAt)),
      db.select({
        title: libraryBooks.title,
        author: libraryBooks.author,
        category: libraryBooks.category,
        availableCopies: libraryBooks.availableCopies,
      }).from(libraryBooks)
        .where(and(
          eq(libraryBooks.schoolId, context.schoolId),
          eq(libraryBooks.status, "active"),
          libraryFilter
            ? or(
              like(libraryBooks.title, `%${libraryFilter}%`),
              like(libraryBooks.author, `%${libraryFilter}%`),
              like(libraryBooks.category, `%${libraryFilter}%`),
            )
            : undefined,
        ))
        .orderBy(libraryBooks.title)
        .limit(libraryFilter ? 250 : 50),
      db.select({
        studentId: studentDormitoryAssignments.studentId,
        dormitoryName: dormitories.name,
        roomNumber: dormitoryRooms.roomNumber,
        assignedAt: studentDormitoryAssignments.assignedAt,
      }).from(studentDormitoryAssignments)
        .innerJoin(dormitoryRooms, and(eq(studentDormitoryAssignments.roomId, dormitoryRooms.id), eq(dormitoryRooms.schoolId, context.schoolId)))
        .innerJoin(dormitories, and(eq(dormitoryRooms.dormitoryId, dormitories.id), eq(dormitories.schoolId, context.schoolId)))
        .where(and(
          eq(studentDormitoryAssignments.schoolId, context.schoolId),
          eq(studentDormitoryAssignments.status, "active"),
          inArray(studentDormitoryAssignments.studentId, studentIds),
        ))
        .orderBy(desc(studentDormitoryAssignments.assignedAt), desc(studentDormitoryAssignments.id)),
    ])
    : [[], [], [], [], [], [], []];

  const dormitoryByStudent = new Map<number, (typeof dormitoryRows)[number]>();
  for (const assignment of dormitoryRows) {
    if (!dormitoryByStudent.has(assignment.studentId)) dormitoryByStudent.set(assignment.studentId, assignment);
  }

  const newestEnrollmentByStudent = new Map<number, (typeof enrollments)[number]>();
  for (const enrollment of enrollments) {
    if (!newestEnrollmentByStudent.has(enrollment.studentId)) {
      newestEnrollmentByStudent.set(enrollment.studentId, enrollment);
    }
  }
  const currentEnrollments = [...newestEnrollmentByStudent.values()];
  const currentSectionIds = [...new Set(currentEnrollments.map((enrollment) => enrollment.classSectionId))];
  const timetableLessons = currentSectionIds.length
    ? await db.select({
      classSectionId: classRoutines.classSectionId,
      dayOfWeek: classRoutines.dayOfWeek,
      startsAt: classRoutines.startsAt,
      endsAt: classRoutines.endsAt,
      subjectName: subjects.name,
      roomNumber: classRooms.roomNumber,
    }).from(classRoutines)
      .innerJoin(classSubjects, and(
        eq(classSubjects.id, classRoutines.classSubjectId),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .innerJoin(subjects, and(
        eq(subjects.id, classSubjects.subjectId),
        eq(subjects.schoolId, context.schoolId),
      ))
      .leftJoin(classRooms, and(
        eq(classRooms.id, classRoutines.classRoomId!),
        eq(classRooms.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classRoutines.schoolId, context.schoolId),
        inArray(classRoutines.classSectionId, currentSectionIds),
      ))
      .orderBy(classRoutines.dayOfWeek, classRoutines.startsAt)
    : [];
  const timetableBlocks = currentSectionIds.length
    ? await db.select({
      classSectionId: classRoutineBlocks.classSectionId,
      dayOfWeek: classRoutineBlocks.dayOfWeek,
      startsAt: classRoutineBlocks.startsAt,
      endsAt: classRoutineBlocks.endsAt,
      blockType: classRoutineBlocks.blockType,
      label: classRoutineBlocks.label,
    }).from(classRoutineBlocks)
      .where(and(
        eq(classRoutineBlocks.schoolId, context.schoolId),
        inArray(classRoutineBlocks.classSectionId, currentSectionIds),
      ))
      .orderBy(classRoutineBlocks.dayOfWeek, classRoutineBlocks.startsAt)
    : [];
  const timetable = [
    ...timetableLessons.map((lesson) => ({ ...lesson, entryType: "lesson" as const })),
    ...timetableBlocks.map((block) => ({ ...block, entryType: "block" as const })),
  ].sort((first, second) =>
    first.dayOfWeek - second.dayOfWeek || first.startsAt.localeCompare(second.startsAt),
  );
  const weekdays = new Map([
    [1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"],
    [5, "Friday"], [6, "Saturday"], [7, "Sunday"],
  ]);

  const reportGroups = new Map<string, {
    studentId: number;
    enrollmentId: number;
    examId: number;
    examName: string;
    yearName: string;
    className: string;
    sectionName: string;
    rollNumber: string | null;
    admissionNumber: string | null;
    termName: string | null;
    examClassId: number;
    classTeacherId: number | null;
    gradingScaleId: number;
    rows: typeof resultRows;
  }>();
  for (const row of resultRows) {
    const key = `${row.studentId}:${row.examId}:${row.enrollmentId}`;
    const group = reportGroups.get(key);
    if (group) group.rows.push(row);
    else reportGroups.set(key, {
      studentId: row.studentId,
      enrollmentId: row.enrollmentId,
      examId: row.examId,
      examName: row.examName,
      yearName: row.yearName,
      className: row.className,
      sectionName: row.sectionName,
      rollNumber: row.rollNumber,
      admissionNumber: row.admissionNumber,
      termName: row.termName,
      examClassId: row.examClassId,
      classTeacherId: row.classTeacherId,
      gradingScaleId: row.gradingScaleId,
      rows: [row],
    });
  }
  const completeReports = [...reportGroups.values()].flatMap((report) => {
    if (report.rows.some((row) => row.marks === null)) return [];
    const score = calculateWeightedAverage(report.rows.map((row) => ({
      marks: Number(row.marks),
      maxMarks: Number(row.maxMarks),
      weight: Number(row.weight),
    })));
    return score ? [{ ...report, score }] : [];
  });
  const scaleIds = [...new Set(completeReports.map((report) => report.gradingScaleId))];
  const gradeBands = scaleIds.length
    ? await db.select({
      gradingScaleId: examGradeBands.gradingScaleId,
      minPercent: examGradeBands.minPercent,
      maxPercent: examGradeBands.maxPercent,
      grade: examGradeBands.grade,
      description: examGradeBands.description,
      performanceRemark: examGradeBands.performanceRemark,
    }).from(examGradeBands)
      .where(inArray(examGradeBands.gradingScaleId, scaleIds))
      .orderBy(examGradeBands.sortOrder)
    : [];
  const gradesByScale = new Map<number, GradeBand[]>();
  for (const band of gradeBands) {
    const bands = gradesByScale.get(band.gradingScaleId) ?? [];
    bands.push({
      minPercent: Number(band.minPercent),
      maxPercent: Number(band.maxPercent),
      grade: band.grade,
      description: band.description,
      performanceRemark: band.performanceRemark,
    });
    gradesByScale.set(band.gradingScaleId, bands);
  }
  const reports = completeReports.map((report) => {
    const bands = gradesByScale.get(report.gradingScaleId) ?? [];
    const grade = gradeForPercentage(report.score.percentage, bands);
    return {
      ...report,
      grade,
      gradingBands: bands,
      progressComment: resolveExamReportRemark(null, grade),
      rows: report.rows.map((row) => {
        const percentage = Number(row.marks) / Number(row.maxMarks) * 100;
        return {
          ...row,
          percentage,
          grade: gradeForPercentage(percentage, bands),
        };
      }),
    };
  });
  const [signatureRows, classTeacherSignatures] = await Promise.all([
    db.select({
      role: examReportSignatures.role,
      updatedAt: examReportSignatures.updatedAt,
    }).from(examReportSignatures).where(and(
      eq(examReportSignatures.schoolId, context.schoolId),
      inArray(examReportSignatures.role, ["headteacher", "director_of_studies"]),
    )),
    getExamTeacherSignatures(context.schoolId, [...new Set(reports.flatMap((report) =>
      report.classTeacherId === null ? [] : [report.classTeacherId],
    ))].map((teacherId) => ({ teacherId, role: "Class teacher" as const }))),
  ]);
  const annualProgressByStudentYear = new Map<string, {
    studentId: number;
    yearName: string;
    exams: typeof reports;
  }>();
  for (const report of reports) {
    const key = `${report.studentId}:${report.yearName}`;
    const progress = annualProgressByStudentYear.get(key) ?? {
      studentId: report.studentId,
      yearName: report.yearName,
      exams: [],
    };
    progress.exams.push(report);
    annualProgressByStudentYear.set(key, progress);
  }
  const annualProgressReports = [...annualProgressByStudentYear.values()].map((progress) => {
    const exams = [...progress.exams].sort((first, second) =>
      (first.rows[0]?.examDate ?? "").localeCompare(second.rows[0]?.examDate ?? "") ||
      first.examName.localeCompare(second.examName),
    );
    const subjectsByName = new Map<string, {
      name: string;
      code: string | null;
      examPercentages: Map<number, number | null>;
    }>();
    for (const report of exams) {
      const examSubjects = new Map<string, {
        name: string;
        code: string | null;
        scores: Array<{ marks: number; maxMarks: number; weight: number }>;
      }>();
      for (const row of report.rows) {
        const examSubject = examSubjects.get(row.subjectName) ?? {
          name: row.subjectName,
          code: row.subjectCode,
          scores: [],
        };
        examSubject.scores.push({
          marks: Number(row.marks),
          maxMarks: Number(row.maxMarks),
          weight: Number(row.weight),
        });
        examSubjects.set(row.subjectName, examSubject);
      }
      for (const [subjectName, examSubject] of examSubjects) {
        const subject = subjectsByName.get(subjectName) ?? {
          name: examSubject.name,
          code: examSubject.code,
          examPercentages: new Map<number, number | null>(),
        };
        subject.examPercentages.set(
          report.examId,
          calculateWeightedAverage(examSubject.scores)?.percentage ?? null,
        );
        subjectsByName.set(subjectName, subject);
      }
    }
    const subjectRows = [...subjectsByName.values()]
      .sort((first, second) => first.name.localeCompare(second.name))
      .map((subject) => ({
        ...subject,
        annualPercentage: calculateAnnualProgress(
          exams.map((exam) => subject.examPercentages.get(exam.examId) ?? null),
        ).average,
      }));
    const annual = calculateAnnualProgress(exams.map((exam) => exam.score.percentage));
    return {
      ...progress,
      exams,
      subjects: subjectRows,
      annualAverage: annual.average,
      change: annual.change,
    };
  });
  const schoolDetails = await db.select({
    name: schools.name,
    motto: schools.motto,
    address: schools.address,
    phone: schools.phone,
    email: schools.email,
  }).from(schools)
    .where(eq(schools.id, context.schoolId))
    .limit(1);
  const schoolLogo = schoolLogoSource(context.schoolLogoUrl);

  const paymentRows = invoices.length
    ? await db.select({
      id: feePayments.id,
      invoiceId: feePayments.invoiceId,
      invoiceItemId: feePayments.invoiceItemId,
      studentId: studentFeeInvoices.studentId,
      invoiceNumber: studentFeeInvoices.invoiceNumber,
      receiptNumber: feePayments.receiptNumber,
      amount: feePayments.amount,
      fineAmount: feePayments.fineAmount,
      reversedAmount: feePayments.reversedAmount,
      paymentMethod: feePayments.paymentMethod,
      reference: feePayments.reference,
      paidAt: feePayments.paidAt,
      notes: feePayments.notes,
    }).from(feePayments)
      .innerJoin(studentFeeInvoices, and(
        eq(studentFeeInvoices.id, feePayments.invoiceId),
        eq(studentFeeInvoices.schoolId, context.schoolId),
        inArray(studentFeeInvoices.studentId, studentIds),
      ))
      .where(and(
        eq(feePayments.schoolId, context.schoolId),
        inArray(feePayments.invoiceId, invoices.map((invoice) => invoice.id)),
      ))
      .orderBy(desc(feePayments.paidAt))
    : [];
  const reversalRows = paymentRows.length
    ? await db.select({
      paymentId: feePaymentReversals.paymentId,
      amount: feePaymentReversals.amount,
      reversalType: feePaymentReversals.reversalType,
      reason: feePaymentReversals.reason,
      reference: feePaymentReversals.reference,
      createdAt: feePaymentReversals.createdAt,
    }).from(feePaymentReversals)
      .where(and(
        eq(feePaymentReversals.schoolId, context.schoolId),
        inArray(feePaymentReversals.paymentId, paymentRows.map((payment) => payment.id)),
      ))
      .orderBy(asc(feePaymentReversals.createdAt))
    : [];
  const reversalsByPayment = new Map<number, typeof reversalRows>();
  for (const reversal of reversalRows) {
    const current = reversalsByPayment.get(reversal.paymentId) ?? [];
    current.push(reversal);
    reversalsByPayment.set(reversal.paymentId, current);
  }
  const paidByInvoice = new Map<number, number>();
  const paymentRowsByInvoice = new Map<number, typeof paymentRows>();
  for (const payment of paymentRows) {
    const amount = parseMoneyToMinorUnits(payment.amount);
    const reversed = parseMoneyToMinorUnits(payment.reversedAmount);
    if (amount === null || reversed === null || reversed > amount) {
      throw new Error("Stored fee payment or reversal amount is invalid.");
    }
    const netPaid = (paidByInvoice.get(payment.invoiceId) ?? 0) + amount - reversed;
    if (!Number.isSafeInteger(netPaid)) throw new Error("Stored fee payment total exceeds the supported range.");
    paidByInvoice.set(payment.invoiceId, netPaid);
    const invoicePayments = paymentRowsByInvoice.get(payment.invoiceId) ?? [];
    invoicePayments.push(payment);
    paymentRowsByInvoice.set(payment.invoiceId, invoicePayments);
  }
  const today = formatFeeReportDate(new Date(), context.schoolTimezone);
  const invoiceItemRows = invoices.length ? await db.select({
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
  )).orderBy(asc(studentFeeInvoiceItems.dueDate), asc(studentFeeInvoiceItems.id)) : [];
  const invoiceItemsById = new Map<number, typeof invoiceItemRows>();
  for (const item of invoiceItemRows) {
    const items = invoiceItemsById.get(item.invoiceId) ?? [];
    items.push(item);
    invoiceItemsById.set(item.invoiceId, items);
  }
  const invoiceRows = invoices.map((invoice) => {
    const balanceMinor = calculateOutstandingInvoiceBalance({
      amount: invoice.amount,
      discountAmount: invoice.discountAmount,
      fineType: invoice.fineType,
      fineValue: invoice.fineValue,
      dueDate: invoice.dueDate,
      paidMinor: paidByInvoice.get(invoice.id) ?? 0,
      today,
    });
    if (balanceMinor === null) throw new Error("Stored fee invoice balance is invalid.");
    const amountMinor = parseMoneyToMinorUnits(invoice.amount);
    const discountMinor = parseMoneyToMinorUnits(invoice.discountAmount);
    if (amountMinor === null || discountMinor === null) throw new Error("Stored fee invoice amount is invalid.");
    const fineMinor = today > invoice.dueDate
      ? calculateFineMinorUnits(amountMinor - discountMinor, invoice.fineType, invoice.fineValue)
      : 0;
    if (fineMinor === null) throw new Error("Stored fee invoice fine is invalid.");
    const feeItems = invoiceItemsById.get(invoice.id)?.length
      ? invoiceItemsById.get(invoice.id)!
      : [{
        invoiceId: invoice.id,
        id: 0,
        description: `${feeDisplayName(invoice.groupName)} · ${feeDisplayName(invoice.typeName)}`,
        amount: invoice.amount,
        discountAmount: invoice.discountAmount,
        fineType: invoice.fineType,
        fineValue: invoice.fineValue,
        dueDate: invoice.dueDate,
      }];
    const itemDetails = feeItems.map((item) => {
      const itemAmount = parseMoneyToMinorUnits(item.amount) ?? 0;
      const itemDiscount = parseMoneyToMinorUnits(item.discountAmount) ?? 0;
      const itemFine = today > item.dueDate
        ? calculateFineMinorUnits(itemAmount - itemDiscount, item.fineType, item.fineValue) ?? 0
        : 0;
      return {
        id: item.id,
        description: item.description,
        amount: itemAmount,
        discount: itemDiscount,
        fine: itemFine,
      };
    });
    const itemAllocations = allocateConsolidatedPayments(itemDetails.map((item) => ({
      id: item.id,
      amountMinor: item.amount,
      discountMinor: item.discount,
      fineMinor: item.fine,
    })), (paymentRowsByInvoice.get(invoice.id) ?? []).slice().reverse().map((payment) => {
      const amountMinor = parseMoneyToMinorUnits(payment.amount);
      const reversedMinor = parseMoneyToMinorUnits(payment.reversedAmount);
      if (amountMinor === null || reversedMinor === null) {
        throw new Error("Stored fee payment or reversal amount is invalid.");
      }
      return { amountMinor, reversedMinor, invoiceItemId: payment.invoiceItemId };
    }));
    return {
      ...invoice,
      feeItems: itemDetails.map((item, index) => ({
        ...item,
        paidMinor: itemAllocations[index].paidMinor,
        balanceMinor: itemAllocations[index].balanceMinor,
      })),
      feeItemSummary: itemDetails.length > 1
        ? `${itemDetails.length} fee items`
        : itemDetails[0]?.description ?? feeDisplayName(invoice.typeName),
      balanceMinor,
      paidMinor: paidByInvoice.get(invoice.id) ?? 0,
      amountMinor,
      discountMinor,
      fineMinor,
    };
  });
  const balancesByCurrency = new Map<string, number>();
  for (const invoice of invoiceRows) {
    const balance = (balancesByCurrency.get(invoice.currency) ?? 0) + invoice.balanceMinor;
    if (!Number.isSafeInteger(balance)) throw new Error("Outstanding fee balance exceeds the supported range.");
    balancesByCurrency.set(invoice.currency, balance);
  }
  const resultSearch = query.results?.trim().slice(0, 100).toLocaleLowerCase() ?? "";
  const feeFilter = query.fees === "outstanding" ? "outstanding" : "all";
  const librarySearch = libraryFilter.toLocaleLowerCase();
  const visibleReports = reports.filter((report) =>
    !resultSearch || `${report.examName} ${report.yearName} ${report.termName ?? ""} ${
      linkedStudents.find((student) => student.id === report.studentId)?.firstName ?? ""
    } ${linkedStudents.find((student) => student.id === report.studentId)?.lastName ?? ""}`.toLocaleLowerCase().includes(resultSearch),
  );
  const visibleAnnualProgressReports = annualProgressReports.filter((progress) =>
    !resultSearch || `${progress.yearName} ${
      linkedStudents.find((student) => student.id === progress.studentId)?.firstName ?? ""
    } ${linkedStudents.find((student) => student.id === progress.studentId)?.lastName ?? ""
    } ${progress.exams.map((exam) => `${exam.examName} ${exam.termName ?? ""}`).join(" ")
    } ${progress.subjects.map((subject) => `${subject.name} ${subject.code ?? ""}`).join(" ")}`.toLocaleLowerCase().includes(resultSearch),
  );
  const visibleInvoices = invoiceRows.filter((invoice) => feeFilter !== "outstanding" || invoice.balanceMinor > 0);
  const visibleLoans = loans.filter((loan) =>
    !librarySearch || `${loan.title} ${loan.author} ${loan.status}`.toLocaleLowerCase().includes(librarySearch),
  );
  const visibleBooks = books.filter((book) =>
    !librarySearch || `${book.title} ${book.author} ${book.category ?? ""}`.toLocaleLowerCase().includes(librarySearch),
  );
  const visibleTimetable = timetable.filter((lesson) =>
    timetableFilter === "all" || lesson.dayOfWeek === Number(timetableFilter),
  );
  const formatMoney = (minor: number, currency: string) => new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
  const outstandingByCurrency = [...balancesByCurrency]
    .map(([currency, balance]) => formatMoney(balance, currency))
    .join(" · ") || formatMoney(0, context.schoolCurrency);
  const paymentMethodLabel = (method: string) => method.replaceAll("_", " ");

  return (
    <FamilyPortalShell
      schoolName={context.schoolName}
      schoolMotto={context.schoolMotto}
      schoolLogoUrl={context.schoolLogoUrl}
      schoolAddress={context.schoolAddress}
      schoolPhone={context.schoolPhone}
      schoolEmail={context.schoolEmail}
      userName={context.user.name}
      portalType="student"
      schoolChoices={context.schoolChoices}
      currentSchoolPublicId={context.schoolPublicId}
    >
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-5 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
        <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:rounded-3xl sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">Student portal</p>
          <h1 className="mt-2 text-2xl font-bold capitalize text-slate-950 sm:text-3xl">
            {activeSection === "overview" ? `Welcome, ${context.user.name}` : activeSection === "fees" ? "Invoices and fees" : activeSection === "receipts" ? "Payment receipts" : activeSection === "timetable" ? "Class timetable" : activeSection === "results" ? "Exam results" : activeSection === "profile" ? "My profile" : activeSection === "library" ? "Library" : activeSection === "attendance" ? "Attendance" : "My learning"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            {activeSection === "overview"
              ? "A clear overview of your learning, results, attendance, and school services."
              : activeSection === "profile"
                ? "Your student profile is read-only. Contact the school office to request a correction."
                : "View your official school records and information."}
          </p>
        </header>

        {linkedStudents.length === 0 ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
            <h2 className="font-semibold">Student account not linked</h2>
            <p className="mt-1 leading-6">
              This account is not matched to an active student record. Ask the school administrator to link your student profile.
            </p>
          </section>
        ) : (
          <>
            <section aria-label="Student summary" className={`grid grid-cols-2 gap-3 xl:grid-cols-4 ${activeSection !== "overview" ? "hidden" : ""}`}>
              <SummaryCard icon={GraduationCap} label="Student profiles" value={linkedStudents.length} />
              <SummaryCard icon={CalendarDays} label="Weekly lessons" value={timetable.length} />
              <SummaryCard icon={ClipboardCheck} label="Published reports" value={reports.length} />
              <SummaryCard icon={CalendarDays} label="Attendance records" value={attendance.length} />
            </section>
            <section className={`grid gap-4 lg:grid-cols-[1.2fr_0.8fr] ${activeSection !== "overview" ? "hidden" : ""}`}>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-bold text-slate-950">Current class placement</h2>
                <div className="mt-3 divide-y divide-slate-100">
                  {linkedStudents.map((student) => {
                    const enrollment = newestEnrollmentByStudent.get(student.id);
                    return (
                      <p key={student.id} className="py-3 text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">{student.firstName} {student.lastName}</span>
                        <span className="mt-1 block text-slate-500">
                          {enrollment ? `${enrollment.className} · ${enrollment.sectionName} · ${enrollment.yearName}` : "No active-year class placement"}
                        </span>
                      </p>
                    );
                  })}
                </div>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-bold text-slate-950">Outstanding fees</h2>
                <p className="mt-2 text-2xl font-bold text-slate-900">{outstandingByCurrency}</p>
                <Link href="/portal/student?section=fees" className="mt-3 inline-flex text-sm font-semibold text-violet-700 hover:text-violet-900">
                  View fee statement and invoices
                </Link>
              </article>
              <nav aria-label="Student portal shortcuts" className="grid gap-2 sm:grid-cols-2 lg:col-span-2">
                {[
                  ["results", "View exam results"],
                  ["timetable", "Open class timetable"],
                  ["receipts", "View payment receipts"],
                  ["profile", "View student profile"],
                ].map(([section, label]) => (
                  <Link key={section} href={`/portal/student?section=${section}`} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-800">
                    {label} <span aria-hidden="true">→</span>
                  </Link>
                ))}
                <Link href="/portal/student/cards" className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-800 transition hover:border-violet-300 hover:bg-violet-100">
                  Print student ID and exam cards <span aria-hidden="true">→</span>
                </Link>
              </nav>
            </section>

            <section id="learning" className={`space-y-4 ${activeSection !== "learning" ? "hidden" : ""}`}>
              <SectionHeading title="My learning" description="Your current active-year class placement." />
              <div className="grid gap-4 lg:grid-cols-2">
                {linkedStudents.map((student) => {
                  const enrollment = newestEnrollmentByStudent.get(student.id);
                  return (
                    <article key={student.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                        {student.admissionNumber ? `Admission no. ${student.admissionNumber}` : "Student profile"}
                      </p>
                      <h2 className="mt-2 text-xl font-bold text-slate-950">{student.firstName} {student.lastName}</h2>
                      <p className="mt-2 text-sm text-slate-600">
                        {enrollment
                          ? `${enrollment.className} · ${enrollment.sectionName} · ${enrollment.yearName}`
                          : "No active-year class placement is available yet."}
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>

            <section id="timetable" className={`space-y-4 ${activeSection !== "timetable" ? "hidden" : ""}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <SectionHeading title="Class timetable" description="Weekly lesson times for your current class section." />
                {timetable.length > 0 && <PrintButton targetId="student-timetable-print" label="Print timetable" pageOrientation="landscape" orientationSelector />}
              </div>
              <FilterForm
                name="timetable"
                value={timetableFilter}
                placeholder=""
                selectOptions={[
                  { value: "all", label: "All weekdays" },
                  ...[1, 2, 3, 4, 5, 6, 7].map((day) => ({ value: String(day), label: weekdays.get(day) ?? `Day ${day}` })),
                ]}
              />
              {visibleTimetable.length ? (
                <div id="student-timetable-print" className="timetable-print-panel print-report-content overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="grid gap-3 p-3 sm:hidden print:hidden">
                    {visibleTimetable.map((entry, index) => {
                      const enrollment = currentEnrollments.find((current) => current.classSectionId === entry.classSectionId);
                      const student = linkedStudents.find((entry) => entry.id === enrollment?.studentId);
                      const title = entry.entryType === "lesson"
                        ? entry.subjectName
                        : entry.label;
                      return (
                        <article key={`${entry.entryType}-${entry.classSectionId}-${entry.dayOfWeek}-${entry.startsAt}-${index}`} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-bold text-slate-950">{title}</h3>
                            <span className="shrink-0 text-xs font-semibold text-violet-700">{weekdays.get(entry.dayOfWeek) ?? `Day ${entry.dayOfWeek}`}</span>
                          </div>
                          <p className="mt-2 text-sm text-slate-700">{entry.startsAt}–{entry.endsAt}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {entry.entryType === "lesson"
                              ? `Room ${entry.roomNumber ?? "not assigned"}`
                              : entry.blockType === "break" ? "Break" : "Free period"}
                          </p>
                          {linkedStudents.length > 1 && student && <p className="mt-1 text-xs text-slate-500">{student.firstName} {student.lastName}</p>}
                        </article>
                      );
                    })}
                  </div>
                  <div className="hidden overflow-x-auto sm:block print:block">
                    <table data-print-no-numbers className="print-report-table w-full min-w-[35rem] border-collapse text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Day</th>
                          <th className="px-4 py-3 font-semibold">Time</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Activity</th>
                          <th className="px-4 py-3 font-semibold">Room</th>
                          {linkedStudents.length > 1 && <th className="px-4 py-3 font-semibold">Student</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleTimetable.map((entry, index) => {
                          const enrollment = currentEnrollments.find((current) => current.classSectionId === entry.classSectionId);
                          const student = linkedStudents.find((entry) => entry.id === enrollment?.studentId);
                          return (
                            <tr key={`${entry.entryType}-${entry.classSectionId}-${entry.dayOfWeek}-${entry.startsAt}-${index}`}>
                              <td className="px-4 py-3 font-medium text-slate-900">{weekdays.get(entry.dayOfWeek) ?? `Day ${entry.dayOfWeek}`}</td>
                              <td className="px-4 py-3 text-slate-700">{entry.startsAt}–{entry.endsAt}</td>
                              <td className="px-4 py-3 text-slate-700">
                                {entry.entryType === "lesson" ? "Lesson" : entry.blockType === "break" ? "Break" : "Free period"}
                              </td>
                              <td className="px-4 py-3 text-slate-700">{entry.entryType === "lesson" ? entry.subjectName : entry.label}</td>
                              <td className="px-4 py-3 text-slate-700">{entry.entryType === "lesson" ? entry.roomNumber ?? "Not assigned" : "—"}</td>
                              {linkedStudents.length > 1 && (
                                <td className="px-4 py-3 text-slate-700">{student ? `${student.firstName} ${student.lastName}` : "—"}</td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : <EmptyState>No timetable has been scheduled for your current class yet.</EmptyState>}
            </section>

            <section id="results" className={`space-y-4 ${activeSection !== "results" ? "hidden" : ""}`}>
              <SectionHeading title="Published results" description="Available after all subjects are published." />
              <section className="space-y-4">
                <SectionHeading
                  title="Annual progress report cards"
                />
                {visibleAnnualProgressReports.length ? (
                  <div className="space-y-5">
                    {visibleAnnualProgressReports.map((progress) => {
                      const student = linkedStudents.find((entry) => entry.id === progress.studentId);
                      const printId = `student-annual-progress-${progress.studentId}-${progress.yearName.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
                      const latestExam = progress.exams[progress.exams.length - 1];
                      return (
                        <article
                          key={`${progress.studentId}-${progress.yearName}`}
                          id={printId}
                          className="exam-report-document a4-report-card a4-report-card-last print-report-content space-y-4 text-slate-900"
                        >
                          <header className="print:hidden flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="text-lg font-bold text-slate-950">Annual Progress Card · {progress.yearName}</h3>
                              <p className="text-sm text-slate-600">{progress.exams.length} published {progress.exams.length === 1 ? "exam" : "exams"}</p>
                            </div>
                            <PrintButton targetId={printId} label="Print annual report card" pageSize="A4" pageOrientation="landscape" />
                          </header>
                          <header className="print-report-heading flex items-center gap-4">
                            {schoolLogo && (
                              <Image src={schoolLogo} unoptimized width={64} height={64} alt={`${context.schoolName} logo`} className="exam-report-school-logo h-16 w-16 object-contain" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="exam-report-school-name text-sm font-semibold uppercase tracking-wide">{schoolDetails[0]?.name ?? context.schoolName}</p>
                              <p className="exam-report-school-contact mt-0.5 text-xs text-slate-600">
                                {[schoolDetails[0]?.address, schoolDetails[0]?.phone, schoolDetails[0]?.email].filter(Boolean).join(" · ")}
                              </p>
                              <h2 className="mt-1 text-2xl font-bold">Annual Student Progress Card</h2>
                              <p className="mt-1 text-sm text-slate-600">{progress.yearName}</p>
                            </div>
                          </header>
                          <section aria-label="Student information">
                            <table className="print-report-table w-full border-collapse text-left text-sm">
                              <tbody>
                                <tr>
                                  <th scope="row">Student</th>
                                  <td>{student ? `${student.firstName} ${student.lastName}` : "—"}</td>
                                  <th scope="row">Admission number</th>
                                  <td>{student?.admissionNumber ?? "—"}</td>
                                </tr>
                                <tr>
                                  <th scope="row">Class / section</th>
                                  <td>{latestExam?.className} · {latestExam?.sectionName}</td>
                                  <th scope="row">Annual average</th>
                                  <td>{progress.annualAverage === null ? "—" : `${progress.annualAverage.toFixed(2)}%`}</td>
                                </tr>
                              </tbody>
                            </table>
                          </section>
                          <section>
                            <div className="overflow-x-auto" tabIndex={0} aria-label="Annual results table. Scroll horizontally to view every exam.">
                            <table className="print-report-table w-full min-w-[640px] border-collapse text-left text-sm">
                              <thead>
                                <tr>
                                  <th>Subject</th>
                                  {progress.exams.map((exam) => (
                                    <th key={exam.examId}>{exam.examName}<span className="block font-normal normal-case">{exam.termName ?? progress.yearName}</span></th>
                                  ))}
                                  <th>Annual average</th>
                                </tr>
                              </thead>
                              <tbody>
                                {progress.subjects.map((subject) => (
                                  <tr key={subject.name} className="border-t border-slate-200">
                                    <td className="font-medium">{subject.name} {subject.code && <span className="text-xs text-slate-500">{subject.code}</span>}</td>
                                    {progress.exams.map((exam) => {
                                      const percentage = subject.examPercentages.get(exam.examId);
                                      return <td key={exam.examId}>{percentage === undefined || percentage === null ? "—" : `${percentage.toFixed(2)}%`}</td>;
                                    })}
                                    <td className="font-semibold">{subject.annualPercentage === null ? "—" : `${subject.annualPercentage.toFixed(2)}%`}</td>
                                  </tr>
                                ))}
                                <tr className="font-semibold">
                                  <td>Overall average</td>
                                  {progress.exams.map((exam) => <td key={exam.examId}>{exam.score.percentage.toFixed(2)}%</td>)}
                                  <td>{progress.annualAverage === null ? "—" : `${progress.annualAverage.toFixed(2)}%`}</td>
                                </tr>
                              </tbody>
                            </table>
                            </div>
                          </section>
                          <section aria-label="Annual summary">
                            <table className="print-report-table w-full border-collapse text-left text-sm">
                              <tbody>
                                <tr>
                                  <th scope="row">Progress change</th>
                                  <td>{progress.change === null ? "—" : `${progress.change > 0 ? "+" : ""}${progress.change.toFixed(2)} percentage points`}</td>
                                  <th scope="row">Exams included</th>
                                  <td>{progress.exams.map((exam) => `${exam.examName}${exam.termName ? ` · ${exam.termName}` : ""}`).join(" · ")}</td>
                                </tr>
                              </tbody>
                            </table>
                          </section>
                          <footer className="flex flex-wrap justify-between gap-2 border-t pt-3 text-xs text-slate-500">
                            <span>{context.schoolName}</span><span>{progress.yearName} · Annual progress report</span>
                          </footer>
                        </article>
                      );
                    })}
                  </div>
                ) : <EmptyState>No annual progress cards are available for the published results matching this search.</EmptyState>}
              </section>
              <FilterForm name="results" value={query.results ?? ""} placeholder="Search reports by exam or student" />
              {visibleReports.length ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {visibleReports.map((report) => {
                    const student = linkedStudents.find((entry) => entry.id === report.studentId);
                    return (
                      <article
                        key={`${report.examId}-${report.enrollmentId}`}
                        id={`student-report-${report.examId}-${report.enrollmentId}`}
                        className="exam-report-document a4-report-card a4-report-card-last print-report-content space-y-5 text-slate-900"
                      >
                        <header className="print:hidden flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-slate-700">Published report card</p>
                          <PrintButton targetId={`student-report-${report.examId}-${report.enrollmentId}`} label="Print / save A4 PDF" pageSize="A4" />
                        </header>
                        <header className="print-report-heading flex items-center gap-4">
                          {schoolLogo && (
                            <Image src={schoolLogo} unoptimized width={64} height={64} alt={`${context.schoolName} logo`} className="exam-report-school-logo h-16 w-16 object-contain" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="exam-report-school-name text-sm font-semibold uppercase tracking-wide">{schoolDetails[0]?.name ?? context.schoolName}</p>
                            <p className="exam-report-school-contact mt-0.5 text-xs text-slate-600">
                              {[schoolDetails[0]?.address, schoolDetails[0]?.phone, schoolDetails[0]?.email].filter(Boolean).join(" · ")}
                            </p>
                            <h2 className="mt-1 text-2xl font-bold">Statement of Marks</h2>
                            <p className="mt-1 text-sm text-slate-600">{report.examName} · {report.termName ?? report.yearName}</p>
                          </div>
                        </header>
                        <section aria-label="Student information">
                          <table className="print-report-table w-full border-collapse text-left text-sm">
                            <tbody>
                              <tr>
                                <th scope="row">Student</th>
                                <td>{student ? `${student.firstName} ${student.lastName}` : "—"}</td>
                                <th scope="row">Admission number</th>
                                <td>{report.admissionNumber ?? "—"}</td>
                              </tr>
                              <tr>
                                <th scope="row">Class / section</th>
                                <td>{report.className} · {report.sectionName}</td>
                                <th scope="row">Academic year</th>
                                <td>{report.yearName}</td>
                              </tr>
                              <tr>
                                <th scope="row">Term</th>
                                <td>{report.termName ?? "Not specified"}</td>
                                {report.rollNumber ? (
                                  <>
                                    <th scope="row">Roll number</th>
                                    <td>{report.rollNumber}</td>
                                  </>
                                ) : <td colSpan={2} />}
                              </tr>
                            </tbody>
                          </table>
                        </section>
                        <section aria-label="Report summary">
                          <table className="print-report-table w-full border-collapse text-left text-sm">
                            <tbody>
                              <tr>
                                <th scope="row">Overall performance</th>
                                <td>{report.score.percentage.toFixed(2)}%</td>
                                <th scope="row">Marks / grade</th>
                                <td>{report.score.totalMarks.toFixed(2)} of {report.score.maxMarks.toFixed(2)} · Grade {report.grade ? formatGradeLabel(report.grade.grade) : "—"}</td>
                              </tr>
                            </tbody>
                          </table>
                        </section>
                        <section>
                          <div className="overflow-x-auto">
                          <table className="print-report-table w-full min-w-[640px] border-collapse text-left text-sm">
                            <thead>
                              <tr><th>Subject</th><th>Marks</th><th>Percentage</th><th>Grade</th><th>Teacher remark</th></tr>
                            </thead>
                            <tbody>{report.rows.map((row, index) => (
                              <tr key={`${row.subjectName}-${row.examDate}-${index}`} className="border-t border-slate-200">
                                <td className="font-medium">{row.subjectName} {row.subjectCode && <span className="text-xs text-slate-500">{row.subjectCode}</span>}</td>
                                <td>{row.marks} / {row.maxMarks}</td>
                                <td>{row.percentage.toFixed(2)}%</td>
                                <td>{row.grade ? formatGradeLabel(row.grade.grade) : "—"}</td>
                                <td>{row.teacherRemark || row.grade?.performanceRemark || "—"}</td>
                              </tr>
                            ))}</tbody>
                            <tfoot className="font-semibold">
                              <tr><td>Overall</td><td>{report.score.totalMarks.toFixed(2)} / {report.score.maxMarks.toFixed(2)}</td><td>{report.score.percentage.toFixed(2)}%</td><td>{report.grade ? formatGradeLabel(report.grade.grade) : "—"}</td><td>{report.grade?.performanceRemark ?? ""}</td></tr>
                            </tfoot>
                          </table>
                          </div>
                        </section>
                        <GradeScaleGuide bands={report.gradingBands} />
                        <section aria-label="Individual progress comment">
                          <table className="print-report-table w-full border-collapse text-left text-sm">
                            <tbody>
                              <tr>
                                <th scope="row">Individual progress comment</th>
                                <td>{report.progressComment || "—"}</td>
                              </tr>
                            </tbody>
                          </table>
                        </section>
                        <ReportSignatureStrip
                          signatures={signatureRows}
                          teacherSignatures={classTeacherSignatures.filter((signature) => signature.teacherId === report.classTeacherId)}
                          reportCard
                        />
                        <footer className="flex flex-wrap justify-between gap-2 border-t pt-3 text-xs text-slate-500">
                          <span>{context.schoolName}</span><span>{report.examName} · {report.yearName}</span>
                        </footer>
                      </article>
                    );
                  })}
                </div>
              ) : <EmptyState>No complete published reports match this search.</EmptyState>}
            </section>

            <section id="fees" className={`space-y-4 ${activeSection !== "fees" ? "hidden" : ""}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <SectionHeading title="Fee invoices" description="Your invoices and outstanding balances." />
                <p className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800">
                  Total outstanding: {outstandingByCurrency}
                </p>
              </div>
              {linkedStudents.map((student) => {
                const studentInvoices = invoiceRows.filter((invoice) => invoice.studentId === student.id);
                if (studentInvoices.length === 0) return null;
                const totals = new Map<string, { invoiced: number; paid: number; balance: number }>();
                for (const invoice of studentInvoices) {
                  const current = totals.get(invoice.currency) ?? { invoiced: 0, paid: 0, balance: 0 };
                  current.invoiced += Math.max(0, invoice.amountMinor - invoice.discountMinor + invoice.fineMinor);
                  current.paid += invoice.paidMinor;
                  current.balance += invoice.balanceMinor;
                  totals.set(invoice.currency, current);
                }
                const printId = `student-fee-statement-${student.id}`;
                return (
                  <article key={student.id} id={printId} className="portal-fee-statement space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm sm:p-5">
                    <header className="flex flex-col gap-4 border-b-2 border-violet-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Consolidated fee statement</p>
                        <h2 className="mt-1 text-xl font-bold text-slate-950">Admission number {student.admissionNumber || "—"}</h2>
                        <p className="mt-1 text-sm text-slate-600">{studentInvoices.length} generated invoice{studentInvoices.length === 1 ? "" : "s"}</p>
                        <p className="mt-1 text-xs text-slate-500">{[schoolDetails[0]?.name ?? context.schoolName, schoolDetails[0]?.address, schoolDetails[0]?.phone, schoolDetails[0]?.email].filter(Boolean).join(" · ")}</p>
                      </div>
                      <PrintButton targetId={printId} label="Print consolidated statement" pageOrientation="landscape" pageMargin="12mm" />
                    </header>
                    <div className="overflow-x-auto">
                      <table className="portal-fee-statement-table w-full min-w-[760px] border-collapse text-left text-sm">
                        <thead><tr><th>Invoice / due</th><th>Academic period</th><th>Fee</th><th className="text-right">Invoiced</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th>Status</th></tr></thead>
                        <tbody>{studentInvoices.map((invoice) => (
                          <tr key={invoice.id}>
                            <td><span className="font-semibold">{invoice.invoiceNumber}</span><span className="block text-xs text-slate-500">Due {invoice.dueDate}</span></td>
                            <td>{invoice.yearName}<span className="block text-xs text-slate-500">{invoice.termName ?? "Full year"} · {invoice.branchName} · {invoice.className} ({invoice.sectionName})</span></td>
                            <td>{invoice.feeItemSummary}<span className="block text-xs text-slate-500">{invoice.discountMinor > 0 ? `discount ${invoice.currency} ${(invoice.discountMinor / 100).toFixed(2)}` : ""}{invoice.fineMinor > 0 ? ` · late fine ${invoice.currency} ${(invoice.fineMinor / 100).toFixed(2)}` : ""}</span></td>
                            <td className="text-right">{invoice.currency} {((invoice.amountMinor - invoice.discountMinor + invoice.fineMinor) / 100).toFixed(2)}</td>
                            <td className="text-right">{invoice.currency} {(invoice.paidMinor / 100).toFixed(2)}</td>
                            <td className="text-right font-semibold">{invoice.currency} {(invoice.balanceMinor / 100).toFixed(2)}</td>
                            <td className="capitalize">{feeInvoiceStatus(invoice.amountMinor - invoice.discountMinor + invoice.fineMinor, invoice.paidMinor) ?? "unpaid"}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                    <section className="portal-fee-statement-totals ml-auto grid max-w-xl grid-cols-[1fr_auto_auto_auto] gap-x-4 gap-y-2 border-t border-slate-200 pt-3 text-right text-xs sm:text-sm">
                      <span className="text-left font-semibold text-slate-500">Currency</span><span className="font-semibold text-slate-500">Invoiced</span><span className="font-semibold text-slate-500">Paid</span><span className="font-semibold text-slate-500">Balance</span>
                      {[...totals].map(([currency, values]) => <div key={currency} className="contents">
                        <span className="text-left font-semibold text-slate-900">{currency}</span>
                        <span>{currency} {(values.invoiced / 100).toFixed(2)}</span>
                        <span>{currency} {(values.paid / 100).toFixed(2)}</span>
                        <strong className="text-slate-950">{currency} {(values.balance / 100).toFixed(2)}</strong>
                      </div>)}
                    </section>
                  </article>
                );
              })}
              <FilterForm
                name="fees"
                value={feeFilter}
                placeholder=""
                selectOptions={[{ value: "all", label: "All invoices" }, { value: "outstanding", label: "Outstanding only" }]}
              />
              {visibleInvoices.length ? (
                <div className="grid gap-5">
                  {visibleInvoices.map((invoice) => (
                    <article
                      key={invoice.id}
                      id={`student-invoice-${invoice.id}`}
                      data-print-qr-document
                      data-print-item-count={1 + Number(invoice.discountMinor > 0) + Number(invoice.fineMinor > 0)}
                      data-print-self-contained-letterhead="true"
                      data-print-type="fee-invoice"
                      className="fee-invoice-page fee-invoice-card mx-auto w-full max-w-[148mm] space-y-3 rounded-xl border border-violet-200 bg-white p-4 text-slate-900 shadow-sm sm:p-5 print:overflow-visible"
                    >
                      <SchoolPrintLetterhead schoolName={schoolDetails[0]?.name ?? context.schoolName} motto={schoolDetails[0]?.motto ?? context.schoolMotto} logoUrl={context.schoolLogoUrl} address={schoolDetails[0]?.address} phone={schoolDetails[0]?.phone} email={schoolDetails[0]?.email} />
                      <header className="fee-invoice-title-row flex flex-wrap items-start justify-between gap-3 border-b-2 border-violet-200 pb-2" data-print-qr-header>
                        <div>
                          <p className="fee-invoice-eyebrow">Official fee invoice</p>
                          <h2 className="fee-invoice-title">INVOICE</h2>
                        </div>
                        <div className="flex items-center gap-3 print:hidden">
                          <PrintButton targetId={`student-invoice-${invoice.id}`} label="Print invoice" />
                        </div>
                        <div className="fee-invoice-number-block">
                          <span>Invoice no.</span>
                          <strong>{invoice.invoiceNumber}</strong>
                        </div>
                      </header>
                      <section className="fee-invoice-parties grid min-w-0 gap-3 sm:grid-cols-2">
                        <div>
                          <h3>BILL TO</h3>
                          <p className="font-semibold">{invoice.guardianName || invoice.fatherName || `Admission No. ${invoice.admissionNumber || "—"}`}</p>
                          {invoice.guardianAddress && <p>{invoice.guardianAddress}</p>}
                          {(invoice.guardianPhone || invoice.fatherPhone) && <p>{invoice.guardianPhone || invoice.fatherPhone}</p>}
                        </div>
                        <div>
                          <h3>STUDENT</h3>
                          <p className="font-semibold">Admission No. {invoice.admissionNumber || "—"}</p>
                        </div>
                      </section>
                      <dl className="fee-invoice-meta grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div><dt>Invoice date</dt><dd>{invoice.createdAt.toISOString().slice(0, 10)}</dd></div>
                        <div><dt>Academic year</dt><dd>{invoice.yearName}</dd></div>
                        <div><dt>Term</dt><dd>{invoice.termName || "—"}</dd></div>
                        <div><dt>Due date</dt><dd>{invoice.dueDate}</dd></div>
                      </dl>
                      <table data-print-no-numbers className="fee-invoice-items w-full table-fixed border-collapse text-left text-xs">
                        <thead><tr><th>Description</th><th className="text-right">Amount</th><th className="text-right">Discount</th><th className="text-right">Fine</th><th className="text-right">Paid</th><th className="text-right">Balance</th></tr></thead>
                        <tbody>{invoice.feeItems.map((item, index) => (
                          <tr key={`${invoice.id}-${index}`}>
                            <td>{item.description}</td>
                            <td className="text-right">{invoice.currency} {(item.amount / 100).toFixed(2)}</td>
                            <td className="text-right">− {invoice.currency} {(item.discount / 100).toFixed(2)}</td>
                            <td className="text-right">{invoice.currency} {(item.fine / 100).toFixed(2)}</td>
                            <td className="text-right">{invoice.currency} {(item.paidMinor / 100).toFixed(2)}</td>
                            <td className="text-right">{invoice.currency} {(item.balanceMinor / 100).toFixed(2)}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                      <div className="fee-invoice-totals ml-auto grid max-w-xs grid-cols-2 gap-x-4 gap-y-1.5 text-right text-xs">
                        <span>Total</span><strong className="fee-invoice-total-amount">{invoice.currency} {((invoice.amountMinor - invoice.discountMinor + invoice.fineMinor) / 100).toFixed(2)}</strong>
                        <span>Amount paid</span><strong>{invoice.currency} {(invoice.paidMinor / 100).toFixed(2)}</strong>
                        <span className="fee-invoice-total-label">Balance due</span><strong className="fee-invoice-balance">{invoice.currency} {(invoice.balanceMinor / 100).toFixed(2)}</strong>
                      </div>
                      <section className="fee-invoice-due flex items-center justify-between gap-3 rounded-xl border border-violet-100 bg-violet-50 px-3 py-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-violet-800">Payment status</span>
                        <strong className="fee-invoice-status capitalize">{feeInvoiceStatus(invoice.amountMinor - invoice.discountMinor + invoice.fineMinor, invoice.paidMinor) ?? "unpaid"}</strong>
                      </section>
                      <footer className="fee-invoice-footer border-t border-slate-200 pt-2">
                        <h3>PAYMENT INFORMATION</h3>
                        <p>Use invoice number <strong>{invoice.invoiceNumber}</strong> as your payment reference. Due {invoice.dueDate}.</p>
                      </footer>
                      <div className="hidden">
                      <header className="fee-invoice-title-row flex min-w-0 flex-col items-start justify-between gap-4 sm:flex-row sm:gap-5" data-print-qr-header>
                        <div className="min-w-0">
                          <h2 className="fee-invoice-title">INVOICE</h2>
                          <p className="mt-2 break-words text-base font-bold text-slate-900">{schoolDetails[0]?.name ?? context.schoolName}</p>
                          {[schoolDetails[0]?.address, schoolDetails[0]?.email, schoolDetails[0]?.phone].filter(Boolean).map((detail, index) => (
                            <p key={`${index}-${detail}`} className="mt-1 break-words text-sm text-slate-600">{detail}</p>
                          ))}
                        </div>
                        <div className="flex w-full min-w-0 flex-col items-start gap-3 sm:w-auto sm:items-end">
                          <div className="fee-invoice-number-block min-w-0 max-w-full sm:min-w-40">
                            <span>Invoice #</span>
                            <strong className="break-all">{invoice.invoiceNumber}</strong>
                          </div>
                          <div className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto">
                            <PrintButton targetId={`student-invoice-${invoice.id}`} label="Print invoice" />
                          </div>
                        </div>
                      </header>
                      <section className="fee-invoice-parties grid min-w-0 gap-4 sm:grid-cols-2 sm:gap-5">
                        <div className="min-w-0 break-words">
                          <h3>BILL TO</h3>
                          <p className="font-semibold">{invoice.guardianName || invoice.fatherName || `Admission No. ${invoice.admissionNumber || "—"}`}</p>
                          {invoice.guardianAddress && <p>{invoice.guardianAddress}</p>}
                          {(invoice.guardianPhone || invoice.fatherPhone) && <p>{invoice.guardianPhone || invoice.fatherPhone}</p>}
                          {invoice.guardianName && <p>Parent / guardian</p>}
                        </div>
                        <div className="min-w-0 break-words">
                          <h3>STUDENT</h3>
                          <p className="font-semibold">Admission No. {invoice.admissionNumber || "—"}</p>
                        </div>
                      </section>
                      <dl className="fee-invoice-meta grid grid-cols-1 gap-x-5 gap-y-3 break-words min-[400px]:grid-cols-2 sm:grid-cols-4">
                        <div><dt>Invoice date</dt><dd>{invoice.createdAt.toISOString().slice(0, 10)}</dd></div>
                        <div><dt>Academic year</dt><dd>{invoice.yearName}</dd></div>
                        <div><dt>Term</dt><dd>{invoice.termName || "—"}</dd></div>
                        <div><dt>Due date</dt><dd>{invoice.dueDate}</dd></div>
                      </dl>
                      <div className="fee-invoice-divider" aria-hidden="true">★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★★</div>
                      <div className="hidden overflow-x-auto sm:block print:block">
                        <table data-print-no-numbers className="fee-invoice-items w-full min-w-[34rem] border-collapse text-left text-sm">
                          <thead>
                            <tr><th>Qty</th><th>Description</th><th className="text-right">Unit price</th><th className="text-right">Amount</th></tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td>1</td>
                              <td>{feeDisplayName(invoice.typeName)}{invoice.groupName ? ` · ${invoice.groupName}` : ""}</td>
                              <td className="text-right">{invoice.currency} {(invoice.amountMinor / 100).toFixed(2)}</td>
                              <td className="text-right">{invoice.currency} {(invoice.amountMinor / 100).toFixed(2)}</td>
                            </tr>
                            {invoice.discountMinor > 0 && <tr><td></td><td>Discount</td><td></td><td className="text-right">− {invoice.currency} {(invoice.discountMinor / 100).toFixed(2)}</td></tr>}
                            {invoice.fineMinor > 0 && <tr><td></td><td>Late fine</td><td></td><td className="text-right">{invoice.currency} {(invoice.fineMinor / 100).toFixed(2)}</td></tr>}
                          </tbody>
                        </table>
                      </div>
                      <div className="space-y-2 sm:hidden print:hidden">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Invoice items</h3>
                        <div className="rounded-xl border border-slate-200 p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">{feeDisplayName(invoice.typeName)}</p>
                              {invoice.groupName && <p className="mt-0.5 text-xs text-slate-500">{invoice.groupName}</p>}
                              <p className="mt-1 text-xs text-slate-500">Qty 1 · Unit price {invoice.currency} {(invoice.amountMinor / 100).toFixed(2)}</p>
                            </div>
                            <strong className="max-w-[45%] shrink-0 break-words text-right text-sm text-slate-900">{invoice.currency} {(invoice.amountMinor / 100).toFixed(2)}</strong>
                          </div>
                          {invoice.discountMinor > 0 && (
                            <div className="mt-3 flex justify-between gap-3 border-t border-slate-100 pt-2 text-sm">
                              <span>Discount</span><strong className="shrink-0">− {invoice.currency} {(invoice.discountMinor / 100).toFixed(2)}</strong>
                            </div>
                          )}
                          {invoice.fineMinor > 0 && (
                            <div className="mt-2 flex justify-between gap-3 text-sm">
                              <span>Late fine</span><strong className="shrink-0">{invoice.currency} {(invoice.fineMinor / 100).toFixed(2)}</strong>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="fee-invoice-totals ml-auto grid w-full max-w-sm grid-cols-2 gap-x-4 gap-y-2 break-words text-right text-sm sm:gap-x-6">
                        <span>Subtotal</span><strong>{invoice.currency} {(invoice.amountMinor / 100).toFixed(2)}</strong>
                        {invoice.discountMinor > 0 && <><span>Discount</span><strong>− {invoice.currency} {(invoice.discountMinor / 100).toFixed(2)}</strong></>}
                        {invoice.fineMinor > 0 && <><span>Late fine</span><strong>{invoice.currency} {(invoice.fineMinor / 100).toFixed(2)}</strong></>}
                        <span className="fee-invoice-total-label">Total</span><strong className="fee-invoice-total-amount">{invoice.currency} {((invoice.amountMinor - invoice.discountMinor + invoice.fineMinor) / 100).toFixed(2)}</strong>
                        <span>Amount paid</span><strong>{invoice.currency} {(invoice.paidMinor / 100).toFixed(2)}</strong>
                        <span className="font-semibold">Amount due</span><strong className="fee-invoice-balance">{invoice.currency} {(invoice.balanceMinor / 100).toFixed(2)}</strong>
                        <span>Payment status</span><strong className="fee-invoice-status capitalize">{feeInvoiceStatus(invoice.amountMinor - invoice.discountMinor + invoice.fineMinor, invoice.paidMinor) ?? "unpaid"}</strong>
                      </div>
                      <footer className="fee-invoice-footer grid min-w-0 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-[1fr_auto] sm:items-end sm:gap-5 sm:pt-5">
                        <div className="min-w-0">
                          <p className="fee-invoice-thank-you">Thank you</p>
                          <p className="mt-1 text-sm text-slate-600">We appreciate your timely payment.</p>
                        </div>
                        <div className="min-w-0 break-words sm:text-right">
                          <h3>PAYMENT INFORMATION</h3>
                          <p>Use invoice number <strong>{invoice.invoiceNumber}</strong> as your payment reference.</p>
                          <p>Please keep this invoice for your records.</p>
                        </div>
                      </footer>
                      </div>
                    </article>
                  ))}
                </div>
              ) : <EmptyState>No invoices match the selected filter.</EmptyState>}
            </section>

            <section id="receipts" className={`space-y-4 ${activeSection !== "receipts" ? "hidden" : ""}`}>
              <SectionHeading title="Payment receipts" description="Official receipts for payments recorded against your student invoices." />
              {paymentRows.length ? (
                <div className="grid gap-5">
                  {paymentRows.map((payment) => {
                    const amount = parseMoneyToMinorUnits(payment.amount);
                    const reversed = parseMoneyToMinorUnits(payment.reversedAmount);
                    const fine = parseMoneyToMinorUnits(payment.fineAmount);
                    const invoice = invoiceRows.find((row) => row.id === payment.invoiceId);
                    if (amount === null || reversed === null || fine === null || reversed > amount || !invoice) {
                      throw new Error("Stored fee receipt or invoice data is invalid.");
                    }
                    const net = amount - reversed;
                    const paymentReversals = reversalsByPayment.get(payment.id) ?? [];
                    return (
                      <article
                        key={payment.id}
                        id={`student-receipt-${payment.id}`}
                        data-print-qr-document
                        data-print-item-count={paymentReversals.length}
                        className="fee-receipt-page mx-auto w-full max-w-[148mm] space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm sm:p-5"
                      >
                        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5" data-print-qr-header>
                          <div>
                            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Official payment receipt</p>
                            <h2 className="mt-1 text-2xl font-bold">{schoolDetails[0]?.name ?? context.schoolName}</h2>
                            <p className="mt-1 text-sm font-medium text-slate-600">Receipt no. {payment.receiptNumber}</p>
                          </div>
                          <PrintButton targetId={`student-receipt-${payment.id}`} label="Print receipt" />
                        </header>
                        <section className="fee-receipt-total rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
                          <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Amount received</p>
                          <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{invoice.currency} {payment.amount}</p>
                          <p className="mt-2 text-sm text-slate-600">
                            Payment recorded on {formatFeeReportDateLabel(payment.paidAt, context.schoolTimezone)}
                          </p>
                        </section>
                        <section className="grid gap-4 sm:grid-cols-2">
                          <ReceiptField label="Admission number" value={invoice.admissionNumber || "—"} />
                          <ReceiptField label="Fee" value={feeDisplayName(invoice.typeName)} />
                          <ReceiptField label="Invoice" value={payment.invoiceNumber} />
                          <ReceiptField label="Payment method" value={paymentMethodLabel(payment.paymentMethod)} />
                          <ReceiptField label="Reference" value={payment.reference || "—"} />
                        </section>
                        <section className="space-y-3 rounded-xl bg-slate-50 p-5">
                          <ReceiptTotal label="Payment amount" value={`${invoice.currency} ${payment.amount}`} />
                          <ReceiptTotal label="Reversed / refunded" value={formatMoney(reversed, invoice.currency)} />
                          <ReceiptTotal label="Net payment retained" value={formatMoney(net, invoice.currency)} />
                          <ReceiptTotal label="Late fine included" value={`${invoice.currency} ${payment.fineAmount}`} />
                        </section>
                        {payment.notes && (
                          <div>
                            <h3 className="text-sm font-semibold">Notes</h3>
                            <p className="mt-1 text-sm text-slate-600">{payment.notes}</p>
                          </div>
                        )}
                        {paymentReversals.length > 0 && (
                          <section>
                            <h3 className="text-sm font-semibold">Reversals and refunds</h3>
                            <ul className="mt-2 space-y-2 text-sm text-slate-600">
                              {paymentReversals.map((reversal, index) => (
                                <li key={`${reversal.createdAt.toISOString()}-${index}`}>
                                  {reversal.reversalType} · {invoice.currency} {reversal.amount} · {reversal.reason}
                                  {reversal.reference ? ` · Ref ${reversal.reference}` : ""}
                                </li>
                              ))}
                            </ul>
                          </section>
                        )}
                        <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">Invoice due date: {invoice.dueDate}</p>
                      </article>
                    );
                  })}
                </div>
              ) : <EmptyState>No payment receipts are available yet.</EmptyState>}
            </section>

            <section id="profile" className={`space-y-4 ${activeSection !== "profile" ? "hidden" : ""}`}>
              <SectionHeading title="My profile" description="These details are read-only. Contact the school office to request a correction." />
              <div className="grid gap-4 lg:grid-cols-2">
                {linkedStudents.map((student) => (
                  <article key={student.id} id={`student-profile-${student.id}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-lg font-bold text-slate-950">{student.firstName} {student.lastName}</h3>
                        <p className="mt-1 text-sm text-slate-500">{student.admissionNumber ?? "Admission number not recorded"}</p>
                      </div>
                      <PrintButton targetId={`student-profile-printout-${student.id}`} label="Print profile" pageMargin="8mm" />
                    </div>
                    <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <InfoItem label="Date of birth" value={student.dateOfBirth} />
                      <InfoItem label="Gender" value={student.gender} />
                      <InfoItem label="Admission date" value={student.admissionDate} />
                      <InfoItem label="Status" value={student.status} />
                      <InfoItem label="Email" value={student.email} />
                      <InfoItem label="Phone" value={student.phone} />
                      <InfoItem label="Religion" value={student.religion} />
                      <InfoItem label="Blood group" value={student.bloodGroup} />
                      <InfoItem label="Current address" value={student.currentAddress} />
                      <InfoItem label="Permanent address" value={student.permanentAddress} />
                      <InfoItem label="Father" value={student.fatherName} />
                      <InfoItem label="Father's phone" value={student.fatherPhone} />
                      <InfoItem label="Mother" value={student.motherName} />
                      <InfoItem label="Mother's phone" value={student.motherPhone} />
                      <InfoItem label="Guardian" value={student.guardianName} />
                      <InfoItem label="Guardian relation" value={student.guardianRelation} />
                      <InfoItem label="Guardian email" value={student.guardianEmail} />
                      <InfoItem label="Guardian phone" value={student.guardianPhone} />
                    </dl>
                    <StudentProfilePrintout
                      schoolName={context.schoolName}
                      schoolMotto={context.schoolMotto}
                      schoolLogoUrl={context.schoolLogoUrl}
                      schoolAddress={context.schoolAddress}
                      schoolPhone={context.schoolPhone}
                      schoolEmail={context.schoolEmail}
                      studentName={`${student.firstName} ${student.lastName}`}
                      admissionNumber={student.admissionNumber}
                      sections={[
                        { title: "1. Personal Information", fields: [
                          { label: "Full name", value: `${student.firstName} ${student.lastName}` }, { label: "Date of birth", value: student.dateOfBirth },
                          { label: "Gender", value: student.gender }, { label: "Nationality", value: "Not recorded" },
                          { label: "Current address", value: student.currentAddress }, { label: "Permanent address", value: student.permanentAddress },
                          { label: "Phone number", value: student.phone }, { label: "Email address", value: student.email },
                        ] },
                        { title: "2. Academic Information", fields: [
                          { label: "Admission number", value: student.admissionNumber },
                          { label: "Grade / Class", value: newestEnrollmentByStudent.get(student.id)?.className },
                          { label: "Section", value: newestEnrollmentByStudent.get(student.id)?.sectionName },
                          { label: "Academic year", value: newestEnrollmentByStudent.get(student.id)?.yearName },
                          { label: "Admission date", value: student.admissionDate }, { label: "Status", value: student.status },
                          { label: "Previous school", value: student.additionalDetails?.previousSchoolDetails },
                          { label: "Roll number", value: currentEnrollments.find((entry) => entry.studentId === student.id)?.rollNumber ?? null },
                        ] },
                        { title: "3. Parent / Guardian Information", fields: [
                          { label: "Father / guardian", value: student.fatherName }, { label: "Occupation", value: student.fatherOccupation },
                          { label: "Contact number", value: student.fatherPhone }, { label: "Mother / guardian", value: student.motherName },
                          { label: "Occupation", value: student.motherOccupation }, { label: "Contact number", value: student.motherPhone },
                          { label: "Guardian", value: student.guardianName }, { label: "Relationship", value: student.guardianRelation },
                          { label: "Contact number", value: student.guardianPhone }, { label: "Occupation", value: student.guardianOccupation },
                          { label: "Email", value: student.guardianEmail },
                        ] },
                        { title: "4. Emergency Contact", fields: [
                          { label: "Name", value: student.guardianName || student.fatherName },
                          { label: "Relationship", value: student.guardianRelation || "Parent / guardian" },
                          { label: "Contact number", value: student.guardianPhone || student.fatherPhone },
                        ] },
                        { title: "5. Medical Information", fields: [
                          { label: "Blood group", value: student.bloodGroup }, { label: "Medical conditions", value: "Not recorded" },
                          { label: "Allergies", value: "Not recorded" },
                        ] },
                        { title: "6. Additional Information", fields: [
                          { label: "Religion", value: student.religion }, { label: "Transport route", value: student.additionalDetails?.transportRoute },
                          { label: "Dormitory", value: dormitoryByStudent.get(student.id)?.dormitoryName ?? student.additionalDetails?.dormitoryName },
                          { label: "Room number", value: dormitoryByStudent.get(student.id)?.roomNumber ?? student.additionalDetails?.dormitoryRoom },
                        ] },
                        { title: "Declaration", fields: [] },
                      ]}
                      id={`student-profile-printout-${student.id}`}
                    />
                  </article>
                ))}
              </div>
            </section>

            <section id="library" className={`space-y-4 ${activeSection !== "library" ? "hidden" : ""}`}>
              <SectionHeading title="Library" description="Search the catalogue; the first 50 titles are shown." />
              <FilterForm name="library" value={query.library ?? ""} placeholder="Search books, authors, or loan status" />
              <div className="grid gap-4 xl:grid-cols-2">
                <div className="space-y-3">
                  <h3 className="font-bold text-slate-950">My loans</h3>
                  {visibleLoans.length ? visibleLoans.map((loan, index) => {
                    const student = linkedStudents.find((entry) => entry.id === loan.studentId);
                    const overdue = loan.status === "active" && loan.dueDate < today;
                    return (
                      <article key={`${loan.title}-${loan.issuedAt}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <h4 className="font-semibold text-slate-950">{loan.title}</h4>
                            <p className="text-sm text-slate-600">{loan.author}</p>
                          </div>
                          <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${overdue ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-700"}`}>
                            {overdue ? "Overdue" : loan.status.replaceAll("_", " ")}
                          </span>
                        </div>
                        <p className="mt-3 text-xs text-slate-500">
                          Issued {loan.issuedAt} · Due {loan.dueDate}{loan.returnedAt ? ` · Returned ${loan.returnedAt}` : ""}
                          {linkedStudents.length > 1 && student ? ` · ${student.firstName} ${student.lastName}` : ""}
                        </p>
                      </article>
                    );
                  }) : <EmptyState>No library loans match this search.</EmptyState>}
                </div>
                <div className="space-y-3">
                  <h3 className="font-bold text-slate-950">Available catalogue</h3>
                  {visibleBooks.length ? visibleBooks.map((book, index) => (
                    <article key={`${book.title}-${book.author}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <h4 className="font-semibold text-slate-950">{book.title}</h4>
                      <p className="mt-1 text-sm text-slate-600">{book.author}{book.category ? ` · ${book.category}` : ""}</p>
                      <p className="mt-2 text-xs text-slate-500">
                        {book.availableCopies > 0 ? `${book.availableCopies} available` : "Currently unavailable"}
                      </p>
                    </article>
                  )) : <EmptyState>No catalogue entries match this search.</EmptyState>}
                  {librarySearch && visibleBooks.length === 250 && (
                    <p className="text-xs text-slate-500">Showing the first 250 matches. Refine your search to narrow the results.</p>
                  )}
                </div>
              </div>
            </section>

            <section id="attendance" className={`space-y-4 ${activeSection !== "attendance" ? "hidden" : ""}`}>
              <SectionHeading title="Attendance" description="Recent attendance records entered by the school." />
              {attendance.length ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {attendance.map((record, index) => {
                    const student = linkedStudents.find((entry) => entry.id === record.studentId);
                    return (
                      <article key={`${record.studentId}-${record.attendanceDate}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <p className="font-semibold text-slate-900">{record.attendanceDate}</p>
                        <p className="mt-1 text-sm capitalize text-slate-600">{record.status.replaceAll("_", " ")}</p>
                        {linkedStudents.length > 1 && student && <p className="mt-1 text-xs text-slate-500">{student.firstName} {student.lastName}</p>}
                      </article>
                    );
                  })}
                </div>
              ) : <EmptyState>No attendance records have been entered yet.</EmptyState>}
            </section>
          </>
        )}
      </main>
    </FamilyPortalShell>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof GraduationCap;
  label: string;
  value: number;
}) {
  return (
    <article className="liquid-surface flex items-center gap-4 rounded-2xl p-4 sm:p-5">
      <span className="rounded-xl p-3 text-violet-700"><Icon size={20} aria-hidden="true" /></span>
      <span>
        <span className="block text-2xl font-bold text-slate-950">{value}</span>
        <span className="block text-sm text-slate-500">{label}</span>
      </span>
    </article>
  );
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <header>
      <h2 className="text-xl font-bold text-slate-950">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
    </header>
  );
}

function InfoItem({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900">{value || "Not recorded"}</dd>
    </div>
  );
}

function ReceiptField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-slate-900">{value}</p>
    </div>
  );
}

function ReceiptTotal({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function FilterForm({
  name,
  value,
  placeholder,
  selectOptions,
}: {
  name: "results" | "fees" | "library" | "timetable";
  value: string;
  placeholder: string;
  selectOptions?: Array<{ value: string; label: string }>;
}) {
  return (
    <SmartFilterForm method="get" action="/portal/student" className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input type="hidden" name="section" value={name === "fees" ? "fees" : name} />
      {selectOptions ? (
        <select
          name={name}
          defaultValue={value}
          aria-label={name === "fees" ? "Filter invoices" : "Filter timetable"}
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 sm:w-56"
        >
          {selectOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <input
          type="search"
          name={name}
          defaultValue={value}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={100}
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 sm:max-w-sm"
        />
      )}
      <button type="submit" className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
        Apply filter
      </button>
    </SmartFilterForm>
  );
}

function EmptyState({ children }: { children: string }) {
  return <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">{children}</p>;
}
