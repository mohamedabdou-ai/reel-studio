import {line} from '../../engine/src/review-editor/library/cards.ts';
import {parseContent} from '../../engine/src/review-editor/library/content.ts';
import {ASK} from '../../engine/src/review-editor/library/placeholders.ts';

/** How the check judges what the browser measured. Nothing here needs a browser, so the rules themselves are tested. */
const W = 1080, H = 1920;

/** The creator's own texts a purpose may speak of. */
const parts = (point) => [point.label, point.detail, line(point)].filter(Boolean);
const every = ({points}) => points.flatMap(parts), first = ({points}) => every({points: points.slice(0, 1)}), before = ({points}) => every({points: points.slice(0, -1)});
/** What has left a chat that fills its screen. A chat of under fifty letters may lose nothing, so a design that hides a message with room to spare is still found. */
const read = (content) => ([content.headline, ...content.points.map(line)].join('').length < 50 ? [] : [content.headline, ...before(content)]);
/**
 * What a design does on purpose, or is known to do until it is mended. Each line sets aside one kind of finding on one card, with the reason, and only for the words it is about: `of` names texts
 * of the creator, `own` words of the design. A line with `font` holds only where another font than the style's own is checked. The list is kept short, and a run over the style reports a line it
 * did not need.
 */
export const ON_PURPOSE = [
  ...['cut', 'behind', 'faint', 'lost'].map((kind) => ({card: 'chat-thread:bubbles', kind, of: read, why: 'when the answers fill the screen the oldest one leaves it at the top, under the name of the chat, after it was read'})),
  ...['cut', 'lost'].map((kind) => ({card: 'chat-thread:notifications', kind, of: read, why: 'when the screen is full the oldest notification leaves it at the end of the stack, after it was read'})),
  ...['cut', 'behind'].map((kind) => ({style: 'paper-collage', card: 'figures:slot', kind, own: /^[0-9٠-٩]$/, why: 'a split-flap digit is two halves, each cut at the hinge that lies over them'})),
  {style: 'calligraphic-receipts', card: 'comparison', kind: 'behind', of: first, why: 'a brush stroke crosses the old value out'},
  {style: 'magazine-interview', card: 'comparison', kind: 'unread', own: /^(قبل|BEFORE)$/i, why: 'the old side fades when the new one lands'},
  ...['cut', 'behind', 'lost'].map((kind) => ({style: 'liquid-glass', card: 'token-lens', kind, of: (content) => [...before(content), ASK.detail], why: 'the lens stands on the last group, and its rim cuts and covers the ones that were named already'})),
  ...['cut', 'behind'].map((kind) => ({style: 'liquid-glass', card: 'token-lens', kind, own: /^0\d$/, why: 'the lens stands on the last group, and its rim cuts and covers the numbers of the others'})),
  ...['web', 'chat'].map((page) => ({style: 'liquid-glass', card: `proof-screen:${page}`, kind: 'faint', of: first, why: 'the sentence rises over the line below it, which was read when the page came in'})),
  {style: 'section-deck', card: 'comparison', kind: 'faint', of: first, why: 'the old side fades when the new one lands'},
  ...['grid-glide', 'documentary', 'layered-speaker'].map((style) => ({style, card: 'statement', kind: 'over', font: true, of: ({headline, keyword}) => [headline, keyword].filter(Boolean), why: 'to be mended: in another font the marks on top of a large word can touch the small line above it'})),
  ...['magazine-interview', 'grid-glide', 'documentary', 'layered-speaker'].map((style) => ({style, card: 'message-board', kind: 'lost', of: before, why: 'the board closes on its last card, and the others were read before that'})),
];

const light = (color) => { const [r, g, b] = color.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const apart = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), mean = (points) => [0, 1, 2].map((i) => points.reduce((sum, point) => sum + point[i], 0) / points.length);
const pointsOf = (strip) => Array.from({length: strip.length / 3}, (_, i) => strip.slice(i * 3, i * 3 + 3)), few = (list, share) => list.slice(0, Math.max(1, Math.round(list.length * share)));
/** What stands behind a word: the quarter of the points that is farthest from the word's own colour, since the rest is letters. */
const groundOf = (own, points) => mean(few([...points].sort((a, b) => apart(light(own), light(b)) - apart(light(own), light(a))), 0.25));
const through = ([r, g, b, alpha], ground) => [r, g, b].map((v, i) => v * alpha + ground[i] * (1 - alpha));
/** Letters painted with a picture, or drawn on a canvas, have no colour to ask. */
const unpainted = ([, , , alpha]) => alpha < 0.02;
/**
 * How far a word stands out from what is behind it. `strips` are the points of the picture inside its letters' box, cut along the word, because a word can run from a dark ground onto a light one:
 * its worst strip speaks.
 */
export const ratioOf = (color, strips) => Math.min(...strips.map((strip) => {
  const points = pointsOf(strip);
  // The darkest and the lightest tenth are the letters and the ground, whichever is which.
  if (unpainted(color)) { const inOrder = points.sort((a, b) => light(a) - light(b)); return apart(light(mean(few(inOrder, 0.1))), light(mean(few(inOrder.reverse(), 0.1)))); }
  const ground = groundOf(color.slice(0, 3), points); return apart(light(through(color, ground)), light(ground));
}));
/** The share of the points of a word's box that are nearer to its own colour than to the ground, so letters that a layer hides are found although the page says they are there. */
export function inkedOf(color, strips) {
  if (unpainted(color)) return null;
  const points = strips.flatMap(pointsOf), ground = groundOf(color.slice(0, 3), points), own = through(color, ground), far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  return points.filter((point) => far(point, own) < far(point, ground)).length / points.length;
}

/** A dash or a minus fills its own box, so nothing in it tells the sign from its ground. */
const written = ({text}) => /[\p{L}\p{N}]/u.test(text);
const flat = (text) => text.replace(/\s+/g, ' ').trim(), spaced = (text) => ` ${flat(text.replace(/[\s:،؛,.]+/g, ' '))}`;
/** Whether the creator wrote this. Whole words only, because the 1 of a step is not the 10 he wrote. */
const isHis = (text, typed) => Boolean(flat(text)) && `${spaced(typed)} `.includes(`${spaced(text)} `);
/** Letters and digits alone, in one form: a design may set a word letter by letter, stretch it, part the thousands of a number or write them in Arabic digits. */
const letters = (text) => text.replace(/[٠-٩]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0x630)).replace(/[^\p{L}\p{M}\p{N}]|ـ/gu, '').toLowerCase();
/** The words a scene took from the creator and `shown`, all that is written in its picture, does not hold: one answer for each text that lost some. */
export function lostWords(shown, words, typed) {
  const all = letters(shown.join(''));
  return [...new Set(words)].filter((text) => isHis(text, typed)).map((text) => flat(text).split(' ').filter((word) => !all.includes(letters(word))).join(' ')).filter(Boolean);
}

/** Pixels of the 1080 by 1920 frame: the soft edge of the type may pass the frame, a clipping box may shave a line, and two words may touch at their ends. */
const EDGE = 3, SHAVE = 5, TOUCH = 12;
/** The contrast under which a word is lost in what stands behind it, for ordinary letters and for large ones, and the size in pixels of the frame under which a phone does not show it. */
const lost = (size) => size >= THICK ? 1.6 : 2.2, TINY = 20, THICK = 40;
/** The width that is left of letters pressed together to fit their line, as a share of their own. */
const PRESSED = 0.6;
/** No design sets a word closer to the side of the picture than 45 pixels, so one at half that has left its place. */
const SIDE = 24;
/** The least share of a word's box its letters fill: the thinnest large ones of the studio fill three points of a hundred. */
const THERE = 0.02;
/**
 * What is wrong with one drawn card: words outside the picture or at its very side, past the plate they stand on, cut, behind a shape, on other words or a small drawing, pressed together, lost in
 * their ground, too small, faint, missing, or an English name read from its end. `words` are the texts of the scene, so a
 * sentence its design breaks in pieces is not read as two. `typed` is what the creator wrote and `promised` what the card adds in his name (his account, the word he asks for): only these must be
 * there and large enough, and a kicker that repeats the title may be small.
 */
export function findings(drawn, words = [], typed = '', promised = []) {
  if (drawn === 'failed' || drawn === 'empty' || !drawn.length) return [{kind: drawn === 'failed' ? 'failed' : 'empty', by: 0, text: []}];
  const everything = drawn; drawn = drawn.filter(({faint}) => !faint);
  const whole = words.map(flat), out = [], tall = (item) => item.bottom - item.top, area = (item) => (item.right - item.left) * tall(item), all = [typed, ...promised].join('\n'), his = ({text}) => isHis(text, all);
  const pieces = (one) => one.words ?? [one], large = spaced(drawn.filter(({size}) => size >= TINY).map(({text}) => text).join(' ')); // a title that breaks its line is still one title
  // A word drawn on a canvas has no letters to read.
  if (!drawn.some(({kind}) => kind === 'ink')) for (const own of new Set([...words, ...promised])) {
    const [gone, dim] = [everything, drawn].map((items) => lostWords(items.map(({text}) => text), [own], all)[0]);
    if (gone ?? dim) out.push({kind: gone ? 'lost' : 'faint', by: (gone ?? dim).split(' ').length, text: [gone ?? dim], own});
  }
  for (const item of drawn) {
    if (written(item) && item.ratio < lost(item.size)) out.push({kind: 'unread', by: Math.round(item.ratio * 10) / 10, text: [item.text]});
    if (item.size < TINY && his(item) && !large.includes(spaced(item.text))) out.push({kind: 'small', by: item.size, text: [item.text]});
    const past = Math.max(-item.left, item.right - W, -item.top, item.bottom - H);
    const side = Math.min(item.left, W - item.right);
    if (past > EDGE) out.push({kind: 'out', by: Math.round(past), text: [item.text]});
    else if (side < SIDE) out.push({kind: 'edge', by: Math.round(side), text: [item.text]});
    if (item.cut > Math.max(SHAVE, 0.1 * (item.upright ? item.right - item.left : tall(item)))) out.push({kind: 'cut', by: Math.round(item.cut), text: [item.text]});
    if (item.narrow < PRESSED) out.push({kind: 'narrow', by: Math.round(item.narrow * 100), text: [item.text]});
    // A third of a line, or more than half of one of its words.
    const most = (key) => Math.max(0, ...pieces(item).map((word) => word[key] ?? 0)), hidden = Math.max(item.covered, most('covered'));
    if (item.covered > 0.3 || hidden > 0.5) out.push({kind: 'behind', by: Math.round(hidden * 100), text: [item.text]});
    if (most('crossed') > TOUCH && his(item)) out.push({kind: 'over', by: most('crossed'), text: [item.text, '(a small drawing)']});
    if (item.past > TOUCH && /\p{L}/u.test(item.text)) out.push({kind: 'past', by: item.past, text: [item.text]});
  }
  // Two lines set close share a quarter of their boxes at most; beyond that the letters touch. It is asked word by word, because in a slanted hand one word of a line climbs. The parts of one
  // sentence are set by one design as closely as its hand allows, up to half of a word, so they are found only when one stands on the other.
  const across = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left), along = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => {
    if (a.kind === 'ink' || b.kind === 'ink' || a.text === b.text) return;
    const together = whole.some((text) => text.includes(flat(a.text)) && text.includes(flat(b.text)));
    const by = Math.max(...pieces(a).flatMap((p) => pieces(b).map((q) => along(p, q) >= 0.3 * Math.min(tall(p), tall(q)) && (!together || across(p, q) * along(p, q) >= 0.6 * Math.min(area(p), area(q))) ? across(p, q) : 0)));
    if (by > TOUCH) out.push({kind: 'over', by: Math.round(by), text: [a.text, b.text]});
  }));
  // The words of an English name are read from the left in an Arabic line as well. A design that sets them one by one, or one of them in a box of its own, can turn them round: then the second stands right beside the first.
  const latin = drawn.flatMap((item) => item.latin ?? []), names = new Set([...typed.matchAll(/\b(?=([A-Za-z][A-Za-z0-9]*) +([A-Za-z][A-Za-z0-9]*))/g)].map(([, a, b]) => `${a} ${b}`.toLowerCase()));
  latin.slice(1).forEach((b, i) => { const a = latin[i], name = `${a.word} ${b.word}`; if (names.has(name.toLowerCase()) && a.left >= b.left && a.left - b.right <= tall(a) && along(a, b) >= 0.5 * Math.min(tall(a), tall(b))) out.push({kind: 'turned', by: Math.round(a.left - b.left), text: [name]}); });
  return out;
}

const holds = (text, piece) => `${spaced(text)} `.includes(`${spaced(piece)} `);
/** What a design cuts, covers or leaves out on purpose is not in the picture of the video either. */
const HIDING = ['cut', 'behind', 'faint', 'lost'];
/** Words that are gone name the text they are gone from, and the last point may not be that text. A piece that is still drawn is looked for in the texts themselves. */
const speaksOf = (entry, {style, card, font}, found, content) => {
  if (entry.card !== card || (entry.style && entry.style !== style) || (entry.font && !font) || !(entry.kind === found.kind || (found.kind === 'hidden' && HIDING.includes(entry.kind)))) return false;
  const texts = entry.of?.(content) ?? [], own = (text) => Boolean(entry.own?.test(flat(text))), within = (list, text) => list.some((one) => holds(one, text));
  return (!entry.own || found.text.some(own)) && found.text.every((text) => own(text) || (found.own === undefined ? within(texts, text) : within(texts, found.own) && !within(every({points: content.points.slice(-1)}), found.own)));
};
/** These findings of one card, apart from what its design does on purpose. */
function setAside(at, all, typed) {
  const content = parseContent(typed), used = [], meant = all.filter((found) => { const entry = ON_PURPOSE.find((e) => speaksOf(e, at, found, content)); if (entry) used.push(entry); return entry; });
  return {...at, faults: all.filter((found) => !meant.includes(found)), meant, used: [...new Set(used)]};
}
export const judge = (at, drawn, words, typed = '', promised = []) => setAside(at, findings(drawn, words, typed, promised), typed);
/** What the drawn frame of the video says about the words of the scene: each must be measured, stand out from its ground and, where its lines are thick enough to tell, be there at all. */
export const judgeVideo = (at, drawn, typed = '') => setAside(at, drawn.filter((item) => !item.caption && !item.faint && written(item)).flatMap(({text, ratio, inked, size, left, right, top, bottom}) => {
  if (ratio === undefined) return [{kind: 'unmeasured', by: 0, text: [text]}];
  if (ratio < lost(size)) return [{kind: 'unread', by: Math.round(ratio * 10) / 10, text: [text]}];
  // A box narrower than it is high can hold a single dot, which is no measure of its line.
  return size >= THICK && right - left > bottom - top && inked !== null && inked < THERE ? [{kind: 'hidden', by: Math.round(inked * 100), text: [text]}] : [];
}), typed);
/** The purposes that no card of these styles needed. */
export const unused = (judged, styles) => ON_PURPOSE.filter((entry) => !entry.font && (!entry.style || styles.includes(entry.style)) && !judged.some(({used}) => used.includes(entry)));

/** Words and drawings of the scene that stand on the words of the caption. `items` is all that is written in the preview; the caption's own are marked. */
export function onCaption(items) {
  const own = items.filter(({caption}) => caption), found = [];
  for (const item of items) if (!item.caption) for (const line of own) {
    const across = Math.min(item.right, line.right) - Math.max(item.left, line.left), rows = item.kind === 'ink' ? item.rows.filter((row) => row > line.top && row < line.bottom) : null;
    const along = rows ? (rows.at(-1) ?? 0) - (rows[0] ?? 0) : Math.min(item.bottom, line.bottom) - Math.max(item.top, line.top);
    if (across > EDGE && along > EDGE) { found.push({kind: 'caption', by: Math.round(along), text: [item.text, line.text]}); break; }
  }
  return found;
}

/** Pixels of the frame a word may stand aside in the video: the card and the preview are drawn in different sizes, and letters are set on whole points of the screen. */
const ASIDE = 8;
/** How a word is dressed, and what of it differs in the video. Both are asked in the units of the frame, so only a rounding stands between them. */
const DRESS = {
  colour: ({color}, other) => color && color.some((v, i) => Math.abs(v - other.color[i]) > (i < 3 ? 12 : 0.1)) && [color, other.color].map((c) => c.map((v) => Math.round(v * 100) / 100).join(' ')),
  face: ({face}, other) => face !== other.face && [face, other.face],
  size: ({size}, other) => Math.abs(size - other.size) > Math.max(1, size * 0.03) && [size, other.size],
};
const dressOf = (item, other) => Object.entries(DRESS).flatMap(([name, differs]) => { const both = differs(item, other); return both ? [`${name} ${both[0]}, in the video ${both[1]}`] : []; });
/** What the video shows in another place than the card or dressed otherwise, and what only one of the two shows. The caption belongs to the video alone. */
export function moved(card, video) {
  if (!Array.isArray(card)) return [{kind: 'missing', by: 0, text: []}];
  const shown = video.filter(({caption}) => !caption), SIDES = ['left', 'right', 'top', 'bottom'], aside = (a, b) => Math.max(...SIDES.map((side) => Math.abs(a[side] - b[side])));
  const same = (item, list) => list.filter(({text, kind}) => text === item.text && kind === item.kind), nearest = (item, list) => Math.min(...same(item, list).map((other) => aside(item, other)));
  return [
    ...card.flatMap((item) => { const by = nearest(item, shown); return by === Infinity ? [{kind: 'missing', by: 0, text: [item.text]}] : by > ASIDE ? [{kind: 'moved', by: Math.round(by), text: [item.text]}] : []; }),
    // A word may stand on its own shadow, so one copy in the same dress is enough.
    ...card.flatMap((item) => { const here = same(item, shown).filter((other) => aside(item, other) <= ASIDE).map((other) => dressOf(item, other)); return here.length && here.every((off) => off.length) ? here[0].map((off) => ({kind: 'dress', by: 0, text: [item.text, off]})) : []; }),
    ...shown.flatMap((item) => nearest(item, card) === Infinity ? [{kind: 'extra', by: 0, text: [item.text]}] : []),
  ];
}

/** The share of points in which a card's picture may differ from the video's: two sizes of one picture differ at the edges of thin lines, by a tenth at most. */
const LOOKALIKE = 0.12;
export const apartInPicture = (off) => off > LOOKALIKE ? [{kind: 'picture', by: Math.round(off * 100), text: []}] : [];
/** What the editor's page still gives the film, one finding for each place, with one example. */
export const leaning = (list) => [...Map.groupBy(list, ({place}) => place)].map(([place, all]) => ({kind: 'page', by: all.length, text: [`${place}: ${all[0].tag} ${all[0].name} is ${all[0].here}, not ${all[0].bare}`]}));

/** Milliseconds the design promised, each the slowest it measured on a quiet computer. */
export const PROMISED = {open: 1700, words: 1600, key: 9, typing: 123, first: 539, redraw: 70, click: 400};
/** What took more than twice as long as promised, or was not measured. */
export const slow = (took) => Object.entries(PROMISED).flatMap(([name, ms]) => !(took[name] <= ms * 2) ? [{kind: 'slow', name, ms: took[name], most: ms * 2}] : []);

/** The longest text that was clean, as long as every shorter one was too. */
export function longestClean(trials) {
  const inOrder = [...trials].sort((a, b) => a.length - b.length || a.clean - b.clean), fault = inOrder.findIndex(({clean}) => !clean), clean = (fault < 0 ? inOrder : inOrder.slice(0, fault)).filter(({length}) => fault < 0 || length < inOrder[fault].length);
  return clean.at(-1)?.length ?? null;
}
/** The fields of a text that these faults speak of, on a card that writes a point in two parts or on one line. Words that belong to the design, or to nobody, point at every field. */
export function fieldsOf(faults, content, lines = false) {
  const texts = faults.flatMap(({text}) => text.map(flat)).filter(Boolean);
  const all = {headline: [content.headline], ...(lines ? {line: content.points.map(line)} : {label: content.points.map(({label}) => label), detail: content.points.map(({detail}) => detail)})};
  const found = Object.keys(all).filter((field) => all[field].some((own) => texts.some((text) => flat(own).includes(text))));
  return found.length ? found : Object.keys(all);
}
/** A tenth less text in these fields. The number of points stays. */
export const tightened = (limit, fields = Object.keys(limit)) => Object.fromEntries(Object.entries(limit).map(([field, value]) => [field, field === 'points' || !fields.includes(field) ? value : Math.floor(value * 0.9)]));
