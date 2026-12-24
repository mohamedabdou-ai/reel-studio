import type { EditManifest, EditScene } from "../../prepared-edit/schema.ts";
import { deepEqual } from "../ops/paths.ts";
import { sceneEnd } from "../ops/util.ts";
import type { EditorStore } from "../store.ts";
import type { Card } from "./cards.ts";
import { linesOf, parseContent, rangeOf, sceneText, spokenText, trimWord, wordsOf, type Choice } from "./content.ts";
import { memoryHolds, placeCard, restoreScene, type Edge, type Memory, type Placed, type Taken } from "./place.ts";
import { spotOf, stepTarget, targetAt, targetKey, targetsOf, type Target } from "./target.ts";
import type { Base } from "./wall.ts";

export type Draft = { text: string; choice: Choice };
export type Click = Memory & { text: string; removed: readonly Edge[]; sounds: boolean; shown: boolean }; // the last card put on this scene and the words it drew; `shown` = its bar is open
export type SessionState = { target: Target | null; draft: Draft; click: Click | null };
export type Session = {
  getState: () => SessionState; subscribe: (listener: () => void) => () => void;
  open: () => void; // the tab was opened: aim at the selected scene, else at the playhead
  seek: (frame: number) => void; // a jump requested by the library itself
  aim: (target: Target) => void; step: (by: 1 | -1) => void; write: (draft: Partial<Draft>) => void;
  base: () => Base | null; // what every card is placed on
  use: (card: Card) => Placed; back: () => Edge[] | null; closeBar: () => void;
};

export const CLICK_LABEL = "تبديل شكل المشهد", BACK_LABEL = "الرجوع إلى المشهد السابق";
const EMPTY: Draft = { text: "", choice: {} };

/** A sentence with the words a card picked from it exchanged where they stand, the marks around them kept, or null when it does not hold them. */
function exchanged(sentence: string, words: string, by: string): string | null {
  const at = rangeOf(sentence, words), all = wordsOf(sentence);
  if (!at) return null;
  const run = all.slice(at.from, at.to + 1).join(" "), open = /^[^\p{L}\p{N}%٪]*/u.exec(run)![0], close = /[^\p{L}\p{M}\p{N}%٪]*$/u.exec(run)![0];
  return [...all.slice(0, at.from), open + by + close, ...all.slice(at.to + 1)].join(" ").trim();
}
/** The words in which two lines differ, with the one beside them where words were only added. */
function difference(old: string, now: string): [string, string] {
  const a = wordsOf(old), b = wordsOf(now), least = Math.min(a.length, b.length);
  let from = 0, to = 0;
  while (from < least && a[from] === b[from]) from++;
  while (to < least - from && a[a.length - 1 - to] === b[b.length - 1 - to]) to++;
  if (from + to === a.length) { if (from) from--; else to--; }
  return [a.slice(from, a.length - to).join(" "), b.slice(from, b.length - to).join(" ")];
}

/**
 * The box after its place was rewritten somewhere else. A line that place held becomes the new one, and every other line stays as the creator typed it. A card that drew his words (`used`) may show a
 * part of a line, the label of a point or the words picked from the sentence: one of these changed in the `same` scene goes back where it stands. Drawn words give way whole when the change cannot be
 * followed or the scene was written anew. Words nobody used yet never do.
 */
function follow({ text, choice }: Draft, before: string, after: string, used: boolean, same: boolean): Draft {
  const old = before.split("\n"), now = after.split("\n"), mine = linesOf(text), even = old.length === now.length;
  if (mine.join("\n") === before) return { text: after, choice };
  const draft = (lines: string[], picked = choice): Draft => (lines.join("\n") === mine.join("\n") ? { text, choice } : { text: lines.join("\n"), choice: picked });
  const next = mine.map((line) => (even ? now[old.indexOf(line)] : undefined) ?? line);
  if (!used || (even && old.every((line, i) => line === now[i] || mine.includes(line)))) return draft(next);
  if (!same) return draft(now);
  // Each of his lines as the card showed it: whole, or by its label alone. Two points under one label are one line there and two here.
  const { keyword, points } = parseContent(text, choice), shown = mine.map((line, i) => [line, points[i - 1]?.label].find((part) => part && old.includes(part)));
  const other = shown.flatMap((part, i) => (part === now[i] ? [] : [i])), [i] = other;
  if (shown.every(Boolean) && now.length === mine.length && other.length === 1) return draft(mine.map((line, k) => (k !== i ? line : now[i].includes(": ") ? now[i] : now[i] + line.slice(shown[i]!.length))));
  if (even && old.slice(1).every((line, k) => line === now[k + 1])) for (const [words, by] of [[old[0], now[0]], difference(old[0], now[0])]) {
    const headline = exchanged(mine[0], words, by);
    if (headline !== null) return draft([headline, ...mine.slice(1)], { ...choice, keyword: wordsOf(exchanged(keyword, words, by) ?? choice.keyword ?? "").map(trimWord).join(" ") || choice.keyword });
  }
  return draft(now.map((line) => (old.includes(line) && mine[shown.indexOf(line)]) || line));
}

/** What two cards in a row took from the same original. An edge that could not return before the second one is still the original's, and may return later. */
const alsoTaken = (now: Taken, first: Taken): Taken => {
  const add = <T,>(items: readonly T[], more: readonly T[], key: (item: T) => unknown): T[] => [...items, ...more.filter((item) => !items.some((other) => key(other) === key(item)))];
  return {
    transitions: add(now.transitions, first.transitions, (item) => item.atFrame), layoutTransitions: add(now.layoutTransitions, first.layoutTransitions, (item) => item.atFrame),
    joins: add(now.joins, first.joins, (item) => `${item.id}:${item.side}`), pip: now.pip ?? first.pip,
  };
};

export function createSession(store: EditorStore): Session {
  /** The words written for a place, with what the place itself held and said then, whether a card put them there, and what the box said each time the place said something else since he last typed. */
  const drafts = new Map<string, Draft & { scene: EditScene | null; click: Click | null; said: string; used: boolean; seen: ReadonlyMap<string, Draft> }>(), listeners = new Set<() => void>();
  let state: SessionState = { target: null, draft: EMPTY, click: null }, own = false;
  let { manifest: seen, selection, seekNonce } = store.getSnapshot();
  // Undo and redo return the actual manifest of a step. Two identical scenes can have different originals.
  let clicks = new Map<string, Click>(), history = new WeakMap([[seen, clicks]]);
  const enter = (manifest: EditManifest, added?: Click): void => {
    clicks = history.get(manifest) ?? new Map([...clicks].filter(([, click]) => memoryHolds(manifest, click)));
    if (added) clicks.set(added.id, added);
    history.set(manifest, clicks);
  };
  const edit = (): EditManifest => store.getSnapshot().manifest;
  const picked = (): string | null => { const { selection: s } = store.getSnapshot(); return s?.kind === "scene" ? s.id : null; };
  const clickOn = (target: Target | null): Click | null => target?.kind === "scene" ? clicks.get(target.id) ?? null : null;
  const set = (next: Partial<SessionState>): void => {
    state = { ...state, ...next, click: clickOn(next.target === undefined ? state.target : next.target) };
    for (const listener of [...listeners]) listener();
  };
  /** Our own change to the store: the subscription below has nothing to react to. */
  const mine = (change: () => void): void => { own = true; try { change(); } finally { own = false; ({ manifest: seen, selection, seekNonce } = store.getSnapshot()); } };
  /** What a place holds now and says: the words of its scene, else what is said there. */
  const at = (target: Target): { scene: EditScene | null; said: string } => { const spot = spotOf(edit(), target); return { scene: spot?.old ?? null, said: spot ? (spot.old && sceneText(spot.old, edit().style)) || spokenText(edit(), spot.from, spot.from + spot.room) : "" }; };
  const keep = (target: Target, { text, choice }: Draft, still?: boolean): Draft => {
    const now = at(target), click = clickOn(target), used = still ?? (click?.text === text);
    drafts.set(targetKey(target), { text, choice, ...now, click, used, seen: new Map(drafts.get(targetKey(target))?.seen).set(now.said, { text, choice }) }); return { text, choice };
  };
  /** The words for a place: what was written for it, brought up to date with later changes there, else what it says. */
  const draftFor = (target: Target): Draft => {
    const kept = drafts.get(targetKey(target)), now = at(target);
    if (!kept) return { text: now.said, choice: {} };
    // Trying another card on the same original, or undoing a click, changes the scene but not the words in the box.
    const before = kept.click, after = clickOn(target);
    if ((before && after && before.original === after.original) || before?.original === now.scene || after?.original === kept.scene) return keep(target, kept);
    // A place that says again what it said before gets back the words the box had then: undoing a change undoes it here as well.
    return keep(target, kept.seen.get(now.said) ?? follow(kept, kept.said, now.said, kept.used, kept.scene?.family === now.scene?.family), kept.used);
  };
  const aim = (target: Target | null): void => { if ((target && targetKey(target)) !== (state.target && targetKey(state.target))) set({ target, draft: target ? draftFor(target) : EMPTY }); };
  /** The target as the edit has it now. A card that fills a whole short video is no longer one in the list, and is still the creator's to exchange. */
  const standing = (target: Target): Target | null => targetsOf(edit()).find((item) => targetKey(item) === targetKey(target)) ?? (clickOn(target) && target);
  const targetFor = (frame: number, selected: string | null = null): Target | null => {
    const found = targetAt(edit(), frame, selected), only = edit().scenes[0];
    // A short video can be a single card just added in a gap, including after redo or reopening the tab.
    return found ?? (only && clicks.get(only.id)?.original === null ? { kind: "scene", id: only.id } : null);
  };
  const select = (target: Target): void => { mine(() => store.select(target.kind === "scene" ? { kind: "scene", id: target.id } : null)); aim(target); };
  /**
   * Where to go when the place of the words is gone: to what stands at its first frame now, or under the playhead. The same place takes the words along, and so does the stretch a scene left free. Another
   * scene keeps words of its own, and words that all stood in the scene go with it: only those that stand nowhere else, typed and never drawn or drawn in part, go on to the next one.
   */
  const land = (from: number | null): Partial<SessionState> => {
    const typed = state.target && drafts.get(targetKey(state.target)), next = from === null ? targetFor(store.getSnapshot().playhead, picked()) : targetFor(from);
    if (!next) return { target: null };
    const same = from !== null && spotOf(edit(), next)!.from <= from;
    return { target: next, draft: typed && (same || (!drafts.has(targetKey(next)) && (next.kind === "gap" || !typed.used || linesOf(typed.text).join("\n") !== typed.said))) ? keep(next, state.draft) : draftFor(next) };
  };

  store.subscribe(() => {
    if (own) return;
    const now = store.getSnapshot();
    if (now.manifest !== seen) {
      seen = now.manifest;
      const { target, click } = state;
      // Only loading another edit clears both directions of the history.
      if (!now.canUndo && !now.canRedo) { clicks = new Map(); history = new WeakMap(); }
      enter(now.manifest);
      const stands = target && standing(target);
      if (stands) set({ target: stands, draft: draftFor(stands) });
      // An undone card leaves the gap it was put in, a redone one stands in it again, and a gap can become part of a longer one: the same place. Any other scene that disappears is another matter.
      else set(!target ? {} : land(target.kind === "gap" ? target.from : click && !click.original ? click.placed.fromFrame : null));
    }
    if (now.selection !== selection) {
      selection = now.selection;
      const id = picked();
      if (id !== null && targetsOf(seen).some((target) => target.kind === "scene" && target.id === id)) aim({ kind: "scene", id });
    }
    if (now.seekNonce !== seekNonce) {
      seekNonce = now.seekNonce;
      aim(targetFor(now.playhead, picked()));
    }
  });

  const base = (): Base | null => {
    const { target, click } = state;
    if (!target) return null;
    const back = click && restoreScene(edit(), click), key = click && targetKey(click.original ? target : { kind: "gap", from: click.placed.fromFrame, to: 0 });
    // A gap that is another one by now (the scene before it was deleted) is not where the card stands: then the next card takes the place of the scene itself.
    const from = back && targetsOf(back.edit).find((item) => targetKey(item) === key);
    return back && from ? { edit: back.edit, target: from, ...(from.kind === "gap" ? { id: click.id } : {}) } : { edit: edit(), target };
  };
  return {
    getState: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    open: () => aim(targetFor(store.getSnapshot().playhead, picked())),
    seek: (frame) => mine(() => store.seek(frame)),
    aim, base,
    step: (by) => { const next = stepTarget(edit(), state.target, by); if (next) select(next); },
    write: (part) => { const draft = { ...state.draft, ...part }; if (state.target) { drafts.delete(targetKey(state.target)); keep(state.target, draft); } set({ draft }); },
    use: (card) => {
      const from = base(), held = state.click;
      if (!from) return { ok: false, why: { kind: "place" } };
      const placed = placeCard(from.edit, from.target, card, parseContent(state.draft.text, state.draft.choice), from.id);
      if (!placed.ok || deepEqual(placed.edit, edit())) return placed;
      const { scene } = placed, end = sceneEnd(scene), target: Target = { kind: "scene", id: scene.id };
      const original = held ? held.original : from.edit.scenes.find((item) => item.id === scene.id) ?? null;
      const click: Click = { id: scene.id, original, placed: scene, taken: held ? alsoTaken(placed.taken, held.taken) : placed.taken, text: state.draft.text, removed: placed.removed, shown: true, sounds: original !== null && placed.edit.sounds.some((s) => s.atFrame >= scene.fromFrame && s.atFrame < end) };
      enter(placed.edit, click);
      mine(() => { store.apply(placed.edit, CLICK_LABEL, { coalesce: false }); store.select({ kind: "scene", id: scene.id }); });
      keep(target, state.draft); set({ target });
      return placed;
    },
    back: () => {
      const click = state.click, back = click && restoreScene(edit(), click);
      if (!click || !back) return null;
      enter(back.edit);
      mine(() => { store.apply(back.edit, BACK_LABEL, { coalesce: false }); if (!click.original) store.select(null); });
      set(click.original ? { draft: keep(state.target!, state.draft) } : land(click.placed.fromFrame));
      return back.left;
    },
    closeBar: () => { const { click } = state; if (click) { clicks.set(click.id, { ...click, shown: false }); set({}); } },
  };
}
