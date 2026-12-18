import {
  doTimeRangesOverlap,
  findTimetableConflict,
  type TimetableSlot,
} from "./academic-policy";

export type TimetableLessonRequirement = {
  classSubjectId: number;
  weeklyLessons: number;
  scheduledLessons: number;
  teacherIds: readonly number[];
  classRoomId?: number | null;
  doubleLessonsPerWeek?: number;
  scheduledDoubleLessons?: number;
};

export type TimetableOpenSlot = Pick<
  TimetableSlot,
  "dayOfWeek" | "startsAt" | "endsAt"
> & { id: number };

export type GeneratedTimetableEntry = Omit<TimetableSlot, "classSubjectId"> & {
  classSubjectId: number;
  openSlotId: number;
  doubleGroupKey: string | null;
};

export type TimetableGenerationResult = {
  complete: boolean;
  entries: GeneratedTimetableEntry[];
  unplaced: { classSubjectId: number; count: number }[];
  searchLimitReached: boolean;
  nodesVisited: number;
};

type RequirementState = TimetableLessonRequirement & {
  remainingSingles: number;
  remainingDoubles: number;
};

type DoublePair = {
  first: TimetableOpenSlot;
  second: TimetableOpenSlot;
};

const MAX_DOUBLE_PERIOD_GAP_MINUTES = 10;

function minutesSinceMidnight(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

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
      requirement.scheduledLessons < 0 ||
      !Number.isSafeInteger(requirement.doubleLessonsPerWeek ?? 0) ||
      (requirement.doubleLessonsPerWeek ?? 0) < 0 ||
      !Number.isSafeInteger(requirement.scheduledDoubleLessons ?? 0) ||
      (requirement.scheduledDoubleLessons ?? 0) < 0
    ) {
      throw new Error("Timetable lesson requirements must use non-negative whole numbers.");
    }

    const doubleLessonsPerWeek = requirement.doubleLessonsPerWeek ?? 0;
    const scheduledDoubleLessons = requirement.scheduledDoubleLessons ?? 0;
    if (doubleLessonsPerWeek * 2 > requirement.weeklyLessons) {
      throw new Error("Double periods cannot exceed half the weekly lesson count.");
    }
    if (scheduledDoubleLessons * 2 > requirement.scheduledLessons) {
      throw new Error("Scheduled double periods cannot exceed the existing lesson count.");
    }
    const remaining = Math.max(0, requirement.weeklyLessons - requirement.scheduledLessons);
    const remainingDoubles = Math.max(0, doubleLessonsPerWeek - scheduledDoubleLessons);
    if (remainingDoubles * 2 > remaining) {
      throw new Error("Existing lessons leave too few periods for the configured double periods.");
    }

    return {
      ...requirement,
      remainingSingles: remaining - remainingDoubles * 2,
      remainingDoubles,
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

  const entryFor = (
    state: RequirementState,
    slot: TimetableOpenSlot,
    doubleGroupKey: string | null = null,
  ): GeneratedTimetableEntry => ({
    classSectionId,
    classSubjectId: state.classSubjectId,
    classRoomId: state.classRoomId ?? null,
    teacherIds: state.teacherIds,
    openSlotId: slot.id,
    dayOfWeek: slot.dayOfWeek,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    doubleGroupKey,
  });

  const availableSlotsFor = (state: RequirementState) =>
    candidates
      .filter((slot) => !conflictsWithSchedule(entryFor(state, slot)))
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

  const availableDoublePairsFor = (state: RequirementState): DoublePair[] => {
    const availableSlots = availableSlotsFor(state).sort((first, second) =>
      first.dayOfWeek - second.dayOfWeek ||
      first.startsAt.localeCompare(second.startsAt),
    );
    const pairs: DoublePair[] = [];
    for (let firstIndex = 0; firstIndex < availableSlots.length; firstIndex += 1) {
      const first = availableSlots[firstIndex];
      for (let secondIndex = firstIndex + 1; secondIndex < availableSlots.length; secondIndex += 1) {
        const second = availableSlots[secondIndex];
        if (first.dayOfWeek !== second.dayOfWeek) {
          if (second.dayOfWeek > first.dayOfWeek) break;
          continue;
        }

        const gapMinutes = minutesSinceMidnight(second.startsAt) -
          minutesSinceMidnight(first.endsAt);
        if (gapMinutes > MAX_DOUBLE_PERIOD_GAP_MINUTES) break;
        if (gapMinutes < 0) continue;

        const activityInGap = gapMinutes > 0 && (
          existingSlots.some((slot) =>
            slot.classSectionId === classSectionId &&
            slot.dayOfWeek === first.dayOfWeek &&
            doTimeRangesOverlap(first.endsAt, second.startsAt, slot.startsAt, slot.endsAt),
          ) ||
          candidates.some((slot) =>
            slot.id !== first.id &&
            slot.id !== second.id &&
            slot.dayOfWeek === first.dayOfWeek &&
            doTimeRangesOverlap(first.endsAt, second.startsAt, slot.startsAt, slot.endsAt),
          )
        );
        if (activityInGap) continue;

        pairs.push({ first, second });
      }
    }

    return pairs.sort((first, second) =>
      first.first.dayOfWeek - second.first.dayOfWeek ||
      first.first.startsAt.localeCompare(second.first.startsAt) ||
      first.second.startsAt.localeCompare(second.second.startsAt),
    );
  };

  const search = (): boolean => {
    if (states.every((state) => state.remainingSingles === 0 && state.remainingDoubles === 0)) {
      return true;
    }
    if (nodesVisited >= maxSearchNodes) {
      searchLimitReached = true;
      return false;
    }
    nodesVisited += 1;

    let selectedState: RequirementState | undefined;
    let selectedSlots: TimetableOpenSlot[] = [];
    let selectedPairs: DoublePair[] = [];
    let selectedOptionCount = Number.POSITIVE_INFINITY;
    for (const state of states) {
      if (state.remainingSingles === 0 && state.remainingDoubles === 0) continue;
      const statePairs = state.remainingDoubles > 0 ? availableDoublePairsFor(state) : [];
      const stateSlots = state.remainingDoubles === 0 ? availableSlotsFor(state) : [];
      const optionCount = state.remainingDoubles > 0 ? statePairs.length : stateSlots.length;
      if (
        selectedState === undefined ||
        optionCount < selectedOptionCount ||
        (
          optionCount === selectedOptionCount &&
          state.remainingDoubles * 2 + state.remainingSingles >
            selectedState.remainingDoubles * 2 + selectedState.remainingSingles
        ) ||
        (
          optionCount === selectedOptionCount &&
          state.remainingDoubles * 2 + state.remainingSingles ===
            selectedState.remainingDoubles * 2 + selectedState.remainingSingles &&
          state.classSubjectId < selectedState.classSubjectId
        )
      ) {
        selectedState = state;
        selectedOptionCount = optionCount;
        selectedSlots = stateSlots;
        selectedPairs = statePairs;
      }
      if (selectedOptionCount === 0) break;
    }

    if (!selectedState || selectedOptionCount === 0) {
      if (entries.length > bestEntries.length) bestEntries = [...entries];
      return false;
    }

    if (selectedState.remainingDoubles > 0) {
      for (const pair of selectedPairs) {
        const groupKey = `${selectedState.classSubjectId}:${pair.first.id}:${pair.second.id}`;
        entries.push(
          entryFor(selectedState, pair.first, groupKey),
          entryFor(selectedState, pair.second, groupKey),
        );
        selectedState.remainingDoubles -= 1;
        if (entries.length > bestEntries.length) bestEntries = [...entries];

        if (search()) return true;

        selectedState.remainingDoubles += 1;
        entries.pop();
        entries.pop();
        if (searchLimitReached) return false;
      }
      return false;
    }

    for (const slot of selectedSlots) {
      entries.push(entryFor(selectedState, slot));
      selectedState.remainingSingles -= 1;
      if (entries.length > bestEntries.length) bestEntries = [...entries];

      if (search()) return true;

      selectedState.remainingSingles += 1;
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
