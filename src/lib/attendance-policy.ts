import { isCalendarDate } from "./academic-policy";

export const attendanceStatuses = ["present", "absent", "late", "excused"] as const;

export type AttendanceStatus = (typeof attendanceStatuses)[number];

export function isAttendanceStatus(value: string): value is AttendanceStatus {
  return attendanceStatuses.some((status) => status === value);
}

export function isValidAttendanceDateRange(start: string, end: string): boolean {
  if (!isCalendarDate(start) || !isCalendarDate(end) || start > end) return false;
  const days = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000;
  return days <= 366;
}
