/** Convert headings to sentence case without flattening acronyms or mixed-case names. */
export function sentenceCase(value: string) {
  let cursor = 0;
  let startOfSentence = true;

  return value.replace(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’/-]*/gu, (word, offset: number) => {
    const between = value.slice(cursor, offset);
    if (/[.!?](?:["'”’)]*)\s*$/.test(between)) startOfSentence = true;
    cursor = offset + word.length;

    const hasMixedCase = /\p{Ll}\p{Lu}/u.test(word);
    const isShortAcronym = word.length <= 5 && word === word.toLocaleUpperCase();
    let result: string;
    if (startOfSentence) {
      result = hasMixedCase
        ? word[0].toLocaleUpperCase() + word.slice(1)
        : word[0].toLocaleUpperCase() + word.slice(1).toLocaleLowerCase();
    } else if (hasMixedCase || isShortAcronym) {
      result = word;
    } else {
      result = word.toLocaleLowerCase();
    }
    startOfSentence = false;
    return result;
  });
}
