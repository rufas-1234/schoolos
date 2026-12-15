import { z } from "zod";

export const governanceJurisdictions = ["unspecified", "kenya", "south_sudan", "other"] as const;
export const governanceSchoolTypes = ["unspecified", "public", "private", "faith_based", "community", "other"] as const;
export const governanceBodyTypes = [
  "board_of_management",
  "school_management_committee",
  "parent_teacher_association",
  "board_of_governors",
  "finance_committee",
  "safeguarding_committee",
  "other",
] as const;
export const governanceMemberStatuses = ["active", "former"] as const;
export const governanceMinuteStatuses = ["draft", "approved"] as const;
export const governanceActionStatuses = ["open", "in_progress", "completed", "deferred"] as const;
export const governancePolicyCategories = [
  "safeguarding",
  "child_protection",
  "finance",
  "procurement",
  "health_safety",
  "inclusion",
  "data_protection",
  "staff_conduct",
  "other",
] as const;
export const governancePolicyStatuses = ["draft", "under_review", "approved", "retired"] as const;
export const governanceRiskCategories = [
  "safeguarding",
  "financial",
  "health_safety",
  "academic",
  "operational",
  "compliance",
  "other",
] as const;
export const governanceRiskLevels = ["low", "medium", "high", "critical"] as const;
export const governanceRiskStatuses = ["open", "mitigating", "accepted", "closed"] as const;
export const governanceComplianceStatuses = [
  "not_started",
  "in_progress",
  "compliant",
  "attention_required",
  "not_applicable",
] as const;

export const governanceJurisdictionLabels: Record<(typeof governanceJurisdictions)[number], string> = {
  unspecified: "Not set",
  kenya: "Kenya",
  south_sudan: "South Sudan",
  other: "Other",
};

export const governanceSchoolTypeLabels: Record<(typeof governanceSchoolTypes)[number], string> = {
  unspecified: "Not set",
  public: "Public",
  private: "Private",
  faith_based: "Faith-based",
  community: "Community",
  other: "Other",
};

export const governanceBodyTypeLabels: Record<(typeof governanceBodyTypes)[number], string> = {
  board_of_management: "Board of Management",
  school_management_committee: "School Management Committee",
  parent_teacher_association: "Parent-Teacher Association",
  board_of_governors: "Board of Governors",
  finance_committee: "Finance committee",
  safeguarding_committee: "Safeguarding committee",
  other: "Other",
};

export const governanceMemberStatusLabels: Record<(typeof governanceMemberStatuses)[number], string> = {
  active: "Active",
  former: "Former",
};

export const governanceMinuteStatusLabels: Record<(typeof governanceMinuteStatuses)[number], string> = {
  draft: "Draft",
  approved: "Approved",
};

export const governanceActionStatusLabels: Record<(typeof governanceActionStatuses)[number], string> = {
  open: "Open",
  in_progress: "In progress",
  completed: "Completed",
  deferred: "Deferred",
};

export const governancePolicyCategoryLabels: Record<(typeof governancePolicyCategories)[number], string> = {
  safeguarding: "Safeguarding",
  child_protection: "Child protection",
  finance: "Finance",
  procurement: "Procurement",
  health_safety: "Health and safety",
  inclusion: "Inclusion",
  data_protection: "Data protection",
  staff_conduct: "Staff conduct",
  other: "Other",
};

export const governancePolicyStatusLabels: Record<(typeof governancePolicyStatuses)[number], string> = {
  draft: "Draft",
  under_review: "Under review",
  approved: "Approved",
  retired: "Retired",
};

export const governanceRiskCategoryLabels: Record<(typeof governanceRiskCategories)[number], string> = {
  safeguarding: "Safeguarding",
  financial: "Financial",
  health_safety: "Health and safety",
  academic: "Academic",
  operational: "Operational",
  compliance: "Compliance",
  other: "Other",
};

export const governanceRiskLevelLabels: Record<(typeof governanceRiskLevels)[number], string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const governanceRiskStatusLabels: Record<(typeof governanceRiskStatuses)[number], string> = {
  open: "Open",
  mitigating: "Mitigating",
  accepted: "Accepted",
  closed: "Closed",
};

export const governanceComplianceStatusLabels: Record<(typeof governanceComplianceStatuses)[number], string> = {
  not_started: "Not started",
  in_progress: "In progress",
  compliant: "Compliant",
  attention_required: "Attention required",
  not_applicable: "Not applicable",
};

export const governanceGuidanceByJurisdiction = {
  kenya: {
    summary: "Kenya's Basic Education Act provides for Boards of Management in basic education institutions and sets out their functions. Applicability and composition depend on the institution and current law.",
    sources: [
      {
        label: "Basic Education Act, 2013 (Kenya Law)",
        url: "https://kenyalaw.org/akn/ke/act/2013/14/eng@2022-12-31",
      },
      {
        label: "Basic Education Act, 2013 (Parliament of Kenya PDF)",
        url: "https://parliament.go.ke/sites/default/files/2017-05/BasicEducationActNo_14of2013.pdf",
      },
      {
        label: "Ministry of Education, Kenya",
        url: "https://www.education.go.ke/",
      },
    ],
  },
  south_sudan: {
    summary: "South Sudan's General Education Act, 2012 is the statutory baseline. Ministry and partner guidance describes school management committees, PTAs and boards of governors; the appropriate arrangements vary by school level and context.",
    sources: [
      {
        label: "General Education Act, 2012: Act No. 30 (UNESCO Planipolis)",
        url: "https://planipolis.iiep.unesco.org/en/2012/laws-south-sudan-general-education-act-2012-act-no-30-6376",
      },
      {
        label: "School Governance Handbook (Winrock / Ministry and partner project)",
        url: "https://winrock.org/wp-content/uploads/2017/02/ANNEX-12-School-Governance-Handbook.pdf",
      },
      {
        label: "South Sudan school leadership and governance overview (Education Profiles)",
        url: "https://education-profiles.org/sub-saharan-africa/south-sudan/~school-leadership",
      },
      {
        label: "National General Education Policy, 2017–2027 (UNESCO Planipolis)",
        url: "https://planipolis.iiep.unesco.org/sites/default/files/ressources/south_sudan_the_national_general_education_policy_2017_2027_eng.pdf",
      },
    ],
  },
} as const;

const dateValue = z.string().trim().refine(
  (value) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  },
  "Enter a valid date.",
);

const optionalDate = dateValue.optional().transform((value) => value || undefined);
const optionalText = (max: number) => z.string().trim().max(max).optional().transform((value) => value || undefined);
const requiredText = (max: number) => z.string().trim().min(1).max(max);
const optionalHttpsUrl = z.string().trim().max(2048).optional().refine(
  (value) => !value || /^https:\/\//i.test(value),
  "Enter a valid HTTPS link.",
).transform((value) => value || undefined);

export const governanceSettingsSchema = z.object({
  jurisdiction: z.enum(governanceJurisdictions),
  schoolType: z.enum(governanceSchoolTypes),
});

export const governanceBodySchema = z.object({
  publicId: z.string().uuid().optional(),
  name: requiredText(150),
  bodyType: requiredText(40).transform((value) => {
    const knownType = governanceBodyTypes.find(
      (type) => type === value || governanceBodyTypeLabels[type].toLocaleLowerCase() === value.toLocaleLowerCase(),
    );
    return knownType ?? value;
  }),
  mandate: optionalText(10000),
  status: z.enum(["active", "inactive"]),
  establishedOn: optionalDate,
  termEndsOn: optionalDate,
  meetingFrequency: optionalText(40),
});

export const governanceMemberSchema = z.object({
  publicId: z.string().uuid().optional(),
  bodyPublicId: z.string().uuid(),
  name: requiredText(160),
  position: optionalText(100),
  representation: optionalText(100),
  email: z.string().trim().max(320).optional().refine((value) => !value || z.email().safeParse(value).success, "Enter a valid email address.").transform((value) => value || undefined),
  phone: optionalText(40),
  appointedOn: optionalDate,
  termEndsOn: optionalDate,
  status: z.enum(governanceMemberStatuses),
  conflictDisclosure: optionalText(10000),
});

export const governanceMeetingSchema = z.object({
  publicId: z.string().uuid().optional(),
  bodyPublicId: z.string().uuid(),
  title: requiredText(160),
  meetingDate: dateValue.refine((value) => Boolean(value), "Meeting date is required."),
  startTime: z.string().trim().max(5).optional().transform((value) => value || undefined),
  venue: optionalText(255),
  chairName: optionalText(160),
  attendanceNotes: optionalText(10000),
  quorumMet: z.enum(["yes", "no", ""]).optional().transform((value) => value === "yes" ? true : value === "no" ? false : null),
  agenda: optionalText(10000),
  minutes: optionalText(20000),
  decisions: optionalText(20000),
  minuteStatus: z.enum(governanceMinuteStatuses),
  nextMeetingDate: optionalDate,
});

export const governanceActionSchema = z.object({
  publicId: z.string().uuid().optional(),
  bodyPublicId: z.string().uuid(),
  meetingPublicId: z.string().uuid().optional(),
  title: requiredText(180),
  ownerName: optionalText(160),
  dueDate: optionalDate,
  status: z.enum(governanceActionStatuses),
  completionNotes: optionalText(10000),
});

export const governancePolicySchema = z.object({
  publicId: z.string().uuid().optional(),
  title: requiredText(180),
  category: z.enum(governancePolicyCategories),
  version: optionalText(40),
  status: z.enum(governancePolicyStatuses),
  ownerName: optionalText(160),
  approvedByName: optionalText(160),
  approvedOn: optionalDate,
  reviewDueDate: optionalDate,
  sourceUrl: optionalHttpsUrl,
  notes: optionalText(10000),
});

export const governanceRiskSchema = z.object({
  publicId: z.string().uuid().optional(),
  title: requiredText(180),
  category: z.enum(governanceRiskCategories),
  description: optionalText(10000),
  likelihood: z.enum(governanceRiskLevels),
  impact: z.enum(governanceRiskLevels),
  mitigation: optionalText(10000),
  ownerName: optionalText(160),
  reviewDueDate: optionalDate,
  status: z.enum(governanceRiskStatuses),
});

export const governanceComplianceSchema = z.object({
  publicId: z.string().uuid().optional(),
  title: requiredText(180),
  sourceName: optionalText(160),
  sourceUrl: optionalHttpsUrl,
  obligation: optionalText(10000),
  ownerName: optionalText(160),
  dueDate: optionalDate,
  evidenceUrl: optionalHttpsUrl,
  status: z.enum(governanceComplianceStatuses),
  lastReviewedOn: optionalDate,
});

export function getGovernanceRiskScore(likelihood: string, impact: string) {
  const scores = { low: 1, medium: 2, high: 3, critical: 4 } as const;
  const likelihoodScore = scores[likelihood as keyof typeof scores] ?? 0;
  const impactScore = scores[impact as keyof typeof scores] ?? 0;
  return likelihoodScore * impactScore;
}

export function isGovernanceDateOverdue(value: string | null | undefined, today: string) {
  return Boolean(value && value < today);
}
