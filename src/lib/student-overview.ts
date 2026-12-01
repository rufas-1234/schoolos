export type StudentGenderCount = {
  gender: string | null;
  total: number;
};

export type StudentGenderDistribution = {
  gender: string;
  label: string;
  total: number;
};

const genderLabels: Record<string, string> = {
  female: "Female",
  male: "Male",
  other: "Other",
  non_binary: "Non-binary",
  prefer_not_to_say: "Prefer not to say",
  unspecified: "Not specified",
};

function formatGenderLabel(gender: string) {
  return genderLabels[gender] ?? gender
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function buildStudentGenderDistribution(
  rows: StudentGenderCount[],
): StudentGenderDistribution[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const gender = row.gender?.trim().toLowerCase().replace(/[\s-]+/g, "_") || "unspecified";
    totals.set(gender, (totals.get(gender) ?? 0) + row.total);
  }

  return [...totals].map(([gender, total]) => ({
    gender,
    label: formatGenderLabel(gender),
    total,
  }));
}
