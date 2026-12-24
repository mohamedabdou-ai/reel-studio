import { FAMILY_DESIGNS } from "../../styles/family-designs";
import { CARDS } from "../library/cards.ts";
import { createDirector, type Clock, type Director } from "../library/director.ts";
import { createHands, viewOf, type Hands } from "../library/hands.ts";
import limits from "../library/limits.json" with { type: "json" };
import { createSession, type Session } from "../library/session.ts";
import { playerBus } from "../shell/player-bus.ts";
import type { EditorStore } from "../store.ts";

/** Runs next, without the four milliseconds a browser adds to nested zero timers. */
function soon(run: () => void): () => void {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); run(); };
  port2.postMessage(null);
  return () => port1.close();
}
export const pageClock: Clock = {
  now: () => performance.now(),
  after: (ms, run) => {
    if (ms <= 0) return soon(run);
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
  // A frame callback runs before the page paints, so the work waits for the first moment after it.
  turn: (run) => {
    let cancel = (): void => cancelAnimationFrame(frame);
    const frame = requestAnimationFrame(() => { cancel = soon(run); });
    return () => cancel();
  },
};

const families = (style: string): ReadonlySet<string> => new Set(Object.keys((FAMILY_DESIGNS as Record<string, object | undefined>)[style] ?? {}));
const calm = (): boolean => playerBus.isPlaying() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const sessions = new WeakMap<EditorStore, Session>();
export type Library = { session: Session; director: Director; hands: Hands };
/** Everything the tab works with. The words, the place and the way back belong to the open editor, so they are there again after a visit to another tab; what is drawn belongs to this visit. */
export function openLibrary(store: EditorStore): Library & { close: () => void } {
  const session = sessions.get(store) ?? createSession(store);
  sessions.set(store, session);
  const director = createDirector({ store, session, families, clock: pageClock, calm }), hands = createHands({ store, session, director, bus: playerBus });
  session.open();
  // Beside the editor's other handles in entry.tsx: scripts/library-check.mjs reads the wall here, measures it without its limits and looks at a card's scene where the card rests.
  const page = globalThis as { __review?: Record<string, unknown> };
  if (page.__review) page.__review.library = { session, director, cards: CARDS, limits, view: () => viewOf(store.getSnapshot().manifest, session.getState().target) };
  return { session, director, hands, close: () => { hands.close(); director.close(); } };
}
