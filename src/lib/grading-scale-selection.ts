export type GradingScaleSelectionOption = {
  id: number;
  name: string;
  isDefault: boolean;
  updatedAt?: Date | string | null;
};

function updatedAtTime(scale: GradingScaleSelectionOption): number {
  const timestamp = scale.updatedAt instanceof Date
    ? scale.updatedAt.getTime()
    : Date.parse(scale.updatedAt ?? "");
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function resolveDefaultGradingScaleId(
  scales: GradingScaleSelectionOption[],
): number | null {
  const regularScales = scales.filter((scale) => !scale.name.startsWith("TEST DATA - "));
  const defaults = regularScales
    .filter((scale) => scale.isDefault)
    .sort((first, second) =>
      updatedAtTime(second) - updatedAtTime(first) ||
      second.id - first.id,
    );
  if (defaults[0]) return defaults[0].id;

  return [...regularScales].sort((first, second) => first.id - second.id)[0]?.id ?? null;
}
