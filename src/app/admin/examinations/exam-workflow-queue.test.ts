import { describe, expect, it } from "vitest";
import {
  filterExamWorkflowQueueRows,
  type ExamWorkflowQueueFilters,
  type ExamWorkflowQueueRow,
} from "./exam-workflow-queue";

const rows: ExamWorkflowQueueRow[] = [
  {
    examClassId: 1,
    examId: 10,
    examName: "Midterm",
    examStartDate: "2026-06-10",
    yearName: "2026",
    classLevelId: 2,
    className: "Grade 2",
    examSubjectId: 101,
    subjectName: "Science",
    subjectStatus: "submitted",
  },
  {
    examClassId: 2,
    examId: 11,
    examName: "Final",
    examStartDate: "2026-11-10",
    yearName: "2026",
    classLevelId: 1,
    className: "Grade 1",
    examSubjectId: 102,
    subjectName: "Mathematics",
    subjectStatus: "submitted",
  },
];

const defaultFilters: ExamWorkflowQueueFilters = {
  search: "",
  yearName: "",
  examId: "",
  classLevelId: "",
  subjectId: "",
  sort: "date-asc",
};

describe("exam workflow queue filters", () => {
  it("searches exam, year, class, and subject and combines selected filters", () => {
    expect(filterExamWorkflowQueueRows(rows, {
      ...defaultFilters,
      search: "math",
      classLevelId: "1",
    }).map((row) => row.examSubjectId)).toEqual([102]);
    expect(filterExamWorkflowQueueRows(rows, {
      ...defaultFilters,
      yearName: "2026",
      examId: "10",
      classLevelId: "2",
      subjectId: "101",
    }).map((row) => row.examSubjectId)).toEqual([101]);
    expect(filterExamWorkflowQueueRows(rows, {
      ...defaultFilters,
      search: "not found",
    })).toEqual([]);
  });

  it("sorts by date, exam, class, and subject", () => {
    const order = (sort: ExamWorkflowQueueFilters["sort"]) =>
      filterExamWorkflowQueueRows(rows, { ...defaultFilters, sort })
        .map((row) => row.examSubjectId);

    expect(order("date-asc")).toEqual([101, 102]);
    expect(order("date-desc")).toEqual([102, 101]);
    expect(order("exam-asc")).toEqual([102, 101]);
    expect(order("class-asc")).toEqual([102, 101]);
    expect(order("subject-asc")).toEqual([102, 101]);
  });
});
