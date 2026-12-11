export type TeacherMarkAssessmentOption = {
  assessmentId: number;
  examId: number;
  examName: string;
  examDate: string;
  classLevelId: number;
  className: string;
  sections: Array<{ id: number; name: string }>;
  subjectName: string;
  hasRoster: boolean;
  attendanceComplete: boolean;
};

export type TeacherMarkAssessmentFilters = {
  search: string;
  examId: string;
  classLevelId: string;
  sectionId: string;
  sortBy: "exam" | "class" | "section";
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function getFilteredTeacherMarkAssessments(
  assessments: TeacherMarkAssessmentOption[],
  filters: TeacherMarkAssessmentFilters,
): TeacherMarkAssessmentOption[] {
  const search = filters.search.trim().toLocaleLowerCase();
  const filtered = assessments.filter((assessment) => {
    if (filters.examId && String(assessment.examId) !== filters.examId) return false;
    if (filters.classLevelId && String(assessment.classLevelId) !== filters.classLevelId) return false;
    if (filters.sectionId && !assessment.sections.some((section) => String(section.id) === filters.sectionId)) return false;
    if (!search) return true;

    const searchableText = [
      assessment.examName,
      assessment.examDate,
      assessment.className,
      assessment.subjectName,
      ...assessment.sections.map((section) => section.name),
    ].join(" ").toLocaleLowerCase();
    return searchableText.includes(search);
  });

  return filtered.sort((first, second) => {
    const compareExam = () => (
      collator.compare(first.examName, second.examName) ||
      collator.compare(first.examDate, second.examDate)
    );
    const compareClass = () => collator.compare(first.className, second.className);
    const compareSection = () => collator.compare(
      first.sections.map((section) => section.name).join(", "),
      second.sections.map((section) => section.name).join(", "),
    );

    const primaryComparison = filters.sortBy === "class"
      ? compareClass() || compareSection() || compareExam()
      : filters.sortBy === "section"
        ? compareSection() || compareClass() || compareExam()
        : compareExam() || compareClass() || compareSection();

    return primaryComparison || collator.compare(first.subjectName, second.subjectName);
  });
}
