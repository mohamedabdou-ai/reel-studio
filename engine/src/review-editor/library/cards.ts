import type { EditScene } from "../../prepared-edit/schema.ts";
import { kashidaSlots } from "../../arabic/kashida.ts";
import { LATIN_LETTER } from "../../core/digits.ts";
import { plainUnit, sameUnit, trimWord, wordsOf, rangeOf, type Content, type Figure, type Point } from "./content.ts";
import { ASK } from "./placeholders.ts";

export type Group = "strong" | "steps" | "numbers" | "compare" | "proof" | "chat" | "ending";
export type Need = { ask: "text" | "number" | "share" | "two-numbers" | "one-unit" | "two-points" | "one-whole" | "scores" | "two-words" | "arabic-word" | "account" | "no-detail" }
  | { ask: "points"; min: number } | { ask: "fewer-points" | "fewer-words" | "shorter" | "shorter-word" | "shorter-point" | "shorter-detail" | "whole-number" | "smaller-number" | "fewer-decimals"; max: number };
export type Facts = { style: string; cta: string | null; handle: string | null; name: string | null; section: number; at: (seconds: number) => number; spread: (count: number, first: number, last: number) => number[] };
export type Card = { key: string; name: string; group: Group; family: string; shape?: Readonly<Record<string, string>>; ending?: "comment" | "follow"; fixed?: readonly string[]; /** Writes each point on one line, as it was typed. */ lines?: true;
  need?: (content: Content, facts: Facts) => Need | null; fill: (template: any, content: Content, facts: Facts) => Record<string, unknown> };

const point = (c: Content, i: number) => ({ label: c.points[i]?.label || ASK.point[i], detail: c.points[i]?.detail || ASK.detail });
const three = <T,>(make: (i: number) => T): T[] => [0, 1, 2].map(make);
/** A point as it was typed, on one line. */
export const line = (p: Point): string => (p.detail ? `${p.label}: ${p.detail}` : p.label);
/** What stands beside a big number: «ساعات», «%», «من 10». */
const besideNumber = (c: Content) => { const unit = c.number!.word || c.number!.unit; return unit ? { unit } : {}; };
const suffix = (c: Content) => (c.number?.unit === "%" ? "%" : "");
/** The amount as it was typed, its unit included: «$500», «3 ساعات ونصف», «7 من 10». */
const typed = (n: Figure): string => (!n.unit || n.unit === "%" || n.raw.includes(n.unit) ? n.raw : `${n.raw} ${n.unit}`);
/** The sentence cut into pieces of at most `size` words. */
const pieces = (words: string[], size: number): string[][] => Array.from({ length: Math.ceil(words.length / size) }, (_, i) => words.slice(i * size, (i + 1) * size));

type NeedOf = NonNullable<Card["need"]>;
/** Whether a drawing can hold these numbers: their size, then their decimals. */
const holds = (values: readonly number[], max: number, decimals: number): Need | null =>
  values.some((value) => value > max) ? { ask: "smaller-number", max } : values.some((value) => Number(value.toFixed(decimals)) !== value) ? { ask: "fewer-decimals", max: decimals } : null;
const number = (max: number, decimals: number): NeedOf => (c) => (c.number ? holds([c.number.value], max, decimals) : { ask: "number" });
const wholeNumber = (max: number): NeedOf => (c) => (!c.number ? { ask: "number" } : Number.isInteger(c.number.value) && c.number.value <= max ? null : { ask: "whole-number", max });
const points = (min: number, max: number): NeedOf => (c) => (c.points.length < min ? { ask: "points", min } : c.points.length > max ? { ask: "fewer-points", max } : null);
const twoPoints: NeedOf = (c) => (c.points.length === 2 ? null : { ask: "two-points" });
/** Three hours beside ten minutes, or 3 of 5 beside 8 of 10, would draw a false comparison: both values carry the same unit and the same whole. */
const twoValues = (max: number, decimals: number): NeedOf => (c) => {
  if (c.points.length > 2) return { ask: "two-points" };
  const [a, b] = c.points.map((p) => p.number);
  if (!a || !b) return { ask: "two-numbers" };
  if (!sameUnit(a.unit, b.unit)) return { ask: "one-unit" };
  return a.unit !== "%" && a.max !== b.max ? { ask: "one-whole" } : holds([a.value, b.value, a.max ?? 0], max, decimals);
};
const values = (c: Content) => c.points.map((p) => ({ label: p.name, value: p.number!.value }));
/** One unit for both values. Where Arabic counts them in two forms («5 آلاف», «20 ألف») the plain word suits both. */
const sharedUnit = (c: Content): string => { const [a, b] = c.points.map((p) => p.number!.word || p.number!.unit); return a === b ? a : plainUnit(a); };
/** The top of a shared scale, when the words give one: a hundred for percentages, ten in «8 من 10». */
const sharedWhole = (c: Content): number | null => (c.points.every((p) => p.number!.max) ? c.points[0].number!.max : null);
const cents = (n: number) => Math.round(n * 100);

/** The sentence as lines of a glide scene: short leading lines and the picked word as the big one. Lines hold four words, up to six when the sentence is long. */
function glideLines(c: Content, x: Facts, most: number, hero: boolean) {
  const words = wordsOf(c.headline), at = hero ? rangeOf(c.headline, c.keyword) : null;
  const cut = (size: number): (readonly ["lead" | "hero", string[]])[] => at
    ? [...pieces(words.slice(0, at.from), size).map((w) => ["lead", w] as const), ["hero", words.slice(at.from, at.to + 1)] as const, ...pieces(words.slice(at.to + 1), size).map((w) => ["lead", w] as const)]
    : pieces(words, size).map((w) => ["lead", w] as const);
  const parts = [4, 5, 6].map(cut).find((lines) => lines.length <= most) ?? cut(6);
  let clock = 0.2;
  // A word rises every 7 thirtieths of a second (the family's own rhythm); the next line starts a beat after the last word.
  return { end: () => clock, lines: parts.map(([role, w]) => { const start = clock; clock += w.length * (7 / 30) + 0.15; return { words: w, role, at: x.at(start), cadence: 7 }; }) };
}
const CUT = { enter: { kind: "cut" }, exit: { kind: "cut" } } as const;

/** One Arabic word of the picked pair; the kashida needs a joint it can lengthen. */
const arabicWord = (c: Content, fits: (word: string) => boolean = () => true): string | null =>
  wordsOf(c.keyword).map(trimWord).filter((word) => /^[\p{Script=Arabic}\p{M}]+$/u.test(word) && fits(word)).sort((a, b) => b.length - a.length)[0] ?? null;
const stretches = (word: string) => kashidaSlots(word).length > 0;
/** The pen and the letters come from the right, as Arabic is written: a pick with an English word in it would be written from its end. */
const fromTheRight: NeedOf = (c) => (LATIN_LETTER.test(c.keyword) ? { ask: "arabic-word" } : null);
const otherWord = (c: Content): string | null => { const at = rangeOf(c.headline, c.keyword); return wordsOf(c.headline).filter((_, i) => !at || i < at.from || i > at.to).map(trimWord).find((word) => word.length > 2 && /^[\p{L}\p{M}]+$/u.test(word)) ?? null; };
const move = (id: string, name: string, backdrop: "girih" | "sunburst", more: Partial<Pick<Card, "need" | "fixed">> & { data?: (c: Content) => Record<string, unknown> } = {}): Card => ({
  key: `arabic-type:${id}`, name, group: "strong", family: "arabic-type", shape: { move: id }, ...(more.need ? { need: more.need } : {}), ...(more.fixed ? { fixed: more.fixed } : {}),
  fill: (_template, c) => ({ move: id, text: c.keyword, backdrop, ...more.data?.(c) }),
});

const account: NeedOf = (_c, x) => (x.handle ? null : { ask: "account" });

/** A line as up to six short tokens; short words travel together so nothing is dropped. */
function tokens(text: string): string[] {
  const out: string[] = [], words = wordsOf(text), size = Math.ceil(words.length / 6);
  for (const part of pieces(words, Math.max(1, size))) out.push(part.join(" "));
  return out;
}

/** The sentence in one to three pieces that read above, right and left of the head. */
function around(headline: string): string[] {
  const words = wordsOf(headline), count = headline.length <= 26 ? Math.min(2, words.length) : Math.min(3, words.length);
  return pieces(words, Math.ceil(words.length / count)).map((part) => part.join(" "));
}

export const GROUPS: readonly (readonly [Group, string])[] = [["strong", "جملة قوية"], ["steps", "خطوات"], ["numbers", "أرقام"], ["compare", "مقارنة"], ["proof", "إثبات"], ["chat", "محادثة"], ["ending", "ختام"]];
export const CARDS: readonly Card[] = [
  { key: "intro", name: "افتتاحية بعنوان كبير", group: "strong", family: "intro",
    fill: (_t, c, x) => ({ kicker: c.keyword, title: c.headline, caption: c.headline,
      // The receipts drawing prints this line under «المصدر», so one of the creator's points there would become a claim.
      subtitle: x.style === "calligraphic-receipts" ? ASK.source : c.points.length === 1 ? line(c.points[0]) : c.points.map((p) => p.label).join(" · ") || ASK.subtitle }) },
  { key: "figures:ring", name: "رقم داخل دائرة", group: "numbers", family: "figures", shape: { variant: "ring" },
    need: (c) => (!c.number ? { ask: "number" } : c.number.max ? holds([c.number.value, c.number.max], 999_999_999, 6) : { ask: "share" }),
    fill: (_t, c) => ({ variant: "ring", value: c.number!.value, max: c.number!.max, label: c.number!.beside, ...(c.number!.unit && c.number!.unit !== "%" ? { unit: c.number!.unit } : {}) }) },
  { key: "statement", name: "جملة فوق صورتك", group: "strong", family: "statement", fill: (_t, c) => ({ kicker: c.keyword, title: c.headline }) },
  { key: "process", name: "خطوات مترابطة", group: "steps", family: "process", need: points(2, 3),
    fill: (_t, c) => ({ title: c.headline, caption: c.headline, steps: three((i) => ({ title: point(c, i).label, detail: point(c, i).detail })) }) },
  ...(["blueprint", "missing"] as const).map((variant): Card => ({ key: `checklist:${variant}`, name: variant === "missing" ? "قائمة ناقصة" : "قائمة مكتملة", group: "steps", family: "checklist", shape: { variant }, need: points(2, 3),
    fill: (t, c, x) => ({ kicker: c.keyword, title: c.headline, variant, items: three((i) => ({ ...point(c, i), atFrame: t.items?.[i]?.atFrame ?? x.spread(3, 0.67, 2.53)[i] })) }) })),
  { key: "count", name: "عدّاد فوق صورتك", group: "numbers", family: "count", fixed: ["بالأرقام"], need: wholeNumber(999_999),
    fill: (t, c, x) => ({ rollFrame: t.rollFrame ?? x.at(0.67), rollDuration: t.rollDuration ?? Math.max(1, x.at(1.33)), unitFrame: t.unitFrame ?? x.at(1.67),
      kicker: "بالأرقام", title: c.number!.beside, value: c.number!.value, suffix: suffix(c), unit: c.number!.word || c.keyword }) },
  ...(["bubbles", "notifications"] as const).map((variant): Card => ({ key: `chat-thread:${variant}`, name: variant === "bubbles" ? "محادثة" : "إشعارات الهاتف", group: "chat", family: "chat-thread", shape: { variant }, lines: true, need: points(0, 3),
    fill: (_t, c, x) => { const said = [c.headline, ...(c.points.length ? c.points.map(line) : [variant === "bubbles" ? ASK.reply : ASK.notification])], at = x.spread(said.length, 0.4, Math.min(2.6, 0.4 + 1.07 * (said.length - 1)));
      return { variant, title: c.keyword, messages: said.map((text, i) => ({ from: variant === "bubbles" && i % 2 ? "me" : "them", text, at: at[i] })) }; } })),
  ...(["web", "chat"] as const).map((page): Card => ({ key: `proof-screen:${page}`, name: page === "web" ? "صفحة موقع" : "صفحة محادثة", group: "proof", family: "proof-screen", shape: { page }, lines: true, need: points(0, 3),
    fill: (_t, c) => ({ page, title: c.keyword, blocks: [{ kind: "heading", text: c.headline }, ...(c.points.length ? c.points.map(line) : [ASK.explain]).map((text) => ({ kind: "text", text }))], focus: 0, path: "focus" }) })),
  { key: "figures:counter", name: "رقم كبير يعدّ", group: "numbers", family: "figures", shape: { variant: "counter" }, need: number(999_999_999, 6),
    fill: (_t, c) => ({ variant: "counter", value: c.number!.value, label: c.number!.beside, ...besideNumber(c) }) },
  { key: "comparison", name: "قبل وبعد", group: "compare", family: "comparison", need: twoPoints,
    fill: (_t, c) => ({ title: c.headline, caption: c.headline, beforeTitle: point(c, 0).label, beforeDetail: point(c, 0).detail, afterTitle: point(c, 1).label, afterDetail: point(c, 1).detail }) },
  { key: "figures:slot", name: "رقم يدور ويثبت", group: "numbers", family: "figures", shape: { variant: "slot" }, need: wholeNumber(999_999_999),
    fill: (_t, c) => ({ variant: "slot", value: c.number!.value, label: c.number!.beside, ...besideNumber(c) }) },
  { key: "proof", name: "رقم ومصدره", group: "proof", family: "proof", need: wholeNumber(999_999),
    // It has no place for a unit, and a film never draws its `caption`: the whole sentence stands above the number and says what it counts.
    fill: (_t, c) => ({ label: c.headline, value: c.number!.value, suffix: suffix(c), source: ASK.numberSource, caption: c.headline }) },
  { key: "figures:bars", name: "رقمان متجاوران", group: "compare", family: "figures", shape: { variant: "bars" }, need: twoValues(999_999_999, 6),
    fill: (_t, c) => ({ variant: "bars", label: c.headline, bars: values(c), ...(sharedUnit(c) ? { unit: sharedUnit(c) } : {}), ...(sharedWhole(c) ? { max: sharedWhole(c) } : {}) }) },
  { key: "meter-receipt", name: "مقياسان", group: "compare", family: "meter-receipt", need: twoValues(999_999, 2),
    fill: (_t, c, x) => { const v = values(c), top = Math.max(...v.map((item) => item.value)); return { kicker: c.keyword, title: c.headline, rows: v.map((item, i) => ({ ...item, atFrame: x.at([0.27, 0.93][i]) })),
      maximum: sharedWhole(c) ?? (top || 1), unit: sharedUnit(c) || ASK.unit, source: ASK.numberSource }; } },
  { key: "token-lens", name: "كلمات تحت العدسة", group: "steps", family: "token-lens", need: points(1, 3),
    fill: (_t, c, x) => { const at = x.spread(c.points.length, 0.2, 0.2 + 0.6 * (c.points.length - 1)); return { kicker: c.keyword, title: c.headline, footer: ASK.footer,
      groups: c.points.map((p, i) => ({ label: p.label, tokens: p.detail ? tokens(p.detail) : [ASK.detail], atFrame: at[i] })), lens: { groupIndex: c.points.length - 1, tokenIndex: 0, atFrame: at[c.points.length - 1] + x.at(0.53) } }; } },
  { key: "ticket-offer", name: "تذكرة عرض", group: "strong", family: "ticket-offer", fixed: ["العرض"], lines: true, need: points(0, 2),
    fill: (_t, c, x) => ({ kicker: c.keyword, title: c.headline, footer: c.points[1] ? line(c.points[1]) : ASK.terms,
      ticket: { label: "العرض", value: c.number ? typed(c.number) : c.keyword, detail: c.points[0] ? line(c.points[0]) : ASK.offer, atFrame: x.at(0.4) } }) },
  { key: "comment-stack", name: "تعليقات المتابعين", group: "chat", family: "comment-stack", need: points(1, 3),
    fill: (_t, c, x) => { const at = x.spread(c.points.length, 0.33, 0.33 + 0.7 * (c.points.length - 1)); return { kicker: c.keyword, title: c.headline, keyword: x.cta ?? c.keyword, prompt: ASK.prompt,
      // A comment is somebody's words: without a typed name the card asks whose they are.
      comments: c.points.map((p, i) => ({ author: p.detail ? p.label : ASK.author, text: p.detail || p.label, atFrame: at[i] })) }; } },
  { key: "message-board", name: "لوحة رسائل", group: "steps", family: "message-board", need: points(2, 6),
    fill: (t, c) => { const shown = c.points.length < 3 ? three((i) => c.points[i] ?? { label: ASK.point[i], detail: "" }) : c.points;
      const { gatherFrame, gatherDurationFrames, focusFrame, focusDurationFrames } = t; return { gatherFrame, gatherDurationFrames, focusFrame, focusDurationFrames, focusIndex: c.points.length - 1,
        initialTitle: c.headline, boardTitle: c.headline, focusTitle: c.headline, closingTitle: c.headline,
        items: shown.map((p, i) => ({ id: `p${i + 1}`, label: p.label, ...(p.detail ? { detail: p.detail } : {}) })) }; } },
  { key: "claim-proof", name: "ادعاء وإيصال", group: "compare", family: "claim-proof", fixed: ["الفرق"],
    need: (c, x) => twoValues(999_999, 2)(c, x) ?? (wordsOf(c.headline).length > 4 ? { ask: "fewer-words", max: 4 } : null),
    fill: (t, c) => { const v = values(c); return { claim: wordsOf(c.headline), keyIndex: rangeOf(c.headline, c.keyword)?.to ?? 0, rows: v, diff: { label: "الفرق", value: Math.abs(cents(v[0].value) - cents(v[1].value)) / 100 },
      unit: sharedUnit(c) || ASK.unit, note: ASK.numberSource, claimFrame: t.claimFrame ?? 4, receiptFrame: t.receiptFrame ?? 14, totalFrame: t.totalFrame ?? 54 }; } },
  { key: "verdict", name: "تقييم وحكم", group: "proof", family: "verdict",
    need: (c, x) => points(2, 4)(c, x) ?? (c.points.every((p) => p.number?.max && p.number.unit !== "%") ? null : { ask: "scores" }),
    fill: (_t, c, x) => { const at = x.spread(c.points.length, 0.8, 1.65); return { question: c.headline, rows: c.points.map((p, i) => ({ label: p.name, value: p.number!.value, outOf: p.number!.max, atFrame: at[i] })), verdict: ASK.verdict, verdictFrame: x.at(2.25) }; } },
  { key: "glide-chapter", name: "عنوان فصل", group: "strong", family: "glide-chapter", need: (c) => (wordsOf(c.keyword).length > 2 ? { ask: "fewer-words", max: 2 } : null),
    fill: (_t, c) => ({ ordinal: c.keyword, heroAt: 0, ...CUT }) },
  { key: "glide-lines", name: "أسطر متحركة", group: "strong", family: "glide-lines", fill: (_t, c, x) => ({ lines: glideLines(c, x, 5, true).lines, grid: false, ...CUT }) },
  { key: "layered-speaker", name: "كلمات حول رأسك", group: "strong", family: "layered-speaker",
    fill: (_t, c, x) => { const parts = around(c.headline), places = (["above", "right", "left"] as const).slice(parts.length === 3 ? 0 : 1); return { words: parts.map((text, i) => ({ place: places[i], text, atFrame: x.at(0.2 + 0.6 * i) })) }; } },
  { key: "chapter-quote", name: "اقتباس بفصل", group: "proof", family: "chapter-quote",
    fill: (_t, c, x) => ({ chapter: String(x.section).padStart(2, "0"), title: c.keyword, quote: c.headline, speaker: x.name ?? ASK.speaker, role: x.handle ?? ASK.role, quoteFrame: x.at(0.67) }) },
  { key: "route-stops", name: "محطات الطريق", group: "steps", family: "route-stops", need: points(2, 4),
    fill: (_t, c, x) => { const at = x.spread(c.points.length, 0.27, 0.27 + 0.73 * (c.points.length - 1)); return { kicker: c.keyword, title: c.headline, footer: ASK.footer, stops: c.points.map((p, i) => ({ label: p.label, detail: p.detail || ASK.detail, atFrame: at[i] })) }; } },
  { key: "outcome", name: "نتائج فوق صورتك", group: "steps", family: "outcome", lines: true, need: points(1, 6), fill: (_t, c) => ({ kicker: c.keyword, title: c.headline, items: c.points.map(line), footer: ASK.footer }) },
  { key: "data-story", name: "قصة رقم", group: "numbers", family: "data-story", shape: { display: "metric" }, need: number(999_999_999, 2),
    fill: (t, c, x) => ({ kicker: c.keyword, title: c.number!.beside, sourceNote: ASK.numberSource, display: "metric", suffix: suffix(c), unit: c.number!.word || c.keyword, animateFrames: t.animateFrames ?? Math.max(1, x.at(1)),
      items: [{ label: c.keyword, value: c.number!.value, atFrame: t.items?.[0]?.atFrame ?? x.at(0.33) }] }) },
  { key: "kinetic-text", name: "كلماتك كما قلتها", group: "strong", family: "kinetic-text", fill: (t, c) => ({ kicker: c.keyword, title: c.headline, sourceIndices: t.sourceIndices ?? [0], lang: t.lang ?? "ar", enter: "rise" }) },
  move("kashida-stretch", "الكلمة تتمدد", "girih", { need: (c) => (arabicWord(c, stretches) ? null : { ask: "arabic-word" }), data: (c) => ({ text: arabicWord(c, stretches) }) }),
  move("redacted-stamp", "ختم على الكلمة", "sunburst", { fixed: ["مهم"], data: () => ({ stamp: "مهم" }) }),
  move("letters-snap", "الحروف تتركّب", "sunburst", { need: fromTheRight }),
  move("echo-stack", "صدى الكلمة", "girih"),
  move("dots-drop", "النقاط تنزل", "girih"),
  move("word-melt", "كلمة تصير كلمة", "girih", { need: (c) => (otherWord(c) ? null : { ask: "two-words" }), data: (c) => ({ text: otherWord(c), to: c.keyword }) }),
  move("unblur", "الكلمة تتضح", "girih"),
  move("kufi-tiles", "بلاط كوفي", "girih", { need: (c) => (arabicWord(c) ? null : { ask: "arabic-word" }), data: (c) => ({ text: arabicWord(c) }) }),
  move("pen-write", "كتابة بالقلم", "sunburst", { need: fromTheRight }),
  { key: "comment", name: "كلمة في التعليقات", group: "ending", family: "comment", ending: "comment", fill: (_t, c, x) => ({ keyword: x.cta!, promise: c.headline, caption: c.headline }) },
  { key: "follow", name: "متابعة الحساب", group: "ending", family: "follow", ending: "follow", need: account, fill: (_t, c, x) => ({ handle: x.handle!, message: c.headline, caption: c.headline }) },
  { key: "glide-comment", name: "كلمة التعليق", group: "ending", family: "glide-comment", ending: "comment",
    fill: (_t, c, x) => { const { lines, end } = glideLines(c, x, 3, false); return { lines, keyword: x.cta!, heroAt: x.at(end()), ...CUT }; } },
  { key: "glide-follow", name: "بطاقة المتابعة", group: "ending", family: "glide-follow", ending: "follow", fixed: ["متابعة"], need: account,
    fill: (_t, c, x) => { const { lines, end } = glideLines(c, x, 2, false); return { lines, handle: x.handle!, heroAt: x.at(end()), pill: { label: "متابعة" }, ...CUT }; } },
];

export const LEFT_OUT: Readonly<Record<string, string>> = {
  "one-shot": "a whole video, not a scene", cartoon: "a whole video, not a scene", "cartoon-ending": "part of the cartoon chain",
  "image-compare": "needs image files", screens: "needs a file", "screen-focus": "needs a capture", "screen-recording": "needs a capture", "evidence-wipe": "needs two images", "cutout-card": "needs a cutout", "kinetic-hook": "needs three timed titles and a cutout",
  "glide-card": "needs an image or a clip", "map-route": "needs places", "map-focus": "needs a place", "arabic-type:video-in-letters": "needs a clip",
  "arabic-type:decrypt": "draws its own percentage, a number nobody typed", "chat-thread:typing": "its rhythm refused every sentence tried", "proof-screen:dashboard": "needs several real figures",
  compose: "a page builder, not a shape", "creator-cta": "joins both endings with three timed moments", "motion-concept": "plain look, English samples", "project-scene": "belongs to one video",
};
export const cardOf = (scene: Pick<EditScene, "family" | "data">): Card | null =>
  CARDS.find((card) => card.family === scene.family && Object.entries(card.shape ?? {}).every(([key, value]) => (scene.data as Record<string, unknown>)[key] === value)) ?? null;
