import type { EditorStore } from "../store.ts";

export type Bus = { play: () => void; pause: () => void; isPlaying: () => boolean; subscribe: (listener: () => void) => () => void };

/** The preview jumps to a scene, plays it once and rests on its settled frame. A pause by hand or a jump elsewhere ends it, and the player is then left alone. */
export function playOnce(store: Pick<EditorStore, "getSnapshot" | "subscribe" | "seek">, bus: Bus, range: { from: number; to: number },
  later: (run: () => void) => void = (run) => { setTimeout(run, 60); }): () => void {
  let on = true, started = bus.isPlaying();
  const offs: (() => void)[] = [], end = (): void => { on = false; for (const off of offs) off(); };
  store.seek(range.from);
  const { seekNonce } = store.getSnapshot();
  offs.push(store.subscribe(() => {
    const now = store.getSnapshot();
    if (now.seekNonce !== seekNonce) end();
    else if (started && now.playhead >= range.to) { end(); bus.pause(); }
  }));
  offs.push(bus.subscribe(() => { if (bus.isPlaying()) started = true; else if (started) end(); }));
  later(() => { if (on) bus.play(); });
  return end;
}
