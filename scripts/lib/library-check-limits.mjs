import {CARDS} from '../../engine/src/review-editor/library/cards.ts';
import {STYLE_IDS} from '../../engine/src/styles/registry.ts';

/** The styles that draw the shared meanings in shapes of their own. */
const FULL = ['section-deck', 'kinetic-paper', 'calligraphic-receipts', 'paper-collage', 'liquid-glass', 'magazine-interview'];
/** Cards a style could draw and the library does not offer, with the reason. A card is offered when limits.json has a line for it. */
export const HELD_BACK = [
  {styles: ['calligraphic-receipts'], cards: ['claim-proof', 'count'], why: 'Arabic titles start from the left side of the column, where the pen ring goes round an empty place and the words run under the small label'},
  {styles: ['kinetic-paper'], cards: ['checklist:missing'], why: 'its stamp lands on the words of the list'},
  {styles: FULL, section: 'general', why: 'the style has a shape of its own for the same meaning, and the general one looks foreign beside it'},
];
export const heldBack = (style, card, section) => HELD_BACK.find((line) => line.styles.includes(style) && (line.cards ? line.cards.includes(card) : line.section === section));

/** The numbers of one style after a new measure: of the whole style, or of these cards only. */
export const renewed = (old, measured, cards) => cards ? {...Object.fromEntries(Object.entries(old).filter(([key]) => !cards.includes(key))), ...measured} : measured;

const FIELDS = ['headline', 'keyword', 'label', 'detail', 'line', 'points'];
/** The file of limits: one card a line, everything in one order, so a new measure reads as a short change. */
export function limitsFile(all) {
  const inOrder = (order, map) => order.filter((key) => key in map), line = (limit) => `{${inOrder(FIELDS, limit).map((field) => `"${field}": ${limit[field]}`).join(', ')}}`;
  const styles = inOrder(STYLE_IDS, all).map((style) => `  "${style}": {\n${inOrder(CARDS.map(({key}) => key), all[style]).map((key) => `    "${key}": ${line(all[style][key])}`).join(',\n')}\n  }`);
  return `{\n${styles.join(',\n')}\n}\n`;
}
