/** Capitalize the first character of each word while retaining the rest of its casing. */
export function capitalizeWords(value: string) {
  return value.replace(/(^|[\s([{/-])([\p{L}\p{N}])/gu, (_match, boundary: string, first: string) =>
    `${boundary}${first.toLocaleUpperCase()}`,
  );
}
