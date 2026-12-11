import type { GradeBand } from "./examination-policy";

export function resolveSubjectPerformanceRemark(
  customRemark: string | null | undefined,
  grade: GradeBand | null | undefined,
): string | null {
  const custom = customRemark?.trim();
  if (custom) return custom;
  if (!grade) return null;
  return grade.performanceRemark.trim() || grade.description || grade.grade;
}

export function resolveExamReportRemark(
  customRemark: string | null | undefined,
  grade: GradeBand | null,
): string | null {
  const custom = customRemark?.trim();
  if (custom) return custom;
  if (!grade) return null;
  return grade.performanceRemark.trim() || grade.description || grade.grade;
}
