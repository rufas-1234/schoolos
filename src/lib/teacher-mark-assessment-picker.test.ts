import { describe, expect, it } from "vitest";
import {
  getFilteredTeacherMarkAssessments,
  type TeacherMarkAssessmentFilters,
  type TeacherMarkAssessmentOption,
} from "./teacher-mark-assessment-picker";

const assessments: TeacherMarkAssessmentOption[] = [
  {
    assessmentId: 1,
    examId: 10,
    examName: "Midterm",
    examDate: "2025-03-10",
    classLevelId: 100,
    className: "Grade 8",
    sections: [{ id: 1001, name: "East" }],
    subjectName: "Mathematics",
    hasRoster: true,
    attendanceComplete: true,
  },
  {
    assessmentId: 2,
    examId: 11,
    examName: "Endterm",
    examDate: "2025-06-10",
    classLevelId: 101,
    className: "Grade 7",
    sections: [{ id: 1002, name: "West" }],
    subjectName: "English",
    hasRoster: true,
    attendanceComplete: false,
  },
  {
    assessmentId: 3,
    examId: 10,
    examName: "Midterm",
    examDate: "2025-03-10",
    classLevelId: 101,
    className: "Grade 7",
    sections: [{ id: 1003, name: "East" }],
    subjectName: "Science",
    hasRoster: true,
    attendanceComplete: true,
  },
];

const defaultFilters: TeacherMarkAssessmentFilters = {
  search: "",
  examId: "",
  classLevelId: "",
  sectionId: "",
  sortBy: "exam",
};

describe("getFilteredTeacherMarkAssessments", () => {
  it("searches exam, class, section, and subject details", () => {
    expect(getFilteredTeacherMarkAssessments(assessments, {
      ...defaultFilters,
      search: "west",
    }).map((assessment) => assessment.assessmentId)).toEqual([2]);
  });

  it("combines exam, class, and assigned-section filters", () => {
    expect(getFilteredTeacherMarkAssessments(assessments, {
      ...defaultFilters,
      examId: "10",
      classLevelId: "101",
      sectionId: "1003",
    }).map((assessment) => assessment.assessmentId)).toEqual([3]);
  });

  it("sorts assessments by exam, class, or section", () => {
    expect(getFilteredTeacherMarkAssessments(assessments, defaultFilters)
      .map((assessment) => assessment.assessmentId)).toEqual([2, 3, 1]);
    expect(getFilteredTeacherMarkAssessments(assessments, {
      ...defaultFilters,
      sortBy: "class",
    }).map((assessment) => assessment.assessmentId)).toEqual([3, 2, 1]);
    expect(getFilteredTeacherMarkAssessments(assessments, {
      ...defaultFilters,
      sortBy: "section",
    }).map((assessment) => assessment.assessmentId)).toEqual([3, 1, 2]);
  });
});
