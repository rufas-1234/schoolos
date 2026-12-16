export type TeacherExamAssessment = {
  examId: number;
  examName: string;
  examTypeName: string | null;
  examStatus: string;
  yearName: string;
  classLevelId: number;
  className: string;
  sectionIds: number[];
  sectionNames: string[];
  subjectName: string;
  assessmentStatus: string;
};

export type TeacherExamAssessmentFilters = {
  examTitleId: string;
  status: "" | "open" | "published";
  sectionId: number | null;
  classLevelId: number | null;
  search: string;
};

export type TeacherMarkAttendanceRow = {
  examSubjectId: number;
  sectionId: number;
  attendanceStatus: string | null;
  isCompulsory: boolean;
  electiveSelectionStatus: string | null;
};

export type TeacherMarkEntryRow = TeacherMarkAttendanceRow & {
  attendanceNote: string | null;
  marks: number | string | null;
};

export function matchesTeacherSearch(searchableText: string, search: string): boolean {
  const searchWords = search.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (searchWords.length === 0) return true;
  const searchableWords = new Set(
    searchableText.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [],
  );
  return searchWords.every((word) => searchableWords.has(word));
}

export function countTeacherMissingMarks(
  assessmentId: number,
  sectionIds: number[] | null | undefined,
  rows: TeacherMarkEntryRow[],
): number {
  if (sectionIds === undefined) return 0;
  return rows.filter((row) =>
    row.examSubjectId === assessmentId &&
    (sectionIds === null || sectionIds.includes(row.sectionId)) &&
    (row.isCompulsory || row.electiveSelectionStatus === "selected") &&
    row.marks === null &&
    !((row.attendanceStatus === "x" || row.attendanceStatus === "y") && row.attendanceNote?.trim()),
  ).length;
}

export function getTeacherMarkAttendanceState(
  assessmentId: number,
  sectionIds: number[] | null | undefined,
  rows: TeacherMarkAttendanceRow[],
): { hasRoster: boolean; attendanceComplete: boolean } {
  const roster = sectionIds === undefined ? [] : rows.filter((row) =>
    row.examSubjectId === assessmentId &&
    (row.isCompulsory || row.electiveSelectionStatus === "selected") &&
    (sectionIds === null || sectionIds.includes(row.sectionId)),
  );
  return {
    hasRoster: roster.length > 0,
    attendanceComplete: roster.length > 0 && roster.every((row) => row.attendanceStatus !== null),
  };
}

export function matchesTeacherExamAssessment(
  assessment: TeacherExamAssessment,
  filters: TeacherExamAssessmentFilters,
): boolean {
  return (!filters.examTitleId || String(assessment.examId) === filters.examTitleId) &&
    (!filters.status || assessment.examStatus === filters.status) &&
    (filters.sectionId === null || assessment.sectionIds.includes(filters.sectionId)) &&
    (filters.classLevelId === null || assessment.classLevelId === filters.classLevelId) &&
    matchesTeacherSearch(
      `${assessment.examName} ${assessment.examTypeName ?? ""} ${assessment.yearName} class ${assessment.className} section ${assessment.sectionNames.join(" ")} ${assessment.subjectName} ${assessment.assessmentStatus}`,
      filters.search,
    );
}
