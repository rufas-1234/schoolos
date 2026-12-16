export function matchesSearchWords(searchableText: string, search: string): boolean {
  const searchWords = search.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (searchWords.length === 0) return true;
  const searchableWords = new Set(
    searchableText.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [],
  );
  return searchWords.every((word) => searchableWords.has(word));
}
