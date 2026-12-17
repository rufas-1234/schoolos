import {
  findTimetableConflict,
  type TimetableSlot,
} from "./academic-policy";

export type TimetableLessonRequirement = {
  classSubjectId: number;
  weeklyLessons: number;
  scheduledLessons: number;
  teacherIds: readonly number[];
  classRoomId?: number | null;
};

export type TimetableOpenSlot = Pick<
  TimetableSlot,
  "dayOfWeek" | "startsAt" | "endsAt"
> & { id: number };

export type GeneratedTimetableEntry = Omit<TimetableSlot, "classSubjectId"> & {
  classSubjectId: number;
  openSlotId: number;
};

export type TimetableGenerationResult = {
  complete: boolean;
  entries: GeneratedTimetableEntry[];
  unplaced: { classSubjectId: number; count: number }[];
  searchLimitReached: boolean;
  nodesVisited: number;
};

type RequirementState = TimetableLessonRequirement & { remaining: number };

function slotKey(slot: TimetableOpenSlot): string {
  return String(slot.id);
}

export function generateTimetable({
  classSectionId,
  requirements,
  openSlots,
  existingSlots,
  maxSearchNodes = 25_000,
}: {
  classSectionId: number;
  requirements: readonly TimetableLessonRequirement[];
  openSlots: readonly TimetableOpenSlot[];
  existingSlots: readonly TimetableSlot[];
  maxSearchNodes?: number;
}): TimetableGenerationResult {
  if (!Number.isSafeInteger(classSectionId) || classSectionId <= 0) {
    throw new Error("A valid class section is required to generate a timetable.");
  }
  if (!Number.isSafeInteger(maxSearchNodes) || maxSearchNodes <= 0) {
    throw new Error("The timetable search limit must be a positive integer.");
  }

  const states: RequirementState[] = requirements.map((requirement) => {
    if (
      !Number.isSafeInteger(requirement.classSubjectId) ||
      requirement.classSubjectId <= 0 ||
      !Number.isSafeInteger(requirement.weeklyLessons) ||
      requirement.weeklyLessons < 0 ||
      !Number.isSafeInteger(requirement.scheduledLessons) ||
      requirement.scheduledLessons < 0
    ) {
      throw new Error("Timetable lesson requirements must use non-negative whole numbers.");
    }

    return {
      ...requirement,
      remaining: Math.max(0, requirement.weeklyLessons - requirement.scheduledLessons),
    };
  });
  const candidates = [...new Map(openSlots.map((slot) => [slotKey(slot), slot])).values()]
    .sort((first, second) =>
      first.dayOfWeek - second.dayOfWeek ||
      first.startsAt.localeCompare(second.startsAt) ||
      first.endsAt.localeCompare(second.endsAt),
    );
  const entries: GeneratedTimetableEntry[] = [];
  let bestEntries: GeneratedTimetableEntry[] = [];
  let nodesVisited = 0;
  let searchLimitReached = false;

  const conflictsWithSchedule = (entry: TimetableSlot) =>
    findTimetableConflict(entry, [...existingSlots, ...entries]) !== null;

  const availableSlotsFor = (state: RequirementState) =>
    candidates
      .filter((slot) => !conflictsWithSchedule({
        classSectionId,
        classSubjectId: state.classSubjectId,
        classRoomId: state.classRoomId ?? null,
        teacherIds: state.teacherIds,
        dayOfWeek: slot.dayOfWeek,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      }))
      .sort((first, second) => {
        const score = (slot: TimetableOpenSlot) => {
          const sameSubjectCount = [...existingSlots, ...entries].filter((entry) =>
            entry.classSectionId === classSectionId &&
            entry.classSubjectId === state.classSubjectId &&
            entry.dayOfWeek === slot.dayOfWeek,
          ).length;
          const dayLessonCount = [...existingSlots, ...entries].filter((entry) =>
            entry.classSectionId === classSectionId &&
            entry.dayOfWeek === slot.dayOfWeek,
          ).length;
          return sameSubjectCount * 100 + dayLessonCount;
        };
        return score(first) - score(second) ||
          first.dayOfWeek - second.dayOfWeek ||
          first.startsAt.localeCompare(second.startsAt);
      });

  const search = (): boolean => {
    if (states.every((state) => state.remaining === 0)) return true;
    if (nodesVisited >= maxSearchNodes) {
      searchLimitReached = true;
      return false;
    }
    nodesVisited += 1;

    let selectedState: RequirementState | undefined;
    let selectedSlots: TimetableOpenSlot[] = [];
    for (const state of states) {
      if (state.remaining === 0) continue;
      const stateSlots = availableSlotsFor(state);
      if (
        selectedState === undefined ||
        stateSlots.length < selectedSlots.length ||
        (stateSlots.length === selectedSlots.length && state.remaining > selectedState.remaining) ||
        (
          stateSlots.length === selectedSlots.length &&
          state.remaining === selectedState.remaining &&
          state.classSubjectId < selectedState.classSubjectId
        )
      ) {
        selectedState = state;
        selectedSlots = stateSlots;
      }
      if (selectedSlots.length === 0) break;
    }

    if (!selectedState || selectedSlots.length === 0) {
      if (entries.length > bestEntries.length) bestEntries = [...entries];
      return false;
    }

    for (const slot of selectedSlots) {
      entries.push({
        classSectionId,
        classSubjectId: selectedState.classSubjectId,
        classRoomId: selectedState.classRoomId ?? null,
        teacherIds: selectedState.teacherIds,
        openSlotId: slot.id,
        dayOfWeek: slot.dayOfWeek,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      });
      selectedState.remaining -= 1;
      if (entries.length > bestEntries.length) bestEntries = [...entries];

      if (search()) return true;

      selectedState.remaining += 1;
      entries.pop();
      if (searchLimitReached) return false;
    }
    return false;
  };

  const complete = search();
  const resultEntries = complete ? entries : bestEntries;
  const scheduledBySubject = new Map<number, number>();
  for (const entry of resultEntries) {
    if (entry.classSubjectId === null) continue;
    scheduledBySubject.set(
      entry.classSubjectId,
      (scheduledBySubject.get(entry.classSubjectId) ?? 0) + 1,
    );
  }
  const unplaced = states
    .map((state) => ({
      classSubjectId: state.classSubjectId,
      count: Math.max(
        0,
        Math.max(0, state.weeklyLessons - state.scheduledLessons) -
          (scheduledBySubject.get(state.classSubjectId) ?? 0),
      ),
    }))
    .filter((requirement) => requirement.count > 0);

  return {
    complete,
    entries: resultEntries,
    unplaced,
    searchLimitReached,
    nodesVisited,
  };
}
