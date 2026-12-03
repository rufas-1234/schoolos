import { describe, expect, it } from "vitest";
import { getTeacherMarkAttendanceState, matchesTeacherExamAssessment } from "./teacher-portal-policy";

const assessment = {
  examId: 7,
  examName: "Term 2 Examination",
  examTypeName: "Cambridge",
  examStatus: "open",
  yearName: "2026",
  classLevelId: 12,
  className: "Year 8",
  sectionIds: [28],
  sectionNames: ["Section A"],
  subjectName: "Biology",
  assessmentStatus: "draft",
};

describe("teacher examination filters", () => {
  it("combines exam title, status, section, and class filters", () => {
    const filters = {
      examTitleId: "7",
      status: "open" as const,
      sectionId: 28,
      classLevelId: 12,
      search: "",
    };

    expect(matchesTeacherExamAssessment(assessment, filters)).toBe(true);
    expect(matchesTeacherExamAssessment(assessment, { ...filters, sectionId: 29 })).toBe(false);
    expect(matchesTeacherExamAssessment(assessment, { ...filters, classLevelId: 13 })).toBe(false);
    expect(matchesTeacherExamAssessment(assessment, { ...filters, status: "published" })).toBe(false);
    expect(matchesTeacherExamAssessment(assessment, { ...filters, examTitleId: "8" })).toBe(false);
  });

  it("includes the section and class in case-insensitive text search", () => {
    const filters = {
      examTitleId: "",
      status: "" as const,
      sectionId: null,
      classLevelId: null,
      search: "year 8 section a",
    };

    expect(matchesTeacherExamAssessment(assessment, filters)).toBe(true);
    expect(matchesTeacherExamAssessment(assessment, { ...filters, search: "section b" })).toBe(false);
  });
});

describe("teacher mark attendance readiness", () => {
  const rows = [
    { examSubjectId: 7, sectionId: 28, attendanceStatus: "present", isCompulsory: true, electiveSelectionStatus: null },
    { examSubjectId: 7, sectionId: 29, attendanceStatus: null, isCompulsory: true, electiveSelectionStatus: null },
    { examSubjectId: 7, sectionId: 28, attendanceStatus: null, isCompulsory: false, electiveSelectionStatus: "selected" },
    { examSubjectId: 7, sectionId: 28, attendanceStatus: null, isCompulsory: false, electiveSelectionStatus: "not_selected" },
    { examSubjectId: 8, sectionId: 28, attendanceStatus: null, isCompulsory: true, electiveSelectionStatus: null },
  ];

  it("checks the assigned section roster and selected optional subjects", () => {
    const recordedForSelectedRoster = rows.map((row) =>
      row.examSubjectId === 7 && (row.isCompulsory || row.electiveSelectionStatus === "selected")
        ? { ...row, attendanceStatus: "present" }
        : row,
    );
    expect(getTeacherMarkAttendanceState(7, [28], rows)).toEqual({
      hasRoster: true,
      attendanceComplete: false,
    });
    expect(getTeacherMarkAttendanceState(7, [28], recordedForSelectedRoster)).toEqual({
      hasRoster: true,
      attendanceComplete: true,
    });
    expect(getTeacherMarkAttendanceState(7, null, recordedForSelectedRoster)).toEqual({
      hasRoster: true,
      attendanceComplete: true,
    });
  });

  it("handles class-wide scopes and empty rosters", () => {
    expect(getTeacherMarkAttendanceState(7, null, rows)).toEqual({
      hasRoster: true,
      attendanceComplete: false,
    });
    expect(getTeacherMarkAttendanceState(7, [30], rows)).toEqual({
      hasRoster: false,
      attendanceComplete: false,
    });
    expect(getTeacherMarkAttendanceState(7, undefined, rows)).toEqual({
      hasRoster: false,
      attendanceComplete: false,
    });
  });
});
