/**
 * Plural forms (U13, D45). Hermes on Android does not list Intl.PluralRules as supported, so the
 * three languages have their own small rules for whole numbers.
 */

/** English: 1 set, 2 sets. */
export function pluralEn(n: number, one: string, other: string): string {
  return n === 1 ? one : other;
}

/** Polish: 1 seria; 2 to 4, 22 to 24 ... serie; 0, 5 to 21, 25 ... serii. */
export function pluralPl(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10;
  const h = n % 100;
  return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? few : many;
}

/** Russian: 1, 21, 31 подход; 2 to 4, 22 to 24 ... подхода; 0, 5 to 20, 25 ... подходов. */
export function pluralRu(n: number, one: string, few: string, many: string): string {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? few : many;
}
