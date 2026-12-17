"use client";

import Image from "next/image";
import Link from "next/link";
import { Printer } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { printCurrentPage } from "@/components/print-button";
import { LibraryLoanHistory, type LibraryLoanHistoryItem } from "@/components/library-loan-history";
import { StudentProfilePrintout, type StudentProfilePrintSection } from "@/components/student-profile-printout";
import { getStudentProfileFeeHistory } from "./fee-history-actions";

type ProfileTab = "personal" | "parents" | "documents" | "previous" | "other" | "custom" | "fees" | "exams" | "library" | "behaviour" | "dormitory";
type ProfileField = {
  label: string;
  value: string | null;
  tab: ProfileTab;
  href?: string;
};
type StudentFeeHistory = Awaited<ReturnType<typeof getStudentProfileFeeHistory>>;

const tabs: { id: ProfileTab; label: string; emptyMessage?: string }[] = [
  { id: "personal", label: "Personal Info" },
  { id: "parents", label: "Parents & Guardian Info" },
  { id: "documents", label: "Document Info", emptyMessage: "No student documents have been added." },
  {
    id: "previous",
    label: "Previous School Information",
    emptyMessage: "No previous school information has been added.",
  },
  { id: "other", label: "Other Info", emptyMessage: "No additional student information has been added." },
  { id: "custom", label: "Custom Field", emptyMessage: "No custom student fields are configured." },
  { id: "fees", label: "Fees & Receipts", emptyMessage: "No fee invoices or receipts are recorded for this student." },
  { id: "exams", label: "Exam Results", emptyMessage: "No published exam results are attached to this student." },
  { id: "library", label: "Library", emptyMessage: "No library borrowing history is recorded." },
  { id: "behaviour", label: "Student Behaviours", emptyMessage: "No student behaviour records have been recorded for this student." },
  { id: "dormitory", label: "Dormitory", emptyMessage: "No active dormitory assignment is recorded for this student." },
];

export function StudentProfileDetails({
  fields,
  studentName,
  admissionNumber,
  photoUrl,
  schoolName,
  schoolMotto,
  schoolLogoUrl,
  schoolAddress,
  schoolPhone,
  schoolEmail,
  dormitoryAssignment,
  studentPublicId,
  canViewFeeHistory,
  examHistory = [],
  libraryHistory = [],
  behaviourHistory = [],
}: {
  fields: ProfileField[];
  studentName: string;
  admissionNumber: string | null;
  photoUrl: string | null;
  schoolName: string;
  schoolMotto?: string | null;
  schoolLogoUrl?: string | null;
  schoolAddress?: string | null;
  schoolPhone?: string | null;
  schoolEmail?: string | null;
  studentPublicId: string;
  dormitoryAssignment?: { dormitoryName: string; roomNumber: string; assignedAt: string } | null;
  canViewFeeHistory: boolean;
  examHistory?: Array<{
    enrollmentId: number;
    examId: number;
    examName: string;
    yearName: string;
    termName: string | null;
    href: string | null;
  }>;
  libraryHistory?: LibraryLoanHistoryItem[];
  behaviourHistory?: Array<{
    id: number;
    incidentDate: string;
    category: string;
    severity: string;
    details: string;
    actionTaken: string;
    followUpDate: string | null;
    recordedByName: string;
  }>;
}) {
  const [activeTab, setActiveTab] = useState<ProfileTab>("personal");
  const [printing, setPrinting] = useState(false);
  const [feeHistory, setFeeHistory] = useState<StudentFeeHistory | null>(null);
  const [feeHistoryError, setFeeHistoryError] = useState(false);
  const id = useId();
  const visibleTabs = canViewFeeHistory ? tabs : tabs.filter((tab) => tab.id !== "fees");
  const activeTabDetails = visibleTabs.find((tab) => tab.id === activeTab);
  const visibleFields = fields.filter((field) => field.tab === activeTab);
  const fieldValue = (label: string) => fields.find((field) => field.label === label)?.value;
  const dormitoryName = dormitoryAssignment?.dormitoryName ?? fieldValue("Dormitory");
  const dormitoryRoom = dormitoryAssignment?.roomNumber ?? fieldValue("Room number");
  const feeInvoices = feeHistory?.invoices ?? [];
  const feePayments = feeHistory?.payments ?? [];
  const printSections: StudentProfilePrintSection[] = [
    {
      title: "Personal Information",
      includeEmptyFields: true,
      fields: fields.filter((field) => field.tab === "personal").map(({ label, value }) => ({ label, value })),
    },
    ...tabs.filter((tab) => ["parents", "documents", "previous", "other", "custom"].includes(tab.id)).map((tab) => ({
      title: tab.label,
      fields: fields.filter((field) => field.tab === tab.id).map(({ label, value }) => ({
        label,
        value: label === "Dormitory" ? dormitoryName : label === "Room number" ? dormitoryRoom : value,
      })),
    })),
    ...(canViewFeeHistory ? [{
      title: "Fees & Receipts",
      fields: [
        ...feeInvoices.map((invoice) => ({
          label: `Invoice ${invoice.invoiceNumber} · ${invoice.feeTypeName}`,
          value: `${invoice.currency} ${invoice.amount} · Due ${invoice.dueDate} · ${invoice.status}`,
        })),
        ...feePayments.map((payment) => ({
          label: `Receipt ${payment.receiptNumber} · ${payment.invoiceNumber}`,
          value: [
            `${payment.currency} ${payment.amount}`,
            payment.paymentMethod.replaceAll("_", " "),
            payment.reference ? `Reference: ${payment.reference}` : "",
            payment.notes ? `Notes: ${payment.notes}` : "",
          ].filter(Boolean).join(" · "),
        })),
      ],
    }] : []),
    {
      title: "Published Exam Results",
      fields: examHistory.map((exam) => ({ label: `${exam.examName} · ${exam.termName ?? exam.yearName}`, value: "Published" })),
    },
    {
      title: "Library Borrowing History",
      fields: libraryHistory.map((loan) => ({ label: loan.bookTitle, value: `${loan.status === "active" ? "Borrowed" : "Returned"} · Due ${loan.dueDate}` })),
    },
    {
      title: "Student Behaviour History",
      fields: behaviourHistory.map((record) => ({
        label: `${record.incidentDate} · ${record.category.replaceAll("_", " ")} · ${record.severity.replaceAll("_", " ")}`,
        value: `${record.details}${record.actionTaken ? ` · Action: ${record.actionTaken.replaceAll("_", " ")}` : ""}${record.followUpDate ? ` · Follow-up: ${record.followUpDate}` : ""}`,
      })),
    },
    {
      title: "Dormitory Assignment",
      fields: [
        { label: "Dormitory", value: dormitoryAssignment?.dormitoryName ?? dormitoryName },
        { label: "Room number", value: dormitoryAssignment?.roomNumber ?? dormitoryRoom },
        { label: "Assigned date", value: dormitoryAssignment?.assignedAt ?? null },
      ],
    },
  ];

  useEffect(() => {
    if (!printing) return;
    const resetPrinting = () => setPrinting(false);
    window.addEventListener("afterprint", resetPrinting);
    const timer = window.setTimeout(() => printCurrentPage({ targetId: `student-profile-print-document-${studentPublicId}`, title: `${studentName} · Student profile`, pageMargin: "8mm" }), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", resetPrinting);
    };
  }, [printing, studentName, studentPublicId]);

  useEffect(() => {
    if (activeTab !== "fees" || !canViewFeeHistory || feeHistory || feeHistoryError) return;
    void getStudentProfileFeeHistory(studentPublicId)
      .then(setFeeHistory)
      .catch((error: unknown) => {
        console.error("Unable to load student fee history.", error);
        setFeeHistoryError(true);
      });
  }, [activeTab, canViewFeeHistory, feeHistory, feeHistoryError, studentPublicId]);

  return (
    <div id={`student-profile-print-${studentPublicId}`} className={`student-profile-printable space-y-5${printing ? " student-profile-printing" : ""}`}>
      <header className="flex items-center gap-3">
        {photoUrl ? (
          <Image
            src={photoUrl}
            alt={`${studentName} profile photo`}
            width={56}
            height={68}
            unoptimized
            className="student-profile-photo"
          />
        ) : (
          <div
            aria-label="No profile photo"
            className="student-profile-photo flex shrink-0 items-center justify-center bg-slate-50 text-xl font-semibold text-slate-400"
          >
            {studentName.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-xl font-bold text-slate-900">{studentName}</h3>
          <p className="mt-1 text-sm text-slate-500">
            {admissionNumber ? `Admission no. ${admissionNumber}` : "Student profile"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPrinting(true)}
          className="student-profile-print-ui inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <Printer size={16} aria-hidden="true" />
          Print / Save as PDF
        </button>
      </header>
      <div className="student-profile-legacy-print-only">
        {visibleTabs.map((tab) => {
          const tabFields = fields.filter((field) => field.tab === tab.id && field.value);
          if (tabFields.length === 0) return null;
          return (
            <section key={tab.id} className="student-profile-print-section">
              <h4>{tab.label}</h4>
              <dl>
                {tabFields.map((field) => (
                  <div key={field.label}>
                    <dt>{field.label}</dt>
                    <dd>{field.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
        {examHistory.length > 0 && (
          <section className="student-profile-print-section">
            <h4>Published exam results</h4>
            <ul>{examHistory.map((exam) => <li key={`${exam.examId}-${exam.enrollmentId}`}>{exam.examName} · {exam.termName ?? exam.yearName}</li>)}</ul>
          </section>
        )}
        {libraryHistory.length > 0 && (
          <section className="student-profile-print-section">
            <h4>Library borrowing history</h4>
            <ul>{libraryHistory.map((loan) => (
              <li key={loan.id}>
                {loan.bookTitle} · {loan.status === "active" ? "Borrowed" : "Returned"} · Due {loan.dueDate}
              </li>
            ))}</ul>
          </section>
        )}
        {behaviourHistory.length > 0 && (
          <section className="student-profile-print-section">
            <h4>Student behaviour history</h4>
            <ul>{behaviourHistory.map((record) => (
              <li key={record.id}>
                {record.incidentDate} Â· {record.category.replaceAll("_", " ")} Â· {record.severity.replaceAll("_", " ")} Â· {record.details} Â· Action: {record.actionTaken.replaceAll("_", " ")}
              </li>
            ))}</ul>
          </section>
        )}
      </div>
      <div className="student-profile-print-only">
        <StudentProfilePrintout id={`student-profile-print-document-${studentPublicId}`} schoolName={schoolName} schoolMotto={schoolMotto} schoolLogoUrl={schoolLogoUrl} schoolAddress={schoolAddress} schoolPhone={schoolPhone} schoolEmail={schoolEmail} studentName={studentName} admissionNumber={admissionNumber} photoUrl={photoUrl} sections={printSections} />
      </div>
      <div
        role="tablist"
        aria-label="Student information sections"
        className="student-profile-print-ui flex gap-2 overflow-x-auto border-b border-slate-200 pb-2"
      >
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            id={`${id}-${tab.id}-tab`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`${id}-${tab.id}-panel`}
            onClick={() => setActiveTab(tab.id)}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition ${
              activeTab === tab.id
                ? "bg-violet-100 text-violet-900"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <section
        id={`${id}-${activeTab}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${activeTab}-tab`}
        className="student-profile-print-ui min-h-44"
      >
        {activeTab === "fees" ? (
          !feeHistory ? (
            feeHistoryError ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                <p>Fee history could not be loaded.</p>
                <button type="button" onClick={() => setFeeHistoryError(false)} className="mt-2 font-semibold underline underline-offset-2">
                  Try again
                </button>
              </div>
            ) : (
              <p role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
                Loading fee history…
              </p>
            )
          ) : feeInvoices.length > 0 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  {feeInvoices.length} invoice{feeInvoices.length === 1 ? "" : "s"} · {feePayments.length} receipt{feePayments.length === 1 ? "" : "s"}
                </p>
                <Link
                  href={`/admin/fees/invoices/statement?studentId=${feeHistory.studentId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50"
                >
                  Print fee statement
                </Link>
              </div>
              {feeInvoices.map((invoice) => {
                const receipts = feePayments.filter((payment) => payment.invoicePublicId === invoice.publicId);
                return (
                  <article key={invoice.publicId} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="font-semibold text-slate-900">{invoice.invoiceNumber} · {invoice.feeTypeName}</h4>
                        <p className="mt-1 text-sm text-slate-500">
                          {invoice.academicYearName}{invoice.termName ? ` · ${invoice.termName}` : ""} · Due {invoice.dueDate}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${invoice.status === "paid" ? "bg-emerald-50 text-emerald-800" : invoice.status === "partial" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
                        {invoice.status}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-slate-700">
                        Amount: <strong>{invoice.currency} {invoice.amount}</strong>
                        {Number(invoice.discountAmount) > 0 && ` · Discount: ${invoice.currency} ${invoice.discountAmount}`}
                      </p>
                      <Link
                        href={`/admin/fees/invoices/print?invoiceId=${encodeURIComponent(invoice.publicId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-violet-800 underline underline-offset-2"
                      >
                        Open invoice
                      </Link>
                    </div>
                    {receipts.length > 0 && (
                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Receipts</h5>
                        <ul className="mt-2 space-y-3">
                          {receipts.map((payment) => (
                            <li key={payment.publicId} className="rounded-lg bg-slate-50 p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <Link href={`/admin/fees/receipt/${encodeURIComponent(payment.publicId)}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-violet-800 underline underline-offset-2">
                                    {payment.receiptNumber}
                                  </Link>
                                  <p className="mt-1 text-xs capitalize text-slate-500">
                                    {payment.paidAt.slice(0, 10)} · {payment.paymentMethod.replaceAll("_", " ")}
                                  </p>
                                </div>
                                <span className="text-sm font-semibold text-slate-800">{invoice.currency} {payment.amount}</span>
                              </div>
                              {(payment.reference || payment.notes || Number(payment.fineAmount) > 0 || Number(payment.reversedAmount) > 0) && (
                                <dl className="mt-3 grid gap-x-4 gap-y-2 border-t border-slate-200 pt-2 text-xs sm:grid-cols-2">
                                  {payment.reference && <div><dt className="font-semibold text-slate-500">Reference</dt><dd className="mt-0.5 break-words text-slate-700">{payment.reference}</dd></div>}
                                  {payment.notes && <div><dt className="font-semibold text-slate-500">Notes</dt><dd className="mt-0.5 break-words text-slate-700">{payment.notes}</dd></div>}
                                  {Number(payment.fineAmount) > 0 && <div><dt className="font-semibold text-slate-500">Fine included</dt><dd className="mt-0.5 text-slate-700">{invoice.currency} {payment.fineAmount}</dd></div>}
                                  {Number(payment.reversedAmount) > 0 && <div><dt className="font-semibold text-slate-500">Reversed / refunded</dt><dd className="mt-0.5 text-slate-700">{invoice.currency} {payment.reversedAmount}</dd></div>}
                                </dl>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              {activeTabDetails?.emptyMessage}
            </p>
          )
        ) : activeTab === "exams" ? (
          examHistory.length > 0 ? (
            <div className="space-y-3">
              {examHistory.map((exam) => (
                <article key={`${exam.examId}-${exam.enrollmentId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <div>
                    <h4 className="font-semibold text-slate-900">{exam.examName}</h4>
                    <p className="mt-1 text-sm text-slate-500">{exam.termName ?? exam.yearName} · Published</p>
                  </div>
                  {exam.href && <Link href={exam.href} className="rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">Open report card</Link>}
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              {activeTabDetails?.emptyMessage}
            </p>
          )
        ) : activeTab === "library" ? (
          <LibraryLoanHistory loans={libraryHistory} />
        ) : activeTab === "behaviour" ? (
          behaviourHistory.length > 0 ? (
            <div className="space-y-3">
              {behaviourHistory.map((record) => (
                <article key={record.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold capitalize text-slate-900">{record.category.replaceAll("_", " ")}</h4>
                      <p className="mt-1 text-xs text-slate-500">{record.incidentDate} Â· Recorded by {record.recordedByName}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${record.severity === "positive" ? "bg-emerald-50 text-emerald-800" : record.severity === "serious" ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-800"}`}>
                      {record.severity}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{record.details}</p>
                  <dl className="mt-3 grid gap-3 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Action taken</dt>
                      <dd className="mt-1 capitalize text-slate-800">{record.actionTaken.replaceAll("_", " ")}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Follow-up date</dt>
                      <dd className="mt-1 text-slate-800">{record.followUpDate ?? "No follow-up scheduled"}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              {activeTabDetails?.emptyMessage}
            </p>
          )
        ) : activeTab === "dormitory" ? (
          dormitoryAssignment ? (
            <dl className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Dormitory</dt><dd className="mt-1 text-sm font-medium text-slate-900">{dormitoryAssignment.dormitoryName}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Room</dt><dd className="mt-1 text-sm font-medium text-slate-900">{dormitoryAssignment.roomNumber}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assigned</dt><dd className="mt-1 text-sm font-medium text-slate-900">{dormitoryAssignment.assignedAt}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</dt><dd className="mt-1 text-sm font-medium text-emerald-700">Boarding</dd></div>
            </dl>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">{dormitoryName ? `Dormitory: ${dormitoryName}${dormitoryRoom ? ` · Room ${dormitoryRoom}` : ""} (manual profile detail)` : activeTabDetails?.emptyMessage}</p>
          )
        ) : visibleFields.length > 0 ? (
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {visibleFields.map((field) => (
              <div key={field.label} className="min-w-0 border-b border-slate-100 pb-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {field.label}
                </p>
                <p className="mt-1 break-words text-sm text-slate-900">
                  {field.href && field.value ? (
                    <a href={field.href} className="font-medium text-violet-800 underline">
                      {field.value}
                    </a>
                  ) : (
                    field.value || "Not provided"
                  )}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            {activeTabDetails?.emptyMessage}
          </p>
        )}
      </section>
    </div>
  );
}
