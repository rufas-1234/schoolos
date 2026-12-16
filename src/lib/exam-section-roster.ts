export function filterExamRosterBySection<T extends { sectionId: number }>(
  roster: T[],
  sectionId: number,
): T[] {
  return roster.filter((student) => student.sectionId === sectionId);
}
