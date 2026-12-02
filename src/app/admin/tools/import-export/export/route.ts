import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { feePayments, staffMembers, students } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { escapeCsvCell } from "@/lib/tools-policy";

export const dynamic = "force-dynamic";

const maxExportRows = 50_000;

function csvResponse(
  headers: string[],
  rows: Array<Array<string | number | Date | null>>,
  fileName: string,
) {
  if (rows.length > maxExportRows) {
    return new Response("This export exceeds 50,000 records. Narrow the export before trying again.", {
      status: 413,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}

export async function GET(request: Request) {
  const dataset = new URL(request.url).searchParams.get("dataset");

  if (dataset === "students") {
    const context = await requireSchoolPermission(["students.view", "school.settings.manage"]);
    const rows = await db.select({
      admissionNumber: students.admissionNumber,
      firstName: students.firstName,
      lastName: students.lastName,
      gender: students.gender,
      status: students.status,
      createdAt: students.createdAt,
    }).from(students)
      .where(eq(students.schoolId, context.schoolId))
      .orderBy(asc(students.admissionNumber), asc(students.firstName), asc(students.lastName))
      .limit(maxExportRows + 1);
    return csvResponse(
      ["Admission number", "First name", "Last name", "Gender", "Status", "Created at"],
      rows.map((row) => [row.admissionNumber, row.firstName, row.lastName, row.gender, row.status, row.createdAt]),
      "schoolos-students.csv",
    );
  }

  if (dataset === "staff") {
    const context = await requireSchoolPermission(["staff.manage", "school.settings.manage"]);
    const rows = await db.select({
      employeeNumber: staffMembers.employeeCode,
      firstName: staffMembers.firstName,
      lastName: staffMembers.lastName,
      email: staffMembers.email,
      phone: staffMembers.phone,
      status: staffMembers.status,
    }).from(staffMembers)
      .where(eq(staffMembers.schoolId, context.schoolId))
      .orderBy(asc(staffMembers.lastName), asc(staffMembers.firstName))
      .limit(maxExportRows + 1);
    return csvResponse(
      ["Employee code", "First name", "Last name", "Email", "Phone", "Status"],
      rows.map((row) => [row.employeeNumber, row.firstName, row.lastName, row.email, row.phone, row.status]),
      "schoolos-staff.csv",
    );
  }

  if (dataset === "payments") {
    const context = await requireSchoolPermission(["payments.record", "fees.manage", "school.settings.manage"]);
    const rows = await db.select({
      receiptNumber: feePayments.receiptNumber,
      amount: feePayments.amount,
      paymentMethod: feePayments.paymentMethod,
      reference: feePayments.reference,
      paidAt: feePayments.paidAt,
    }).from(feePayments)
      .where(eq(feePayments.schoolId, context.schoolId))
      .orderBy(asc(feePayments.paidAt), asc(feePayments.receiptNumber))
      .limit(maxExportRows + 1);
    return csvResponse(
      ["Receipt number", "Amount", "Payment method", "Reference", "Paid at"],
      rows.map((row) => [row.receiptNumber, row.amount, row.paymentMethod, row.reference, row.paidAt]),
      "schoolos-fee-payments.csv",
    );
  }

  return new Response("Choose a supported export dataset.", {
    status: 400,
    headers: { "Cache-Control": "no-store" },
  });
}
