import { describe, expect, it } from "vitest";
import {
  canManageAllAttendanceSections,
  canRecordAttendanceForSection,
} from "./teacher-attendance-policy";

describe("teacher attendance scope", () => {
  it("allows school-wide attendance management only with attendance oversight permissions", () => {
    expect(canManageAllAttendanceSections(["academics.manage"])).toBe(true);
    expect(canManageAllAttendanceSections(["attendance.approve"])).toBe(true);
    expect(canManageAllAttendanceSections(["students.update", "attendance.mark"])).toBe(false);
  });

  it("allows assigned class and subject teachers without granting unassigned sections", () => {
    expect(canRecordAttendanceForSection(["results.enter"], {
      isClassTeacher: true,
      isSubjectTeacher: false,
    })).toBe(true);
    expect(canRecordAttendanceForSection(["results.enter"], {
      isClassTeacher: false,
      isSubjectTeacher: true,
    })).toBe(true);
    expect(canRecordAttendanceForSection(["results.enter", "students.update"], {
      isClassTeacher: false,
      isSubjectTeacher: false,
    })).toBe(false);
    expect(canRecordAttendanceForSection(["attendance.approve"], {
      isClassTeacher: false,
      isSubjectTeacher: false,
    })).toBe(true);
  });
});
