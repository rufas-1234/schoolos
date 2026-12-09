import { describe, expect, it } from "vitest";
import {
  analyzeSubjectLearners,
  analyticsRank,
  canShowExamAnalyticsRanks,
  examAnalyticsRiskReasons,
  gradeDistribution,
  resolveExamAnalyticsReportView,
  summarizeExamCompleteness,
  summarizeExamAttendance,
  summarizeExamScores,
} from "./exam-analytics-policy";
import type { GradeBand } from "./examination-policy";

const bands: GradeBand[] = [
  { minPercent: 0, maxPercent: 40, grade: "F", description: "Needs improvement", performanceRemark: "Practice" },
  { minPercent: 40, maxPercent: 70, grade: "C", description: "Satisfactory", performanceRemark: "Good" },
  { minPercent: 70, maxPercent: 100, grade: "A", description: "Excellent", performanceRemark: "Excellent" },
];

describe("exam analytics policy", () => {
  it("summarizes class scores with mean, quartiles, median and range", () => {
    expect(summarizeExamScores([90, 50, 70, 30])).toEqual({
      count: 4,
      mean: 60,
      median: 60,
      firstQuartile: 45,
      thirdQuartile: 75,
      highest: 90,
      lowest: 30,
    });
    expect(summarizeExamScores([])).toEqual({
      count: 0,
      mean: null,
      median: null,
      firstQuartile: null,
      thirdQuartile: null,
      highest: null,
      lowest: null,
    });
    expect(summarizeExamScores([63]).firstQuartile).toBe(63);
    expect(summarizeExamScores([63]).thirdQuartile).toBe(63);
  });

  it("rejects invalid scores rather than silently including them in analytics", () => {
    expect(() => summarizeExamScores([50, 101])).toThrow("percentages between 0 and 100");
  });

  it("counts students against the selected grading scale", () => {
    expect(gradeDistribution([90, 70, 55, 39], bands)).toEqual([
      { grade: "F", description: "Needs improvement", count: 1 },
      { grade: "C", description: "Satisfactory", count: 1 },
      { grade: "A", description: "Excellent", count: 2 },
    ]);
  });

  it("uses competition ranking for tied student scores", () => {
    expect([...analyticsRank([
      { id: 2, score: 90 },
      { id: 1, score: 90 },
      { id: 3, score: 80 },
    ]).entries()]).toEqual([[1, 1], [2, 1], [3, 3]]);
  });

  it("calculates subject grades and class positions only when ranking is enabled", () => {
    const scores = [
      { id: 11, percentage: 90 },
      { id: 12, percentage: 90 },
      { id: 13, percentage: 55 },
    ];
    expect([...analyzeSubjectLearners(scores, bands, true)]).toEqual([
      [11, { grade: "A", rank: 1 }],
      [12, { grade: "A", rank: 1 }],
      [13, { grade: "C", rank: 3 }],
    ]);
    expect([...analyzeSubjectLearners(scores, bands, false).values()])
      .toEqual([{ grade: "A", rank: null }, { grade: "A", rank: null }, { grade: "C", rank: null }]);
  });

  it("resolves report dropdown selections and falls back to the overview", () => {
    expect(resolveExamAnalyticsReportView("sections")).toBe("sections");
    expect(resolveExamAnalyticsReportView("at-risk")).toBe("at-risk");
    expect(resolveExamAnalyticsReportView("unknown")).toBe("overview");
  });

  it("separates scored, missing, absent, excused, nullified, and optional results", () => {
    const completeness = summarizeExamCompleteness([
      { marks: 80, attendanceStatus: "present", isCompulsory: true },
      { marks: null, attendanceStatus: "present", isCompulsory: true },
      { marks: null, attendanceStatus: "absent", isCompulsory: true },
      { marks: null, attendanceStatus: "excused", isCompulsory: true },
      { marks: null, attendanceStatus: "y", isCompulsory: true },
      { marks: null, attendanceStatus: "not_applicable", isCompulsory: false },
      { marks: null, attendanceStatus: "not_applicable", isCompulsory: true },
    ]);
    expect(completeness).toMatchObject({
      assigned: 7,
      expected: 6,
      scored: 1,
      missing: 2,
      absent: 1,
      excused: 1,
      nullified: 1,
      notApplicable: 1,
    });
    expect(completeness.scoreCoveragePercent).toBeCloseTo(100 / 6);
    expect(summarizeExamCompleteness([{
      marks: null,
      attendanceStatus: "not_applicable",
      isCompulsory: false,
    }]).scoreCoveragePercent).toBeNull();
    expect(() => summarizeExamCompleteness([{
      marks: null,
      attendanceStatus: "unknown",
      isCompulsory: true,
    }])).toThrow("Unknown exam attendance status");
  });

  it("flags configured performance risks without inventing a pass mark", () => {
    expect(examAnalyticsRiskReasons({
      currentScore: 54,
      previousScore: 62,
      passMark: 60,
      missingResultCount: 1,
      absenceCount: 2,
    })).toEqual(["below-threshold", "declining", "missing-results", "repeated-absence"]);
    expect(examAnalyticsRiskReasons({
      currentScore: 54,
      previousScore: null,
      passMark: null,
      missingResultCount: 0,
      absenceCount: 1,
    })).toEqual([]);
    expect(() => examAnalyticsRiskReasons({
      currentScore: null,
      previousScore: null,
      passMark: null,
      missingResultCount: -1,
      absenceCount: 0,
    })).toThrow("non-negative integers");
    expect(() => examAnalyticsRiskReasons({
      currentScore: null,
      previousScore: null,
      passMark: null,
      missingResultCount: 0,
      absenceCount: 0,
    }, -1)).toThrow("non-negative number");
  });

  it("only exposes analytics ranks for enabled scales with at least five complete learners", () => {
    expect(canShowExamAnalyticsRanks(true, 4)).toBe(false);
    expect(canShowExamAnalyticsRanks(true, 5)).toBe(true);
    expect(canShowExamAnalyticsRanks(false, 10)).toBe(false);
    expect(() => canShowExamAnalyticsRanks(true, -1)).toThrow("non-negative integer");
  });

  it("reports attendance coverage without counting not-applicable sessions as missing or treating X/Y as present", () => {
    expect(summarizeExamAttendance(5, ["present", "late", "x", "not_applicable"])).toEqual({
      assignedSessions: 5,
      expectedSessions: 4,
      recordedSessions: 3,
      pendingSessions: 1,
      coveragePercent: 75,
      statuses: {
        present: 1,
        absent: 0,
        late: 1,
        excused: 0,
        not_applicable: 1,
        x: 1,
        y: 0,
      },
    });
  });

  it("rejects unknown attendance statuses and records beyond the assigned cohort", () => {
    expect(() => summarizeExamAttendance(1, ["unknown"])).toThrow("Unknown exam attendance status");
    expect(() => summarizeExamAttendance(0, ["present"])).toThrow("exceed the assigned analytics cohort");
  });
});
