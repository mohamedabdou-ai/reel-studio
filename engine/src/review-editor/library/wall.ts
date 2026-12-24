import type { EditManifest, EditScene } from "../../prepared-edit/schema.ts";
import { captionOverlayVisible } from "../../prepared-edit/visibility.ts";
import { familySupported, ownSceneStyle } from "../../styles/registry.ts";
import { deepEqual } from "../ops/paths.ts";
import { KIT_LAYOUT, isKitFamily } from "../ops/templates.ts";
import { CARDS, cardOf, type Card, type Group } from "./cards.ts";
import { spokenText, type Content } from "./content.ts";
import { limitsOf, placeCard, secondsUp, whyNot, type Placed } from "./place.ts";
import { endingAt, spotOf, type Target } from "./target.ts";

export type Section = "own" | "moves" | "general";
export type Offer = { card: Card; section: Section };
/** A gap keeps the id of the first card put there, including for the head guide in the other pictures. */
export type Base = { edit: EditManifest; target: Target; id?: string };
export type Entry = Offer & { placed: Placed; state: "ready" | "gap" | "waiting"; current: boolean; same: boolean };

/** The sections in the order they stand on the wall. */
export const SECTIONS: readonly Section[] = ["own", "moves", "general"];
/** These two draw across the caption line in every style but magazine, which draws its own. */
const ON_CAPTION: ReadonlySet<string> = new Set(["arabic-type:redacted-stamp", "arabic-type:echo-stack"]);
/** Shapes drawn around the creator's picture: a project without one can never show them. */
const onSpeaker = (family: string): boolean => family === "layered-speaker" || (isKitFamily(family) && KIT_LAYOUT[family] !== "takeover");

export function offersFor({ edit, target }: Base, drawn: ReadonlySet<string>, options: { unmeasured?: boolean } = {}): Offer[] {
  const ending = endingAt(edit, target), spot = spotOf(edit, target), captions = captionOverlayVisible(edit);
  if (!spot) return [];
  return CARDS.flatMap((card): Offer[] => {
    const owner = ownSceneStyle(card.family);
    if ((owner !== undefined && owner !== edit.style) || !familySupported(edit.style, card.family)) return [];
    // Grid Glide draws its own two endings, so the shared pair would be a plain copy of them.
    if (card.ending ? card.ending !== ending.slot || (edit.style === "grid-glide") !== card.family.startsWith("glide-") : ending.held) return [];
    if (edit.contentMode === "graphics" && onSpeaker(card.family)) return [];
    if (captions && ON_CAPTION.has(card.key) && edit.style !== "magazine-interview") return [];
    if (card.family === "kinetic-text" && !spokenText(edit, spot.from, spot.from + spot.room)) return [];
    if (!options.unmeasured && !limitsOf(edit.style, card)) return [];
    return [{ card, section: card.family === "arabic-type" ? "moves" : owner === edit.style || drawn.has(card.family) ? "own" : "general" }];
  });
}

/** What a card says about the scene the video shows now: it has the same shape, and a click on it would change nothing. */
export function marksOf(card: Card, placed: Placed, now: EditScene | null): Pick<Entry, "current" | "same"> {
  const current = now !== null && cardOf(now)?.key === card.key;
  return { current, same: current && placed.ok && deepEqual({ ...placed.scene, id: "" }, { ...now, id: "" }) };
}
export function entryFor({ edit, target, id }: Base, content: Content, offer: Offer, now: EditScene | null): Entry {
  const placed = placeCard(edit, target, offer.card, content, id);
  return { ...offer, placed, state: !placed.ok ? "waiting" : placed.missing.length ? "gap" : "ready", ...marksOf(offer.card, placed, now) };
}

/** The meanings in the order the words ask for them. */
function meanings(content: Content, ending: "comment" | "follow" | null): Group[] {
  const count = content.points.length;
  return [...new Set<Group>([...(ending ? ["ending" as const] : []), ...(content.number ? ["numbers" as const] : []), ...(count === 2 ? ["compare" as const] : []), ...(count >= 3 ? ["steps" as const] : []),
    "strong", "steps", "chat", "proof", "numbers", "compare", "ending"])];
}
export function arrange(entries: readonly Entry[], content: Content, ending: "comment" | "follow" | null): Entry[] {
  const rank = meanings(content, ending), out: Entry[] = [];
  for (const state of ["ready", "gap", "waiting"] as const) {
    const left = rank.map((group) => entries.filter((entry) => entry.state === state && entry.card.group === group));
    // Two of each meaning at a time, so the first row shows different ideas.
    while (left.some((list) => list.length)) for (const list of left) out.push(...list.splice(0, 2));
  }
  return out;
}

const waitingWord = (n: number): string => (n === 1 ? "شكل ينتظر" : n === 2 ? "شكلان ينتظران" : n <= 10 ? "أشكال تنتظر" : "شكلًا ينتظر");
/** The folded line of a section: how many cards wait and what unlocks them, each reason once. Lengths are one reason, from the shortest to the longest. */
export function unlockLine(entries: readonly Entry[], fps: number): string | null {
  const waiting = entries.flatMap((entry) => (entry.placed.ok ? [] : [entry.placed.why]));
  if (!waiting.length) return null;
  const lengths = waiting.flatMap((why) => (why.kind === "length" ? [why.frames] : [])), others = waiting.filter((why) => why.kind !== "length").map((why) => whyNot(why, fps));
  const [from, to] = [Math.min(...lengths), Math.max(...lengths)].map((frames) => secondsUp(frames, fps));
  return `+${waiting.length} ${waitingWord(waiting.length)}: ${[...new Set(others), ...(lengths.length ? [from === to ? `يحتاج ${from} ث` : `يحتاج من ${from} إلى ${to} ث`] : [])].join(" · ")}`;
}
export const mostlyShort = (entries: readonly Entry[]): boolean => entries.filter((entry) => !entry.placed.ok && entry.placed.why.kind === "length").length * 2 > entries.length;
