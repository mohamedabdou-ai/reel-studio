// Where the words of a line stand, for drawings that place words one by one or put one of them in a box of its own. A browser sets a line of plain text right by itself.
import {ARABIC_LETTER, LATIN_LETTER} from '../core/digits.ts';

/** An English line is read from the left. An Arabic line, and a number alone, keep the right. */
export const directionOf = (line: string): 'rtl' | 'ltr' => (LATIN_LETTER.test(line) && !ARABIC_LETTER.test(line) ? 'ltr' : 'rtl');

/** The names of two English words or more in a line, as the places of their first and last word. A number, and a sign between two words, belong to the name they follow. */
export function namesIn(words: readonly string[]): [number, number][] {
  const names: [number, number][] = [];
  for (let first = 0; first < words.length; first += 1) {
    if (directionOf(words[first]) === 'rtl') continue;
    let last = first;
    for (let i = first + 1; i < words.length && !ARABIC_LETTER.test(words[i]); i += 1) if (/[A-Za-z0-9]/.test(words[i])) last = i;
    if (last > first) names.push([first, last]);
    first = last;
  }
  return names;
}
