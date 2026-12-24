import { deepEqual } from "../ops/paths.ts";
import type { EditorStore } from "../store.ts";
import type { ProjectResponse } from "../types.ts";
import { parseContent, type Content } from "./content.ts";
import { createPainter } from "./painter.ts";
import { FIRST_WORDS, sampleOf } from "./sample.ts";
import type { Draft, Session } from "./session.ts";
import { lookOf, shotOf, type Look, type Shot } from "./shot.ts";
import { endingAt, spotOf, targetKey } from "./target.ts";
import { nextStart, quietTour, tour, type TourEvent, type TourState } from "./tour.ts";
import { SECTIONS, arrange, entryFor, marksOf, offersFor, type Base, type Entry, type Offer, type Section } from "./wall.ts";

/** Milliseconds: the rest after typing before the wall answers, the longest stretch of work before the page gets a turn, and the beat between the last drawing and the tour. */
export const PACE = { quiet: 300, piece: 8, beforeTour: 400 } as const;
/** `turn` runs once the page has painted. */
export type Clock = { now: () => number; after: (ms: number, run: () => void) => () => void; turn: (run: () => void) => () => void };
export type Drawn = { look: Look; shot: Shot; still: string | null; missing: readonly string[] }; // `missing`: the lines he has still to write, as this picture shows them
export type Wall = { content: Content; entries: readonly Entry[]; ending: "comment" | "follow" | null; general: number }; // `general`: how many general shapes there are, listed or not
export type DirectorState = { wall: Wall | null; tour: TourState; general: boolean; waiting: Section | null };
export type Director = {
  getState: () => DirectorState; subscribe: (listener: () => void) => () => void;
  shown: (key: string) => Drawn | null; // what the card shows now; it changes only when the card is drawn again
  project: (project: Pick<ProjectResponse, "plate" | "headGuide">) => void; still: (url: string | null) => void; // the creator's own frame, for the cards that show him
  see: (keys: ReadonlySet<string>) => void; hover: (key: string | null) => void; ended: (key: string) => void;
  failed: (key: string) => void; // the card could not be drawn with these words, so its click would break the video the same way
  when: (key: string, run: () => void) => void; // a click: `run` once the card shows the words in the box, and not at all when they leave it short of a line or out of use
  stop: () => void; again: () => void; // a click or the preview ends the tour; another filter opens it for the cards that have not played
  general: (open: boolean) => void; waiting: (section: Section | null) => void; close: () => void;
};

/** What the wall is asked, and as much of the answer as has been worked out. */
type Work = { base: Base; draft: Draft; content: Content; offers: readonly Offer[] | null; done: Map<string, Entry>; samples: Map<string, ReturnType<typeof sampleOf>> };
/** An example on a dimmed card is another picture than the scene its click will insert one day, so it has a name of its own. */
const example = (key: string): string => `example:${key}`;
const FIRST: Draft = { text: FIRST_WORDS, choice: {} };

/** Decides what is worked out, what is drawn, and when cards move. No React here, and time comes from outside, so the order of things is tested with a clock moved by hand. */
export function createDirector({ store, session, families, clock, calm }: { store: EditorStore; session: Session; families: (style: string) => ReadonlySet<string>; clock: Clock; calm: () => boolean }): Director {
  const painter = createPainter<Drawn>((a, b) => a.still === b.still && deepEqual(a.look, b.look) && deepEqual(a.shot, b.shot)), listeners = new Set<() => void>();
  let state: DirectorState = { wall: null, tour: quietTour, general: false, waiting: null };
  let project: Pick<ProjectResponse, "plate" | "headGuide"> = { plate: null }, still: string | null = null, look: Look | null = null, visible: ReadonlySet<string> = new Set();
  let work: Work | null = null, landed: Work | null = null, played: Work | null = null; // asked, on the wall, and the last one the tour played for
  let working: (() => void) | null = null, painting: (() => void) | null = null, beat: (() => void) | null = null, ticking: (() => void) | null = null, due = false, open = true;
  let held: { key: string; run: () => void; lacks: readonly string[] } | null = null; // the click that waits for its card, and the lines its picture lacked when he clicked

  const set = (next: Partial<DirectorState>): void => { if (!open) return; state = { ...state, ...next }; for (const listener of [...listeners]) listener(); };
  const send = (event: TourEvent): void => {
    const next = tour(state.tour, event);
    if (!open || next === state.tour) return;
    ticking?.(); ticking = null;
    const start = nextStart(next);
    if (start !== null) ticking = clock.after(Math.max(0, start - clock.now()), () => { ticking = null; send({ type: "tick", now: clock.now() }); });
    set({ tour: next });
  };
  const sameWords = (a: Work | null, b: Work): boolean => a !== null && targetKey(a.base.target) === targetKey(b.base.target) && deepEqual(a.draft, b.draft);

  /** The ready cards on screen whose picture is up to date may play. */
  const cast = (): void => {
    const keys = (state.wall?.entries ?? []).flatMap(({ card, state: is }) => (is === "ready" && visible.has(card.key) && painter.fresh(card.key) ? [card.key] : []));
    if (!deepEqual(keys, state.tour.order)) send({ type: "wall", keys });
  };
  const quiet = (): void => { beat?.(); beat = null; };
  /** Whether a card shows what a click on it does now: the wall answers the box, and nothing newer waits to be drawn for it. */
  const current = (key: string): boolean => work !== null && work === landed && painter.fresh(key);
  /** Makes the click that waited for this moment. */
  const release = (): void => {
    const { key, run, lacks } = held!, entry = landed!.done.get(key);
    held = null;
    if (entry?.placed.ok && !entry.same && entry.placed.missing.every((line) => lacks.includes(line))) run();
  };
  const paint = (): void => {
    painting = null;
    if (held && current(held.key)) { painting = clock.turn(paint); return release(); }
    const key = painter.next(held?.key);
    if (key !== null) {
      quiet(); painter.draw(key); set({}); send({ type: "drawn", key }); cast();
      painting = clock.turn(paint);
    } else if (due && !beat && visible.size) beat = clock.after(PACE.beforeTour, () => {
      beat = null; due = false;
      if (calm() || !landed) return;
      const same = sameWords(played, landed);
      played = landed; send({ type: "settled", now: clock.now(), ...(same ? { same: true as const } : {}) });
    });
  };
  const draw = (): void => { if (open && !painting) paint(); };

  /** Asks for the picture of every card on the wall. One that looks the same is not drawn again. */
  const pictures = (): void => {
    if (!landed || !state.wall) return;
    const next = lookOf(landed.base.edit, project), wanted = new Map<string, Drawn>(), shared = look && deepEqual(look, next) ? look : next;
    look = shared;
    const add = (key: string, edit: Base["edit"], scene: Shot["scene"], missing: readonly string[]): void => { const shot = shotOf(edit, scene, project.headGuide); wanted.set(key, { look: shared, shot, still: scene.layout !== "takeover" || shot.window ? still : null, missing }); };
    for (const { placed, card } of state.wall.entries) if (placed.ok) add(card.key, placed.edit, placed.scene, placed.missing);
    for (const { placed, card, section } of state.wall.entries) { const sample = !placed.ok && section === state.waiting && landed.samples.get(card.key); if (sample) add(example(card.key), sample.edit, sample.scene, []); }
    painter.want(wanted, [...wanted.keys()]);
    // A card that was stopped in the middle of a move and looks the same with the new words is let go now, not when it is drawn.
    for (const key of state.tour.frozen) if (!wanted.has(key) || painter.fresh(key)) send({ type: "drawn", key });
    cast(); draw();
  };

  const now = () => { const { target } = session.getState(); return target && (spotOf(store.getSnapshot().manifest, target)?.old ?? null); };
  /** Which card the video shows. A click changes nothing else on the wall. */
  const mark = (): void => {
    if (!landed || !state.wall) return;
    const scene = now();
    for (const [key, entry] of landed.done) { const marks = marksOf(entry.card, entry.placed, scene); if (marks.current !== entry.current || marks.same !== entry.same) landed.done.set(key, { ...entry, ...marks }); }
    const entries = state.wall.entries.map(({ card }) => landed!.done.get(card.key)!);
    if (entries.some((entry, i) => entry !== state.wall!.entries[i])) set({ wall: { ...state.wall, entries } });
  };
  const listed = (offers: readonly Offer[]): readonly Offer[] => (state.general ? offers : offers.filter(({ section }) => section !== "general"));
  const land = (job: Work): void => {
    const { slot } = endingAt(job.base.edit, job.base.target), offers = job.offers!, done = listed(offers).flatMap(({ card }) => job.done.get(card.key) ?? []); // a list that was just opened may still be in work
    // A gap gains or loses its scene id on click or undo. Refresh the affected pictures without restarting the tour.
    const gapClick = landed?.base.id !== job.base.id && sameWords(landed, job);
    if (job !== landed) due = job.draft !== FIRST && !gapClick;
    landed = job;
    set({ wall: { content: job.content, ending: slot, general: offers.filter(({ section }) => section === "general").length, entries: SECTIONS.flatMap((section) => arrange(done.filter((entry) => entry.section === section), job.content, slot)) } });
    mark(); pictures();
  };
  /** Works card by card and lets the page breathe between pieces. The wall lands whole; the examples of an opened list come after it. */
  const run = (): void => {
    working = null;
    const job = work, start = clock.now();
    if (!job) return;
    const full = (): boolean => { if (clock.now() - start < PACE.piece) return false; working = clock.after(0, run); return true; };
    job.offers ??= offersFor(job.base, families(job.base.edit.style));
    const wanted = listed(job.offers), scene = now();
    for (const offer of wanted) if (!job.done.has(offer.card.key)) { if (full()) return; job.done.set(offer.card.key, entryFor(job.base, job.content, offer, scene)); }
    if (job !== landed || state.wall?.entries.length !== wanted.length) land(job);
    let more = false;
    for (const entry of state.wall!.entries) if (!entry.placed.ok && entry.section === state.waiting && !job.samples.has(entry.card.key)) { if (full()) return; job.samples.set(entry.card.key, sampleOf(job.base, entry, job.content)); more = true; }
    if (more || state.waiting) pictures();
  };
  const later = (ms: number): void => { working?.(); working = open ? clock.after(ms, run) : null; };

  const ask = (): void => {
    const { draft: written } = session.getState(), base = session.base(), empty = !written.text.trim(), draft = empty ? FIRST : written;
    if (!base || (empty && landed && targetKey(landed.base.target) === targetKey(base.target))) {
      // A box he emptied asks nothing: its last wall stays, dimmed by the tab, until there are words again. A place that never had words shows the shapes with an example.
      held = null;
      working?.(); working = null; work = landed; due = false; quiet(); send({ type: "stop" });
      if (!base) { work = landed = null; if (state.wall) set({ wall: null }); }
      return;
    }
    const same = (job: Work | null): boolean => job !== null && deepEqual(job.draft, draft) && deepEqual(job.base, base);
    if (same(work)) { if (work === landed) mark(); return; }
    held = null;
    if (same(landed)) { working?.(); working = null; work = landed; due = true; mark(); pictures(); return; }
    const typing = work !== null && work.base.id === base.id && targetKey(work.base.target) === targetKey(base.target);
    work = { base, draft, content: parseContent(draft.text, draft.choice), offers: null, done: new Map(), samples: new Map() };
    due = false; quiet(); send({ type: "typed" }); later(typing ? PACE.quiet : 0);
  };
  const leave = session.subscribe(ask);

  return {
    getState: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    shown: (key) => painter.shown(landed?.done.get(key)?.placed.ok === false ? example(key) : key),
    project: (next) => { project = next; pictures(); ask(); },
    still: (url) => { still = url; pictures(); },
    see: (keys) => { visible = keys; if (held && !keys.has(held.key)) held = null; painter.see(new Set([...keys].flatMap((key) => [key, example(key)]))); cast(); draw(); },
    hover: (key) => send({ type: "hover", key }),
    ended: (key) => send({ type: "ended", key }),
    failed: (key) => {
      const entry = landed?.done.get(key), newer = painter.shown(key) !== null && !painter.fresh(key);
      if (landed && entry && !entry.placed.ok) { landed.samples.set(key, null); painter.drop(example(key)); set({}); return pictures(); } // it was the example: its card waits without a picture
      painter.drop(key); set({});
      if (!landed || !entry?.placed.ok || newer) return; // the words that failed are gone already, and the new ones are still to be drawn
      landed.done.set(key, { ...entry, state: "waiting", placed: { ok: false, why: { kind: "refused", long: true, detail: "it cannot be drawn with these words", crash: true } } });
      land(landed);
      if (state.waiting && work === landed && !working) later(0);
    },
    when: (key, run) => {
      if (!landed?.done.get(key)?.placed.ok) return;
      held = { key, run, lacks: painter.shown(key)?.missing ?? [] };
      if (current(key)) return release();
      if (work !== landed) later(0); // nobody types any more
      draw();
    },
    stop: () => { due = false; quiet(); send({ type: "stop" }); },
    again: () => { if (!state.tour.open && landed) { due = true; draw(); } },
    general: (open) => { set({ general: open }); if (landed && work === landed && !working) later(0); },
    waiting: (section) => { set({ waiting: section }); if (landed && work === landed && !working) later(0); },
    close: () => { leave(); for (const cancel of [working, painting, beat, ticking]) cancel?.(); working = painting = beat = ticking = null; work = landed = held = null; open = false; },
  };
}
