export type RankedWorkspaceSearchResult = {
  id: string;
  title: string;
  description: string;
  href: string;
  openInNewTab?: boolean;
  category: string;
  searchTerms?: string[];
};

export function examinationWorkspacePageResults(canApprove: boolean, canPublish: boolean): Array<
  Omit<RankedWorkspaceSearchResult, "category"> & { category: "Pages" }
> {
  const results: Array<Omit<RankedWorkspaceSearchResult, "category"> & { category: "Pages" }> = [];
  if (canApprove) {
    results.push({
      id: "exam-approvals",
      title: "Exam approvals",
      description: "Review submitted marks for classes you are appointed to or authorized to review",
      href: "/admin/examinations/approval",
      category: "Pages",
      searchTerms: ["approve marks", "marks approval"],
    });
  }
  if (canPublish) {
    results.push({
      id: "exam-publication",
      title: "Exam publication",
      description: "Publish approved class examination results",
      href: "/admin/examinations/publication",
      category: "Pages",
      searchTerms: ["publish marks", "publish results"],
    });
  }
  return results;
}

export function feePaymentWorkspaceResult(payment: {
  publicId: string;
  receiptNumber: string;
  studentName: string;
  invoiceNumber: string;
  admissionNumber?: string | null;
  amount?: string;
  fineAmount?: string;
  currency?: string;
  paymentMethod?: string;
  reference?: string | null;
  notes?: string | null;
  paidAt?: string;
}): Omit<RankedWorkspaceSearchResult, "category"> & { category: "Fees" } {
  return {
    id: `fee-payment-${payment.publicId}`,
    title: payment.receiptNumber,
    description: [
      `Fee receipt · ${payment.studentName}`,
      payment.admissionNumber,
      payment.invoiceNumber,
      payment.amount && payment.currency ? `${payment.currency} ${payment.amount}` : null,
      Number(payment.fineAmount) > 0 && payment.currency ? `Fine ${payment.currency} ${payment.fineAmount}` : null,
      payment.paymentMethod?.replaceAll("_", " "),
      payment.reference,
      payment.notes,
      payment.paidAt,
    ].filter(Boolean).join(" · "),
    href: `/admin/fees/receipt/${encodeURIComponent(payment.publicId)}`,
    openInNewTab: true,
    category: "Fees",
    searchTerms: [
      payment.studentName,
      payment.admissionNumber ?? "",
      payment.receiptNumber,
      payment.invoiceNumber,
      payment.paymentMethod ?? "",
      payment.reference ?? "",
      payment.notes ?? "",
    ],
  };
}

export function studentIdWorkspaceResult(student: {
  publicId: string;
  firstName: string;
  lastName: string;
  admissionNumber: string | null;
}): Omit<RankedWorkspaceSearchResult, "category"> & { category: "Students" } {
  const studentName = `${student.firstName} ${student.lastName}`;
  return {
    id: `student-id-${student.publicId}`,
    title: `Print student ID: ${studentName}`,
    description: `Student ID card: ${student.admissionNumber ?? "Student record"}`,
    href: `/admin/students/ids?search=${encodeURIComponent(student.admissionNumber || studentName)}`,
    category: "Students",
    searchTerms: [studentName, student.admissionNumber ?? "", "ID card", "student ID", "print ID"],
  };
}

export function teacherClassStudentWorkspaceResult(student: {
  publicId: string;
  firstName: string;
  lastName: string;
  admissionNumber: string | null;
  classSectionId: number;
  className: string;
  sectionName: string;
  academicYearName: string;
}): Omit<RankedWorkspaceSearchResult, "category"> & { category: "Academics" } {
  const studentName = `${student.firstName} ${student.lastName}`;
  return {
    id: `teacher-class-student-${student.publicId}`,
    title: studentName,
    description: [
      `Assigned student · ${student.className} · ${student.sectionName}`,
      student.academicYearName,
      student.admissionNumber,
    ].filter(Boolean).join(" · "),
    href: `/portal/teacher?section=classes&classSectionId=${student.classSectionId}`,
    category: "Academics",
    searchTerms: [
      studentName,
      student.admissionNumber ?? "",
      student.className,
      student.sectionName,
      student.academicYearName,
      "my classes students roster",
    ],
  };
}

export function studentCertificateWorkspaceResult(certificate: {
  publicId: string;
  certificateNumber: string;
  category: string;
  title: string;
  issuedAt: string;
  academicYearId: number;
  academicYearName: string;
  firstName: string;
  lastName: string;
  admissionNumber: string | null;
}): Omit<RankedWorkspaceSearchResult, "category"> & { category: "Academics" } {
  const studentName = `${certificate.firstName} ${certificate.lastName}`;
  return {
    id: `student-certificate-${certificate.publicId}`,
    title: `${certificate.title} · ${studentName}`,
    description: [
      certificate.category,
      certificate.certificateNumber,
      certificate.admissionNumber,
      certificate.academicYearName,
      certificate.issuedAt,
    ].filter(Boolean).join(" · "),
    href: `/admin/academics/certificates/${encodeURIComponent(certificate.publicId)}/print?academicYearId=${certificate.academicYearId}`,
    category: "Academics",
    searchTerms: [
      studentName,
      certificate.admissionNumber ?? "",
      certificate.category,
      certificate.title,
      certificate.certificateNumber,
      certificate.academicYearName,
      "certificate award print",
    ],
  };
}

function normalize(value: string): string {
  return value.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ");
}

function editDistance(first: string, second: string): number {
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index);
  for (let firstIndex = 1; firstIndex <= first.length; firstIndex += 1) {
    const current = [firstIndex];
    for (let secondIndex = 1; secondIndex <= second.length; secondIndex += 1) {
      current[secondIndex] = Math.min(
        current[secondIndex - 1] + 1,
        previous[secondIndex] + 1,
        previous[secondIndex - 1] + (first[firstIndex - 1] === second[secondIndex - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[second.length];
}

function termScore(queryTerm: string, candidate: string): number {
  if (candidate === queryTerm) return 1;
  if (candidate.startsWith(queryTerm) || queryTerm.startsWith(candidate)) return 0.88;
  if (candidate.includes(queryTerm) || queryTerm.includes(candidate)) return 0.82;
  if (Math.min(queryTerm.length, candidate.length) < 3) return 0;
  return 1 - editDistance(queryTerm, candidate) / Math.max(queryTerm.length, candidate.length);
}

export function getFuzzySearchNgrams(queryTerms: string[]): string[] {
  const grams = new Set<string>();
  for (const token of queryTerms.slice(0, 8)) {
    if (token.length < 3) continue;
    const pairCount = token.length - 1;
    const step = Math.max(1, Math.ceil(pairCount / 8));
    for (let index = 0; index < pairCount && grams.size < 64; index += step) {
      grams.add(token.slice(index, index + 2));
    }
  }
  return [...grams];
}

function resultScore(query: string, result: RankedWorkspaceSearchResult): number {
  const normalizedQuery = normalize(query).trim();
  const content = normalize(`${result.title} ${result.description} ${(result.searchTerms ?? []).join(" ")}`);
  if (!normalizedQuery || !content) return 0;
  if (content.includes(normalizedQuery)) return 1;

  const queryTerms = normalizedQuery.split(/\s+/).filter(Boolean);
  const contentTerms = content.split(/\s+/).filter(Boolean);
  if (!queryTerms.length || !contentTerms.length) return 0;
  const scores = queryTerms.map((queryTerm) =>
    Math.max(...contentTerms.map((candidate) => termScore(queryTerm, candidate))),
  );
  if (scores.some((score) => score < 0.62)) return 0;
  return scores.reduce((total, score) => total + score, 0) / scores.length;
}

function categoryPriority(category: string): number {
  switch (category) {
    case "Students":
      return 4;
    case "Staff":
      return 3;
    case "Pages":
    case "Academics":
    case "Examinations":
      return 2;
    case "Users":
      return 0;
    default:
      return 1;
  }
}

export function rankWorkspaceSearchResults<T extends RankedWorkspaceSearchResult>(
  query: string,
  results: T[],
  limit = 20,
): T[] {
  return results
    .map((result, index) => ({ result, index, score: resultScore(query, result) }))
    .filter((entry) => entry.score >= 0.62)
    .sort((first, second) =>
      second.score - first.score ||
      categoryPriority(second.result.category) - categoryPriority(first.result.category) ||
      first.index - second.index
    )
    .slice(0, limit)
    .map(({ result }) => result);
}
