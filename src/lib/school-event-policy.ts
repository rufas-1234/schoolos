import { z } from "zod";
import { isCalendarDate } from "./academic-policy";

export const schoolEventCategories = [
  "academic",
  "arts",
  "cultural",
  "meeting",
  "social",
  "sports",
  "trip",
  "other",
] as const;

export const schoolEventCategoryLabels: Record<(typeof schoolEventCategories)[number], string> = {
  academic: "Academic",
  arts: "Arts",
  cultural: "Cultural",
  meeting: "Meeting",
  social: "Social",
  sports: "Sports",
  trip: "Trip",
  other: "Other",
};

export function schoolEventCategoryLabel(category: string) {
  return schoolEventCategoryLabels[category as keyof typeof schoolEventCategoryLabels] ?? category;
}

function normalizeSchoolEventCategory(category: string) {
  const knownCategory = schoolEventCategories.find(
    (value) => value === category || schoolEventCategoryLabels[value].toLocaleLowerCase() === category.toLocaleLowerCase(),
  );
  return knownCategory ?? category;
}

export const schoolEventAudiences = ["all", "staff", "students", "parents"] as const;
export const schoolEventStatuses = ["draft", "scheduled", "cancelled", "completed"] as const;

export const schoolEventInputSchema = z.object({
  publicId: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(160),
  category: z.string().trim().min(1, "Enter an event category.")
    .max(40, "Event categories must be 40 characters or fewer.")
    .transform(normalizeSchoolEventCategory),
  description: z.string().trim().max(8000),
  startDate: z.string().refine(isCalendarDate, "Enter a valid start date."),
  endDate: z.union([z.literal(""), z.string().refine(isCalendarDate, "Enter a valid end date.")]),
  startTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]),
  endTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]),
  venue: z.string().trim().max(255),
  organizer: z.string().trim().max(160),
  audience: z.enum(schoolEventAudiences),
  status: z.enum(schoolEventStatuses),
}).superRefine((event, context) => {
  if (event.endDate && event.endDate < event.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "The end date must be on or after the start date." });
  }
  if ((!event.endDate || event.endDate === event.startDate) && event.startTime && event.endTime && event.endTime <= event.startTime) {
    context.addIssue({ code: "custom", path: ["endTime"], message: "The end time must be later than the start time." });
  }
});

export type SchoolEventInput = z.infer<typeof schoolEventInputSchema>;
