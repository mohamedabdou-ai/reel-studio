import type { EditManifest } from "../../prepared-edit/schema.ts";
import { playOnce, type Bus } from "../shell/play-once.ts";
import type { EditorStore } from "../store.ts";
import type { Card } from "./cards.ts";
import type { Director } from "./director.ts";
import type { Edge, Why } from "./place.ts";
import type { Session } from "./session.ts";
import { restFrame } from "./shot.ts";
import { spotOf, type Target } from "./target.ts";
import type { Entry } from "./wall.ts";

/** What the creator's hand does in the tab, and what follows from it on the wall and in the preview. */
export type Hands = {
  use: (card: Card) => Why | null; // the reason when the card cannot be put there
  back: () => readonly Edge[] | null; step: (by: 1 | -1) => void;
  point: (key: string, by: "mouse" | "keys", on: boolean) => void;
  close: () => void;
};

/** Arrows land at the start of a gap. The wall shares one presenter frame, at rest for the most common ready length. */
export function viewOf(edit: EditManifest, target: Target | null, entries: readonly Entry[] = []): number | null {
  const spot = target && spotOf(edit, target);
  if (!spot) return null;
  if (spot.old) return spot.from + restFrame(spot.old, edit.source.fps);
  const counts = new Map<number, number>();
  for (const { state, placed } of entries) if (state === "ready" && placed.ok && placed.scene.fromFrame === spot.from) {
    const length = placed.scene.durationInFrames;
    counts.set(length, (counts.get(length) ?? 0) + 1);
  }
  const durationInFrames = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return spot.from + (durationInFrames ? restFrame({ durationInFrames }, edit.source.fps) : 0);
}

export function createHands({ store, session, director, bus, later }: { store: EditorStore; session: Session; director: Pick<Director, "stop" | "hover">; bus: Bus; later?: (run: () => void) => void }): Hands {
  const pointed: Record<"mouse" | "keys", string | null> = { mouse: null, keys: null };
  /** Shows a place without playing it. The jump also ends a scene that is playing, or one that is about to. */
  const rest = (): void => {
    const frame = viewOf(store.getSnapshot().manifest, session.getState().target);
    bus.pause();
    if (frame !== null) session.seek(frame);
  };
  const leave = bus.subscribe(() => { if (bus.isPlaying()) director.stop(); });
  return {
    use: (card) => {
      director.stop();
      const placed = session.use(card);
      if (!placed.ok) return placed.why;
      const { fromFrame: from } = placed.scene;
      playOnce({ ...store, seek: session.seek }, bus, { from, to: from + restFrame(placed.scene, placed.edit.source.fps) }, later);
      return null;
    },
    back: () => {
      const left = session.back();
      if (left) { director.stop(); rest(); }
      return left;
    },
    step: (by) => { const { target } = session.getState(); session.step(by); if (session.getState().target !== target) rest(); },
    // A keyboard and a mouse can each be on a card; the mouse is the one that moves, so it wins.
    point: (key, by, on) => { if (on) pointed[by] = key; else if (pointed[by] === key) pointed[by] = null; director.hover(pointed.mouse ?? pointed.keys); },
    close: leave,
  };
}
