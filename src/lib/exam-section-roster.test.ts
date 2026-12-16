import { describe, expect, it } from "vitest";
import { filterExamRosterBySection } from "./exam-section-roster";

describe("filterExamRosterBySection", () => {
  it("returns only students assigned to the selected section", () => {
    const roster = [
      { enrollmentId: 1, sectionId: 10, sectionName: "A" },
      { enrollmentId: 2, sectionId: 10, sectionName: "A" },
      { enrollmentId: 3, sectionId: 11, sectionName: "B" },
    ];

    expect(filterExamRosterBySection(roster, 10)).toEqual(roster.slice(0, 2));
    expect(filterExamRosterBySection(roster, 11)).toEqual([roster[2]]);
    expect(filterExamRosterBySection(roster, 99)).toEqual([]);
  });
});
