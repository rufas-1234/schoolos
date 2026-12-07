import { DateInput } from "@/components/ui/date-input";
import Link from "next/link";
import { and, asc, count, desc, eq, gte, like, lt, lte, or, sql } from "drizzle-orm";
import { PrintButton } from "@/components/print-button";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { db } from "@/db";
import {
  libraryBooks,
  libraryCategories,
  libraryLoans,
  libraryMembers,
  librarySubjects,
  schoolBranches,
  staffMembers,
  students,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { formatCalendarDateLabel } from "@/lib/school-date";

const reportTypes = ["circulation", "inventory", "members"] as const;
type ReportType = (typeof reportTypes)[number];
type ReportRow = { key: string; cells: (string | number)[] };

const reportTitles: Record<ReportType, string> = {
  circulation: "Circulation report",
  inventory: "Inventory report",
  members: "Member report",
};

function validDate(value: string | undefined, fallback: string) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`))
    ? value
    : fallback;
}

function todayInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export default async function LibraryReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    q?: string;
    status?: string;
    from?: string;
    to?: string;
    branchId?: string;
    categoryId?: string;
  }>;
}) {
  const context = await requireSchoolPermission("library.manage");
  const params = await searchParams;
  const reportType: ReportType = reportTypes.includes(params.type as ReportType) ? params.type as ReportType : "circulation";
  const query = (params.q ?? "").trim().slice(0, 100);
  const today = todayInTimezone(context.schoolTimezone);
  const from = validDate(params.from, `${today.slice(0, 7)}-01`);
  const to = validDate(params.to, today) < from ? today : validDate(params.to, today);
  const branchId = params.branchId && /^\d+$/.test(params.branchId) ? Number(params.branchId) : undefined;
  const categoryId = params.categoryId && /^\d+$/.test(params.categoryId) ? Number(params.categoryId) : undefined;
  const branches = await db.select({ id: schoolBranches.id, name: schoolBranches.name }).from(schoolBranches).where(and(
    eq(schoolBranches.schoolId, context.schoolId),
    eq(schoolBranches.status, "active"),
  )).orderBy(asc(schoolBranches.name)).limit(300);
  const categories = await db.select({ id: libraryCategories.id, name: libraryCategories.name }).from(libraryCategories).where(and(
    eq(libraryCategories.schoolId, context.schoolId),
    eq(libraryCategories.status, "active"),
  )).orderBy(asc(libraryCategories.name)).limit(500);
  const branchNames = new Map(branches.map((branch) => [branch.id, branch.name]));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  let headers: string[] = [];
  let rows: ReportRow[] = [];
  let summaries: { label: string; value: number }[] = [];
  let scope = "";

  if (reportType === "circulation") {
    const status = ["active", "returned", "overdue"].includes(params.status ?? "") ? params.status! : "all";
    const search = query ? or(
      like(libraryBooks.title, `%${query}%`),
      like(libraryBooks.bookNumber, `%${query}%`),
      like(libraryMembers.memberNumber, `%${query}%`),
      like(libraryMembers.memberName, `%${query}%`),
      sql`concat(${students.firstName}, ' ', ${students.lastName}) like ${`%${query}%`}`,
      sql`concat(${staffMembers.firstName}, ' ', ${staffMembers.lastName}) like ${`%${query}%`}`,
    ) : undefined;
    const statusCondition = status === "overdue"
      ? and(eq(libraryLoans.status, "active"), lt(libraryLoans.dueDate, today))
      : status === "active" || status === "returned"
        ? eq(libraryLoans.status, status)
        : undefined;
    const loans = await db.select({
      id: libraryLoans.id,
      title: libraryBooks.title,
      bookNumber: libraryBooks.bookNumber,
      memberName: sql<string>`coalesce(concat(${students.firstName}, ' ', ${students.lastName}), concat(${staffMembers.firstName}, ' ', ${staffMembers.lastName}), ${libraryMembers.memberName}, 'Unknown member')`,
      memberNumber: libraryMembers.memberNumber,
      memberType: libraryMembers.memberType,
      issuedAt: libraryLoans.issuedAt,
      dueDate: libraryLoans.dueDate,
      returnedAt: libraryLoans.returnedAt,
      status: libraryLoans.status,
      bookBranchId: libraryBooks.branchId,
    }).from(libraryLoans)
      .innerJoin(libraryBooks, and(
        eq(libraryBooks.id, libraryLoans.bookId),
        eq(libraryBooks.schoolId, context.schoolId),
      ))
      .leftJoin(libraryMembers, and(
        eq(libraryMembers.id, libraryLoans.memberId),
        eq(libraryMembers.schoolId, context.schoolId),
      ))
      .leftJoin(students, and(
        eq(students.id, libraryLoans.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .leftJoin(staffMembers, and(
        eq(staffMembers.id, libraryMembers.staffMemberId),
        eq(staffMembers.schoolId, context.schoolId),
      ))
      .where(and(
        eq(libraryLoans.schoolId, context.schoolId),
        gte(libraryLoans.issuedAt, from),
        lte(libraryLoans.issuedAt, to),
        statusCondition,
        branchId ? eq(libraryBooks.branchId, branchId) : undefined,
        search,
      )).orderBy(desc(libraryLoans.issuedAt), asc(libraryBooks.title)).limit(3000);
    const overdue = loans.filter((loan) => loan.status === "active" && loan.dueDate < today).length;
    const active = loans.filter((loan) => loan.status === "active").length;
    const returned = loans.filter((loan) => loan.status === "returned").length;
    headers = ["Book", "Book ID", "Member", "Member ID", "Type", "Branch", "Issued", "Due", "Returned", "Status"];
    rows = loans.map((loan) => ({
      key: String(loan.id),
      cells: [
        loan.title,
        loan.bookNumber ?? "—",
        loan.memberName,
        loan.memberNumber ?? "—",
        loan.memberType ?? (loan.memberNumber ? "Borrower" : "—"),
        loan.bookBranchId ? branchNames.get(loan.bookBranchId) ?? "Branch" : "All branches",
        formatCalendarDateLabel(loan.issuedAt),
        formatCalendarDateLabel(loan.dueDate),
        loan.returnedAt ? formatCalendarDateLabel(loan.returnedAt) : "—",
        loan.status === "active" && loan.dueDate < today ? "Overdue" : loan.status,
      ],
    }));
    summaries = [
      { label: "Matching loans", value: loans.length },
      { label: "Currently on loan", value: active },
      { label: "Overdue", value: overdue },
      { label: "Returned", value: returned },
    ];
    scope = `Issued ${formatCalendarDateLabel(from)} to ${formatCalendarDateLabel(to)} · ${status === "overdue" ? "Overdue only" : status === "all" ? "All statuses" : status}`;
  } else if (reportType === "inventory") {
    const status = ["active", "archived"].includes(params.status ?? "") ? params.status! : "active";
    const search = query ? or(
      like(libraryBooks.title, `%${query}%`),
      like(libraryBooks.author, `%${query}%`),
      like(libraryBooks.bookNumber, `%${query}%`),
      like(libraryBooks.isbn, `%${query}%`),
      like(libraryCategories.name, `%${query}%`),
      like(librarySubjects.name, `%${query}%`),
    ) : undefined;
    const books = await db.select({
      id: libraryBooks.id,
      title: libraryBooks.title,
      author: libraryBooks.author,
      bookNumber: libraryBooks.bookNumber,
      isbn: libraryBooks.isbn,
      categoryName: libraryCategories.name,
      subjectName: librarySubjects.name,
      branchId: libraryBooks.branchId,
      shelfLocation: libraryBooks.shelfLocation,
      totalCopies: libraryBooks.totalCopies,
      availableCopies: libraryBooks.availableCopies,
      status: libraryBooks.status,
    }).from(libraryBooks)
      .leftJoin(libraryCategories, and(
        eq(libraryCategories.id, libraryBooks.categoryId),
        eq(libraryCategories.schoolId, context.schoolId),
      ))
      .leftJoin(librarySubjects, and(
        eq(librarySubjects.id, libraryBooks.subjectId),
        eq(librarySubjects.schoolId, context.schoolId),
      ))
      .where(and(
        eq(libraryBooks.schoolId, context.schoolId),
        status === "active" ? eq(libraryBooks.status, "active") : eq(libraryBooks.status, "archived"),
        branchId ? eq(libraryBooks.branchId, branchId) : undefined,
        categoryId ? eq(libraryBooks.categoryId, categoryId) : undefined,
        search,
      )).orderBy(asc(libraryBooks.title)).limit(3000);
    headers = ["Book", "Author", "Book ID / ISBN", "Category", "Subject", "Branch / shelf", "Copies", "Available", "Status"];
    rows = books.map((book) => ({
      key: String(book.id),
      cells: [
        book.title,
        book.author,
        [book.bookNumber, book.isbn].filter(Boolean).join(" / ") || "—",
        book.categoryName ?? "Uncategorized",
        book.subjectName ?? "Unassigned",
        `${book.branchId ? branchNames.get(book.branchId) ?? "Branch" : "All branches"} / ${book.shelfLocation ?? "—"}`,
        book.totalCopies,
        book.availableCopies,
        book.status,
      ],
    }));
    summaries = [
      { label: "Catalog titles", value: books.length },
      { label: "Total copies", value: books.reduce((total, book) => total + book.totalCopies, 0) },
      { label: "Available copies", value: books.reduce((total, book) => total + book.availableCopies, 0) },
      { label: "Out of stock", value: books.filter((book) => book.availableCopies === 0 && book.status === "active").length },
    ];
    scope = `${status === "active" ? "Active titles" : "Archived titles"}${categoryId ? ` · ${categoryNames.get(categoryId) ?? "Selected category"}` : " · All categories"}`;
  } else {
    const status = ["active", "inactive"].includes(params.status ?? "") ? params.status! : "all";
    const search = query ? or(
      like(libraryMembers.memberNumber, `%${query}%`),
      like(libraryMembers.memberName, `%${query}%`),
      sql`concat(${students.firstName}, ' ', ${students.lastName}) like ${`%${query}%`}`,
      sql`concat(${staffMembers.firstName}, ' ', ${staffMembers.lastName}) like ${`%${query}%`}`,
      like(students.admissionNumber, `%${query}%`),
      like(staffMembers.employeeCode, `%${query}%`),
    ) : undefined;
    const memberConditions = and(
      eq(libraryMembers.schoolId, context.schoolId),
      status === "all" ? undefined : eq(libraryMembers.status, status),
      branchId ? eq(libraryMembers.branchId, branchId) : undefined,
      search,
    );
    const [members, loanCounts] = await Promise.all([
      db.select({
        id: libraryMembers.id,
        memberNumber: libraryMembers.memberNumber,
        memberType: libraryMembers.memberType,
        memberName: sql<string>`coalesce(concat(${students.firstName}, ' ', ${students.lastName}), concat(${staffMembers.firstName}, ' ', ${staffMembers.lastName}), ${libraryMembers.memberName}, 'Community member')`,
        admissionNumber: students.admissionNumber,
        employeeCode: staffMembers.employeeCode,
        branchId: libraryMembers.branchId,
        status: libraryMembers.status,
      }).from(libraryMembers)
        .leftJoin(students, and(eq(students.id, libraryMembers.studentId), eq(students.schoolId, context.schoolId)))
        .leftJoin(staffMembers, and(eq(staffMembers.id, libraryMembers.staffMemberId), eq(staffMembers.schoolId, context.schoolId)))
        .where(memberConditions).orderBy(asc(libraryMembers.memberNumber)).limit(3000),
      db.select({ memberId: libraryLoans.memberId, value: count() }).from(libraryLoans).where(and(
        eq(libraryLoans.schoolId, context.schoolId),
        eq(libraryLoans.status, "active"),
      )).groupBy(libraryLoans.memberId),
    ]);
    const activeLoansByMember = new Map(loanCounts.map((row) => [row.memberId, Number(row.value)]));
    headers = ["Member", "Member ID", "Type", "Admission / staff ID", "Branch", "Active loans", "Status"];
    rows = members.map((member) => ({
      key: String(member.id),
      cells: [
        member.memberName,
        member.memberNumber,
        member.memberType,
        member.admissionNumber ?? member.employeeCode ?? "—",
        member.branchId ? branchNames.get(member.branchId) ?? "Branch" : "All branches",
        activeLoansByMember.get(member.id) ?? 0,
        member.status,
      ],
    }));
    summaries = [
      { label: "Matching members", value: members.length },
      { label: "Active members", value: members.filter((member) => member.status === "active").length },
      { label: "With current loans", value: members.filter((member) => (activeLoansByMember.get(member.id) ?? 0) > 0).length },
      { label: "Books currently borrowed", value: members.reduce((total, member) => total + (activeLoansByMember.get(member.id) ?? 0), 0) },
    ];
    scope = `${status === "all" ? "All membership statuses" : `${status[0].toUpperCase()}${status.slice(1)} members`}${branchId ? ` · ${branchNames.get(branchId) ?? "Selected branch"}` : " · All branches"}`;
  }

  return (
    <main className="min-w-0 space-y-6 p-4 sm:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-violet-700">Library operations</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Library reports</h1>
        </div>
        <PrintButton label="Print report" targetId="library-report-print" pageOrientation="landscape" />
      </header>

      <SmartFilterForm action="/admin/library/reports" method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-6 sm:items-end print:hidden">
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Report type
          <select name="type" defaultValue={reportType} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal">
            <option value="circulation">Circulation report</option>
            <option value="inventory">Inventory report</option>
            <option value="members">Member report</option>
          </select>
        </label>
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Search
          <input type="search" name="q" defaultValue={query} placeholder="Title, member, or ID" className="h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
        </label>
        {reportType === "circulation" && <>
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">Issued from
            <DateInput name="from" defaultValue={from} className="h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">Issued to
            <DateInput name="to" defaultValue={to} className="h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
          </label>
        </>}
        {reportType !== "inventory" && <label className="block space-y-1.5 text-sm font-medium text-slate-700">Status
          <select name="status" defaultValue={params.status ?? "all"} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal">
            {reportType === "circulation" ? <>
              <option value="all">All statuses</option><option value="active">Currently on loan</option><option value="overdue">Overdue</option><option value="returned">Returned</option>
            </> : <><option value="all">All statuses</option><option value="active">Active members</option><option value="inactive">Inactive members</option></>}
          </select>
        </label>}
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Branch
          <select name="branchId" defaultValue={branchId ?? ""} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal">
            <option value="">All branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
        {reportType === "inventory" && <>
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">Status
            <select name="status" defaultValue={params.status ?? "active"} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal"><option value="active">Active titles</option><option value="archived">Archived titles</option></select>
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">Category
            <select name="categoryId" defaultValue={categoryId ?? ""} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal"><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          </label>
        </>}
        <button className="h-11 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white">Apply filters</button>
      </SmartFilterForm>

      <article id="library-report-print" className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 print:overflow-visible print:rounded-none print:border-0 print:p-0">
        <header className="border-b border-slate-200 pb-4">
          <p className="text-xs font-semibold tracking-wide text-violet-800">Library · {context.schoolName}</p>
          <h2 className="mt-1 text-2xl font-bold text-slate-950">{reportTitles[reportType]}</h2>
          <p className="mt-1 text-sm text-slate-600">{scope}{query ? ` · Search: ${query}` : ""}</p>
          <p className="mt-1 text-xs text-slate-500">Generated {formatCalendarDateLabel(today)}</p>
        </header>
        <section aria-label="Report summary" className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          {summaries.map((summary) => <div key={summary.label} className="rounded-lg bg-slate-50 p-3 print:border print:border-slate-200 print:bg-white">
            <p className="text-xs text-slate-600">{summary.label}</p><p className="mt-1 text-xl font-bold text-slate-950">{summary.value}</p>
          </div>)}
        </section>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs print:min-w-0 print:table-fixed">
            <thead className="bg-slate-100 text-slate-700"><tr>{headers.map((header) => <th key={header} className="border border-slate-300 px-2 py-2 font-semibold">{header}</th>)}</tr></thead>
            <tbody>
              {rows.map((row) => <tr key={row.key}>{row.cells.map((cell, index) => <td key={`${row.key}-${index}`} className="border border-slate-200 px-2 py-2 align-top">{cell}</td>)}</tr>)}
              {rows.length === 0 && <tr><td colSpan={headers.length} className="border border-slate-200 px-3 py-10 text-center text-slate-500">No records match the selected report filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="mt-4 border-t border-slate-200 pt-2 text-right text-[10px] text-slate-500">School library report · {rows.length} records</footer>
      </article>

      <Link href="/admin/library" className="inline-flex text-sm font-semibold text-violet-700 hover:text-violet-900 print:hidden">Back to library</Link>
    </main>
  );
}
