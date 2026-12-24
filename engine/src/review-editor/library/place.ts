import { editSceneSchema, type EditManifest, type EditScene, type FootagePip, type LayoutTransitionSpec, type TransitionSpec } from "../../prepared-edit/schema.ts";
import { endingIssues } from "../../prepared-edit/endings.ts";
import { validateArabicTypeTiming } from "../../arabic-type/timing.ts";
import { validateFiguresTiming } from "../../creative-kit/figures/timing.ts";
import { validateChatThreadTiming } from "../../creative-kit/chat-thread/timing.ts";
import { validateProofScreenTiming } from "../../creative-kit/proof-screen/timing.ts";
import { validateKineticTiming } from "../../creative-kit/kinetic/schema.ts";
import { semanticFamilies, validateSemanticTiming } from "../../creative-kit/semantic/schema.ts";
import { validateLibraryTiming } from "../../motion-library/schema.ts";
import { styleSceneFamilies, validateStyleSceneTiming } from "../../styles/scenes.ts";
import { GRID_GLIDE_FAMILIES } from "../../styles/grid-glide/scenes/schema.ts";
import { gridGlideTemplateFrames } from "../../styles/grid-glide/scenes/templates.ts";
import { issuesReason } from "../ops/explain.ts";
import { deepEqual } from "../ops/paths.ts";
import { freshErrors } from "../ops/result.ts";
import { addSceneFromTemplate } from "../ops/scenes.ts";
import { isKitFamily, kitLeastFrames, kitTemplate } from "../ops/templates.ts";
import { sceneEnd, uniqueSlug } from "../ops/util.ts";
import { line, type Card, type Facts, type Need } from "./cards.ts";
import type { Content } from "./content.ts";
import { letterShare } from "./letters.ts";
import LIMITS from "./limits.json" with { type: "json" };
import { placeholderFields } from "./placeholders.ts";
import { endingAt, spotOf, targetKey, targetsOf, type Target } from "./target.ts";

export type Edge = "camera" | "layout" | "before" | "after" | "join" | "window";
export type Why = { kind: "need"; need: Need } | { kind: "length"; frames: number } | { kind: "place" } | { kind: "refused"; long: boolean; detail: string; crash?: true };
export type Taken = { transitions: TransitionSpec[]; layoutTransitions: LayoutTransitionSpec[]; joins: { id: string; side: "enter" | "exit" }[]; pip: { value: FootagePip; index: number } | null };
export type Placed = { ok: true; edit: EditManifest; scene: EditScene; removed: Edge[]; taken: Taken; missing: string[] } | { ok: false; why: Why };
export type Memory = { id: string; original: EditScene | null; placed: EditScene; taken: Taken };
/** How much of each part a card was measured to hold. `line` is a whole point as it was typed, on the cards that write it so. */
export type Limit = { headline?: number; keyword?: number; label?: number; detail?: number; line?: number; points?: number };

/** What the engine says about the times of this scene at its own length. Each family's rule is the one the edit schema runs. */
function timing(scene: EditScene, fps: number): string[] {
  const s = scene as never, family: string = scene.family;
  if (family === "arabic-type") return validateArabicTypeTiming(s, fps);
  if (family === "figures") return validateFiguresTiming(s, fps);
  if (family === "chat-thread") return validateChatThreadTiming(s, fps);
  if (family === "proof-screen") return validateProofScreenTiming(s, fps);
  if (family === "data-story") return validateLibraryTiming(s);
  if (isKitFamily(family)) return validateKineticTiming(s);
  if (styleSceneFamilies.includes(family)) return validateStyleSceneTiming(s, fps);
  return (semanticFamilies as readonly string[]).includes(family) ? validateSemanticTiming(s, fps) : [];
}
const CEILING_SECONDS = 60;
/** The fewest frames, from `from` up, in which the engine takes this card with these words. A longer scene can move its reveals, so the rule is asked again until the answer stands. */
function leastFrames(make: (frames: number) => EditScene, family: string, from: number, fps: number): number {
  const floor = isKitFamily(family) && family !== "arabic-type" ? kitLeastFrames(family, fps) : 1, ceiling = Math.max(from, CEILING_SECONDS * fps);
  for (let frames = from; ; ) {
    const scene = make(frames), passes = (length: number): boolean => !timing({ ...scene, durationInFrames: length } as EditScene, fps).length;
    let low = Math.max(frames, floor), high = ceiling;
    if (!passes(high)) return ceiling;
    // Every rule only asks for "at least this long", so the shortest length that passes can be halved down to.
    while (low < high) { const middle = (low + high) >> 1; if (passes(middle)) high = middle; else low = middle + 1; }
    if (low === frames) return frames;
    frames = low;
  }
}

/** How long a new scene of this card stays when the room allows it. */
function naturalFrames(family: string, fps: number): number {
  if (isKitFamily(family)) return kitTemplate(family, fps).frames;
  if ((GRID_GLIDE_FAMILIES as readonly string[]).includes(family)) return gridGlideTemplateFrames(family, fps);
  return Math.round((family === "message-board" ? 6 : family === "verdict" ? 5 : 4) * fps);
}

/** Everything a card may ask about its place. Times are seconds of a four-second scene and shrink with a shorter one. */
function factsFor(edit: EditManifest, from: number, frames: number): Facts {
  const fps = edit.source.fps, squeeze = Math.min(1, frames / (4 * fps)), at = (seconds: number): number => Math.round(seconds * fps * squeeze);
  return {
    style: edit.style, cta: edit.creator?.ending.cta ?? null, handle: edit.creator?.handle ?? null, name: edit.creator?.displayName?.trim() || null, at,
    section: edit.scenes.filter((scene) => scene.layout === "takeover" && scene.fromFrame < from).length + 1,
    spread: (count, first, last) => Array.from({ length: count }, (_, i) => at(first + (count > 1 ? ((last - first) * i) / (count - 1) : 0))),
  };
}

/** A long empty edit in this style: a template needs the style, the frame rate and the profile, never the scenes. */
export function blank(edit: EditManifest, seconds: number): EditManifest {
  const { transitions: _t, layoutTransitions: _l, signoffFromFrame: _s, footage: _f, ...rest } = edit, { emphasis: _e, ...captions } = edit.captions, frames = Math.ceil(seconds * edit.source.fps);
  return { ...rest, source: { ...edit.source, totalFrames: frames }, segments: [{ fromFrame: 0, toFrame: frames }], captions: { ...captions, words: [] }, scenes: [], sounds: [], camera: [] } as EditManifest;
}
/** A refusal in the engine's own words. Anything else that is thrown is a fault of the library. */
class Refused extends Error {}
const templates = new Map<string, EditScene>();
/** Long enough for every ready scene at every frame rate; a fixed one is built whole here and then cut to the length asked for. */
const TEMPLATE_SECONDS = 12;
/** The ready scene of a family at a given length. Its text is replaced by the card; its layout, motion and scaled reveals stay. */
function templateOf(edit: EditManifest, family: string, from: number, frames: number): EditScene {
  const fps = edit.source.fps, spoken = family === "kinetic-text";
  // A kit template scales its reveals to the length it is given, never under two seconds.
  const asked = isKitFamily(family) ? Math.max(frames, kitLeastFrames(family, fps)) : spoken ? frames : TEMPLATE_SECONDS * fps;
  const key = [edit.style, edit.contentMode, fps, family, asked].join("|"), hit = spoken ? undefined : templates.get(key);
  if (hit) return hit;
  // Only kinetic-text reads the recording: it shows the words said inside its own window.
  const base = spoken ? { ...edit, scenes: [], sounds: [], transitions: undefined, layoutTransitions: undefined } as EditManifest : blank(edit, asked / fps + 1);
  const made = addSceneFromTemplate(base, family, { atFrame: spoken ? from : 0, durationInFrames: asked });
  if (!made.ok) throw new Refused(made.reason);
  const scene = made.manifest.scenes[0];
  if (!spoken) templates.set(key, scene);
  return scene;
}

export const limitsOf = (style: string, card: Card): Limit | null => (LIMITS as Record<string, Record<string, Limit>>)[style]?.[card.key] ?? null;
function tooLong(limit: Limit | null, c: Content, share: number): Need | null {
  if (!limit) return null;
  if (limit.points !== undefined && c.points.length > limit.points) return { ask: "fewer-points", max: limit.points };
  const [headline, keyword, label, detail, whole] = [limit.headline, limit.keyword, limit.label, limit.detail, limit.line].map((most) => (most === undefined ? most : Math.floor(most * share)));
  if (headline !== undefined && c.headline.length > headline) return { ask: "shorter", max: headline };
  if (keyword !== undefined && c.keyword.length > keyword) return { ask: "shorter-word", max: keyword };
  if (label !== undefined && c.points.some((p) => p.label.length > label)) return { ask: "shorter-point", max: label };
  if (whole !== undefined && c.points.some((p) => line(p).length > whole)) return { ask: "shorter-point", max: whole };
  if (detail === undefined || c.points.every((p) => p.detail.length <= detail)) return null;
  return detail ? { ask: "shorter-detail", max: detail } : { ask: "no-detail" };
}

const NONE: Taken = { transitions: [], layoutTransitions: [], joins: [], pip: null };
type Cut = { edit: EditManifest; taken: Partial<Taken> };
function without(edit: EditManifest, key: "transitions" | "layoutTransitions", gone: (atFrame: number) => boolean): Cut | null {
  const { [key]: all, ...rest } = edit, taken = (all ?? []).filter((item) => gone(item.atFrame)), left = (all ?? []).filter((item) => !gone(item.atFrame));
  return taken.length ? { edit: (left.length ? { ...edit, [key]: left } : rest) as EditManifest, taken: { [key]: taken } } : null;
}
const setJoins = (edit: EditManifest, joins: Taken["joins"], kind: "cut" | "dip"): EditManifest => ({ ...edit, scenes: edit.scenes.map((scene) => {
  const mine = joins.filter((join) => join.id === scene.id);
  return mine.length ? { ...scene, data: { ...scene.data, ...Object.fromEntries(mine.map((join) => [join.side, { kind }])) } } as EditScene : scene;
}) });
const joinKind = (scene: EditScene | undefined, side: "enter" | "exit"): string | undefined => (scene?.data as Record<string, { kind?: string } | undefined> | undefined)?.[side]?.kind;

const EDGES: readonly (readonly [Edge, (edit: EditManifest, index: number) => Cut | null])[] = [
  ["layout", (edit, i) => without(edit, "layoutTransitions", (f) => f === edit.scenes[i].fromFrame || f === sceneEnd(edit.scenes[i]))],
  ["before", (edit, i) => without(edit, "transitions", (f) => f === edit.scenes[i].fromFrame)],
  ["after", (edit, i) => without(edit, "transitions", (f) => f === sceneEnd(edit.scenes[i]))],
  ["join", (edit, i) => {
    const joins = ([[i - 1, "exit"], [i + 1, "enter"]] as const).flatMap(([at, side]) => (joinKind(edit.scenes[at], side) === "dip" ? [{ id: edit.scenes[at].id, side }] : []));
    return joins.length ? { edit: setJoins(edit, joins, "cut"), taken: { joins } } : null;
  }],
  ["window", (edit, i) => {
    const pip = edit.footage?.pip, index = pip?.sceneIds.indexOf(edit.scenes[i].id) ?? -1;
    if (!pip || index < 0) return null;
    const sceneIds = pip.sceneIds.filter((_, at) => at !== index), { pip: _gone, ...footage } = edit.footage!;
    return { edit: { ...edit, footage: sceneIds.length ? { ...footage, pip: { ...pip, sceneIds } } : footage } as EditManifest, taken: { pip: { value: pip, index } } };
  }],
];
/** Every choice of `count` things, fewest first, in their own order. */
const choices = (count: number): number[][] =>
  Array.from({ length: 2 ** count }, (_, bits) => Array.from({ length: count }, (_x, i) => i).filter((i) => bits & (1 << i))).sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));

const no = (why: Why): Placed => ({ ok: false, why });
export function placeCard(edit: EditManifest, target: Target, card: Card, content: Content, id?: string): Placed {
  try { return place(edit, target, card, content, id); }
  catch (error) { return no({ kind: "refused", long: false, detail: error instanceof Error ? error.message : String(error), ...(error instanceof Refused ? {} : { crash: true }) }); }
}

function place(edit: EditManifest, target: Target, card: Card, content: Content, id?: string): Placed {
  // A scene that is the whole video, or a gap that shrank since it was picked, is no place for a card, whoever asks.
  if (!targetsOf(edit).some((item) => targetKey(item) === targetKey(target))) return no({ kind: "place" });
  if (!content.headline) return no({ kind: "need", need: { ask: "text" } });
  const spot = spotOf(edit, target), ending = endingAt(edit, target), fps = edit.source.fps;
  if (!spot || (card.ending ? ending.slot !== card.ending : ending.held)) return no({ kind: "place" });
  const { old, index, from, room } = spot, asked = old ? room : Math.min(room, naturalFrames(card.family, fps));
  const need = card.need?.(content, factsFor(edit, from, asked)) ?? tooLong(limitsOf(edit.style, card), content, letterShare(edit));
  if (need) return no({ kind: "need", need });

  const name = old?.id ?? id ?? uniqueSlug(card.family, new Set(edit.scenes.map((scene) => scene.id)));
  const make = (frames: number): EditScene => {
    const template = templateOf(edit, card.family, from, frames);
    return { ...template, id: name, fromFrame: from, durationInFrames: frames, data: card.fill(structuredClone(template.data), content, factsFor(edit, from, frames)), ...(old?.chapter ? { chapter: old.chapter } : {}) } as EditScene;
  };
  const shape = editSceneSchema.safeParse(make(asked));
  if (!shape.success) return no({ kind: "refused", long: shape.error.issues.some((issue) => issue.code === "too_big" && issue.origin === "string"), detail: shape.error.issues[0].message });
  const frames = leastFrames(make, card.family, asked, fps);
  if (frames > room) return no(frames >= CEILING_SECONDS * fps ? { kind: "refused", long: false, detail: "no length suits these times" } : { kind: "length", frames });

  const scene = make(frames), whole: EditManifest = { ...edit, scenes: [...edit.scenes.slice(0, index), scene, ...edit.scenes.slice(old ? index + 1 : index)] };
  const cuts = EDGES.filter(([, cut]) => cut(whole, index) !== null);
  const attempt = (chosen: readonly number[]) => {
    let after = whole, taken = NONE;
    for (const i of chosen) {
      const cut = cuts[i][1](after, index);
      if (cut) { after = cut.edit; taken = { ...taken, ...cut.taken, transitions: [...taken.transitions, ...(cut.taken.transitions ?? [])] }; }
    }
    return { after, taken, chosen, fresh: freshErrors(edit, after) };
  };
  let best = attempt([]);
  if (best.fresh.length && cuts.length) {
    // When not even a bare scene passes, no smaller choice can, and its errors are the ones that are not about the edges.
    const bare = attempt(cuts.map((_, i) => i));
    best = bare.fresh.length ? bare : choices(cuts.length).slice(1, -1).map(attempt).find((tried) => !tried.fresh.length) ?? bare;
  }
  if (best.fresh.length) return no({ kind: "refused", long: false, detail: issuesReason(best.fresh) });
  const known = new Set(edit.creator ? endingIssues(edit) : []);
  if (edit.creator && endingIssues(best.after).some((issue) => !known.has(issue))) return no({ kind: "place" });
  return { ok: true, edit: best.after, scene, removed: [...(old?.camera ? ["camera" as const] : []), ...best.chosen.map((i) => cuts[i][0])], taken: best.taken, missing: placeholderFields(scene.data) };
}

export const memoryHolds = (edit: EditManifest, memory: Memory): boolean => deepEqual(edit.scenes.find((scene) => scene.id === memory.id), memory.placed);

/** The scene as it was, and what left with its replacement, inside the edit as it is now. What no longer fits stays out and is named. */
export function restoreScene(edit: EditManifest, memory: Memory): { edit: EditManifest; left: Edge[] } | null {
  if (!memoryHolds(edit, memory)) return null;
  const { taken, original, placed } = memory;
  let bare: EditManifest = { ...edit, scenes: edit.scenes.flatMap((scene) => (scene.id !== memory.id ? [scene] : original ? [original] : [])) };
  const put = (key: "transitions" | "layoutTransitions", items: readonly { atFrame: number }[]) => (value: EditManifest): EditManifest => {
    const now: readonly { atFrame: number }[] = value[key] ?? [], add = items.filter((item) => !now.some((other) => other.atFrame === item.atFrame));
    return add.length ? { ...value, [key]: [...now, ...add].sort((a, b) => a.atFrame - b.atFrame) } as EditManifest : value;
  };
  const start = taken.transitions.filter((t) => t.atFrame === placed.fromFrame), end = taken.transitions.filter((t) => t.atFrame !== placed.fromFrame);
  const back: [Edge, (value: EditManifest) => EditManifest][] = [];
  if (taken.layoutTransitions.length) back.push(["layout", put("layoutTransitions", taken.layoutTransitions)]);
  if (start.length) back.push(["before", put("transitions", start)]);
  if (end.length) back.push(["after", put("transitions", end)]);
  // Each dip is a pair. Start with a cut on our side, then try both halves together, independently of the other edge.
  for (const join of taken.joins) {
    const own = { id: memory.id, side: join.side === "enter" ? "exit" as const : "enter" as const };
    bare = setJoins(bare, [own], "cut");
    back.push(["join", (value) => {
      const neighbour = value.scenes.find((scene) => scene.id === join.id);
      return setJoins(value, joinKind(neighbour, join.side) === "cut" ? [own, join] : [own], "dip");
    }]);
  }
  if (taken.pip && original) back.push(["window", (value) => {
    const now = value.footage?.pip, sceneIds = (now?.sceneIds ?? []).filter((id) => id !== memory.id);
    if (!value.footage) return value;
    sceneIds.splice(Math.min(taken.pip!.index, sceneIds.length), 0, memory.id);
    return { ...value, footage: { ...value.footage, pip: { ...(now ?? taken.pip!.value), sceneIds } } } as EditManifest;
  }]);
  for (const out of choices(back.length)) {
    const restored = back.reduce((value, [, step], i) => (out.includes(i) ? value : step(value)), bare);
    if (!freshErrors(edit, restored).length) return { edit: restored, left: [...new Set(out.map((i) => back[i][0]))] };
  }
  return null;
}

export const EDGE_AR: Readonly<Record<Edge, string>> = { camera: "حركة الكاميرا داخله", layout: "حركة تغيير الشكل", before: "الانتقال قبله", after: "الانتقال بعده", join: "الربط مع المشهد المجاور", window: "نافذة صورتك" };
/** Seconds rounded up to a tenth, so the figure shown is always enough. */
export const secondsUp = (frames: number, fps: number): string => (Math.ceil((frames / fps) * 10 - 1e-9) / 10).toFixed(1);
/** A count of letters: the word after it follows the last two digits. */
const letters = (n: number): string => `${n} ${n % 100 >= 3 && n % 100 <= 10 ? "أحرف" : n % 100 > 10 ? "حرفًا" : "حرف"}`;
export function whyNot(why: Why, fps: number): string {
  if (why.kind === "length") return `يحتاج ${secondsUp(why.frames, fps)} ث`;
  if (why.kind === "place") return "لا يناسب هذا المكان";
  if (why.kind === "refused") return why.long ? "يحتاج نصًا أقصر" : "لا يناسب هذا المكان";
  const need = why.need;
  switch (need.ask) {
    case "text": return "اكتب جملتك";
    case "number": return "اكتب رقمًا";
    case "share": return "يحتاج نسبة مثل 7 من 10";
    case "two-numbers": return "اكتب رقمًا في نقطتين";
    case "one-unit": return "اكتب الرقمين بنفس الوحدة";
    case "one-whole": return "اكتب الرقمين من المجموع نفسه";
    case "two-points": return "اكتب نقطتين فقط للمقارنة";
    case "scores": return "اكتب درجة في كل نقطة مثل 8 من 10";
    case "two-words": return "اكتب جملة من كلمتين أو أكثر";
    case "arabic-word": return "يحتاج كلمة عربية";
    case "account": return "أضف حسابك من الإعدادات";
    case "no-detail": return "يناسب نقاطًا بلا شرح";
    case "points": return need.min === 1 ? "اكتب نقطة" : "اكتب نقطتين";
    case "fewer-points": return need.max === 1 ? "يناسب نقطة واحدة" : need.max === 2 ? "يناسب حتى نقطتين" : `يناسب حتى ${need.max} نقاط`;
    case "fewer-words": return need.max === 2 ? "يناسب حتى كلمتين" : `يناسب حتى ${need.max} كلمات`;
    case "shorter": return `يناسب حتى ${letters(need.max)}`;
    case "shorter-word": return `يناسب كلمة حتى ${letters(need.max)}`;
    case "shorter-point": return `يناسب نقاطًا حتى ${letters(need.max)}`;
    case "shorter-detail": return `يناسب شرحًا للنقطة حتى ${letters(need.max)}`;
    case "whole-number": return `يناسب رقمًا صحيحًا حتى ${need.max.toLocaleString("en-US")}`;
    case "smaller-number": return `يناسب رقمًا حتى ${need.max.toLocaleString("en-US")}`;
    case "fewer-decimals": return need.max === 2 ? "يناسب حتى خانتين بعد الفاصلة" : `يناسب حتى ${need.max} خانات بعد الفاصلة`;
  }
}
