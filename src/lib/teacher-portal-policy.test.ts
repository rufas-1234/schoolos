import { describe, expect, it } from "vitest";
import {
  countTeacherMissingMarks,
  getTeacherMarkAttendanceState,
  matchesTeacherExamAssessment,
} from "./teacher-portal-policy";
import { matchesSearchWords } from "./search-policy";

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

  it("finds a class and section when the search includes their field labels", () => {
    const classSectionSearch = {
      examTitleId: "",
      status: "" as const,
      sectionId: null,
      classLevelId: null,
      search: "class P7 section A",
    };
    const p7Assessment = { ...assessment, className: "P7" };
    expect(matchesTeacherExamAssessment(p7Assessment, classSectionSearch)).toBe(true);
    expect(matchesTeacherExamAssessment(
      { ...p7Assessment, sectionNames: ["Section B"] },
      classSectionSearch,
    )).toBe(false);
    expect(matchesSearchWords("Class P7 Section A", "section A class P7")).toBe(true);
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

  describe("teacher missing mark reminders", () => {
    const rows = [
      { examSubjectId: 7, enrollmentId: 1, sectionId: 28, attendanceStatus: "present", attendanceNote: null, isCompulsory: true, electiveSelectionStatus: null, marks: null },
      { examSubjectId: 7, enrollmentId: 2, sectionId: 28, attendanceStatus: "x", attendanceNote: "Misconduct", isCompulsory: true, electiveSelectionStatus: null, marks: null },
      { examSubjectId: 7, enrollmentId: 3, sectionId: 28, attendanceStatus: "present", attendanceNote: null, isCompulsory: false, electiveSelectionStatus: "not_selected", marks: null },
      { examSubjectId: 7, enrollmentId: 4, sectionId: 29, attendanceStatus: "present", attendanceNote: null, isCompulsory: true, electiveSelectionStatus: null, marks: null },
      { examSubjectId: 7, enrollmentId: 5, sectionId: 28, attendanceStatus: "present", attendanceNote: null, isCompulsory: true, electiveSelectionStatus: null, marks: "82.00" },
    ];

    it("counts only missing marks in the assigned eligible roster", () => {
      expect(countTeacherMissingMarks(7, [28], rows)).toBe(1);
      expect(countTeacherMissingMarks(7, null, rows)).toBe(2);
      expect(countTeacherMissingMarks(7, undefined, rows)).toBe(0);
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
