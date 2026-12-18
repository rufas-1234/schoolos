import { describe, expect, it } from "vitest";
import { generateTimetable } from "./timetable-generator";

const slot = (id: number, dayOfWeek: number, startsAt: string, endsAt: string) => ({
  id,
  dayOfWeek,
  startsAt,
  endsAt,
});

describe("generateTimetable", () => {
  it("places required lessons without class or teacher conflicts and spreads repeated subjects", () => {
    const result = generateTimetable({
      classSectionId: 1,
      requirements: [
        {
          classSubjectId: 10,
          weeklyLessons: 2,
          scheduledLessons: 0,
          teacherIds: [100],
        },
        {
          classSubjectId: 20,
          weeklyLessons: 1,
          scheduledLessons: 0,
          teacherIds: [200],
        },
      ],
      openSlots: [
        slot(1, 1, "08:00", "08:45"),
        slot(2, 1, "09:00", "09:45"),
        slot(3, 2, "08:00", "08:45"),
      ],
      existingSlots: [],
    });

    expect(result.complete).toBe(true);
    expect(result.entries).toHaveLength(3);
    expect(result.unplaced).toEqual([]);
    expect(result.entries.filter((entry) => entry.classSubjectId === 10)
      .map((entry) => entry.dayOfWeek)).toEqual([1, 2]);
  });

  it("leaves a lesson unplaced when its teacher is occupied in every available slot", () => {
    const result = generateTimetable({
      classSectionId: 1,
      requirements: [{
        classSubjectId: 10,
        weeklyLessons: 1,
        scheduledLessons: 0,
        teacherIds: [100],
      }],
      openSlots: [slot(1, 1, "08:00", "08:45")],
      existingSlots: [{
        classSectionId: 2,
        classSubjectId: 20,
        classRoomId: null,
        teacherIds: [100],
        dayOfWeek: 1,
        startsAt: "08:15",
        endsAt: "09:00",
      }],
    });

    expect(result.complete).toBe(false);
    expect(result.entries).toEqual([]);
    expect(result.unplaced).toEqual([{ classSubjectId: 10, count: 1 }]);
  });

  it("does not schedule lessons already covered by the current weekly count", () => {
    const result = generateTimetable({
      classSectionId: 1,
      requirements: [{
        classSubjectId: 10,
        weeklyLessons: 2,
        scheduledLessons: 2,
        teacherIds: [],
      }],
      openSlots: [slot(1, 1, "08:00", "08:45")],
      existingSlots: [],
    });

    expect(result.complete).toBe(true);
    expect(result.entries).toEqual([]);
    expect(result.unplaced).toEqual([]);
  });

  it("reports the remaining lessons when the section has fewer free slots than required", () => {
    const result = generateTimetable({
      classSectionId: 1,
      requirements: [{
        classSubjectId: 10,
        weeklyLessons: 2,
        scheduledLessons: 0,
        teacherIds: [],
      }],
      openSlots: [slot(1, 1, "08:00", "08:45")],
      existingSlots: [],
    });

    expect(result.complete).toBe(false);
    expect(result.entries).toHaveLength(1);
    expect(result.unplaced).toEqual([{ classSubjectId: 10, count: 1 }]);
  });

  it("places double periods in consecutive slots and counts them as two weekly lessons", () => {
    const result = generateTimetable({
      classSectionId: 1,
      requirements: [{
        classSubjectId: 10,
        weeklyLessons: 3,
        scheduledLessons: 0,
        teacherIds: [100],
        doubleLessonsPerWeek: 1,
      }],
      openSlots: [
        slot(1, 1, "08:00", "08:40"),
        slot(2, 1, "08:50", "09:30"),
        slot(3, 2, "08:00", "08:40"),
      ],
      existingSlots: [],
    });

    expect(result.complete).toBe(true);
    expect(result.entries).toHaveLength(3);
    const doubleEntries = result.entries.filter((entry) => entry.doubleGroupKey !== null);
    expect(doubleEntries).toHaveLength(2);
    expect(doubleEntries[0].doubleGroupKey).toBe(doubleEntries[1].doubleGroupKey);
    expect(doubleEntries.map((entry) => entry.openSlotId)).toEqual([1, 2]);
    expect(result.unplaced).toEqual([]);
  });

  it("does not split a double period across a fixed break", () => {
    const result = generateTimetable({
      classSectionId: 1,
      requirements: [{
        classSubjectId: 10,
        weeklyLessons: 2,
        scheduledLessons: 0,
        teacherIds: [],
        doubleLessonsPerWeek: 1,
      }],
      openSlots: [
        slot(1, 1, "08:00", "08:40"),
        slot(2, 1, "08:50", "09:30"),
      ],
      existingSlots: [{
        classSectionId: 1,
        classSubjectId: null,
        classRoomId: null,
        teacherIds: [],
        dayOfWeek: 1,
        startsAt: "08:40",
        endsAt: "08:45",
      }],
    });

    expect(result.complete).toBe(false);
    expect(result.entries).toEqual([]);
    expect(result.unplaced).toEqual([{ classSubjectId: 10, count: 2 }]);
  });

  it("counts an existing double period toward the weekly target", () => {
    const result = generateTimetable({
      classSectionId: 1,
      requirements: [{
        classSubjectId: 10,
        weeklyLessons: 4,
        scheduledLessons: 2,
        teacherIds: [],
        doubleLessonsPerWeek: 1,
        scheduledDoubleLessons: 1,
      }],
      openSlots: [
        slot(1, 1, "08:00", "08:40"),
        slot(2, 2, "08:00", "08:40"),
      ],
      existingSlots: [],
    });

    expect(result.complete).toBe(true);
    expect(result.entries).toHaveLength(2);
    expect(result.entries.every((entry) => entry.doubleGroupKey === null)).toBe(true);
  });

  it("rejects a double-period target that exceeds half the weekly lesson target", () => {
    expect(() => generateTimetable({
      classSectionId: 1,
      requirements: [{
        classSubjectId: 10,
        weeklyLessons: 3,
        scheduledLessons: 0,
        teacherIds: [],
        doubleLessonsPerWeek: 2,
      }],
      openSlots: [],
      existingSlots: [],
    })).toThrow("Double periods cannot exceed half the weekly lesson count.");
  });
});
