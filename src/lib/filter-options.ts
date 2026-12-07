export type DependentFilterOption = {
  value: string;
  parentValues?: Record<string, string | string[]>;
};

export type DependentFilterField = {
  name: string;
  dependsOn: string[];
  options: DependentFilterOption[];
};

export function filterDependentOptions<T extends DependentFilterOption>(
  options: T[],
  dependsOn: string[],
  selectedValues: Record<string, string>,
): T[] {
  if (!dependsOn.length) return options;
  return options.filter((option) =>
    !option.value || dependsOn.every((parentName) => {
      const selectedValue = selectedValues[parentName];
      const optionValues = option.parentValues?.[parentName];
      return !selectedValue || (
        Array.isArray(optionValues)
          ? optionValues.includes(selectedValue)
          : optionValues === selectedValue
      );
    }),
  );
}

export function updateDependentFilterValues(
  currentValues: Record<string, string>,
  name: string,
  value: string,
  dependentFields: DependentFilterField[],
): Record<string, string> {
  const nextValues = { ...currentValues, [name]: value };
  const clearedFields = new Set<string>();
  let changed: boolean;
  do {
    changed = false;
    for (const field of dependentFields) {
      const selectedValue = nextValues[field.name];
      const parentWasCleared = field.dependsOn.some((parentName) => clearedFields.has(parentName));
      const isAvailable = filterDependentOptions(
        field.options,
        field.dependsOn,
        nextValues,
      ).some((option) => option.value === selectedValue);
      if (selectedValue && (parentWasCleared || !isAvailable)) {
        nextValues[field.name] = "";
        clearedFields.add(field.name);
        changed = true;
      }
    }
  } while (changed);
  return nextValues;
}
