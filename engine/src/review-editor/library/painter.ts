/** Drawing every card in one React update freezes the page for seconds, so the wall draws one card per turn: the ones on screen first, in the order of the wall. */
export type Painter<T> = {
  want: (pictures: ReadonlyMap<string, T>, order: readonly string[]) => void;
  see: (keys: ReadonlySet<string>) => void;
  next: (first?: string) => string | null; // `first` goes before the others when it has something to draw
  draw: (key: string) => void;
  drop: (key: string) => void;       // forgets a picture that failed
  shown: (key: string) => T | null;
  fresh: (key: string) => boolean;   // drawn, and with nothing newer to draw
  subscribe: (listener: () => void) => () => void;
};

export function createPainter<T>(same: (a: T, b: T) => boolean): Painter<T> {
  const drawn = new Map<string, T>(), listeners = new Set<() => void>();
  let wanted = new Map<string, T>(), order: readonly string[] = [], visible: ReadonlySet<string> = new Set();
  return {
    want: (pictures, next) => {
      order = next;
      wanted = new Map([...pictures].filter(([key, picture]) => { const now = drawn.get(key); return now === undefined || !same(now, picture); }));
    },
    see: (keys) => { visible = keys; },
    next: (first) => [...(first === undefined ? [] : [first]), ...order].find((key) => wanted.has(key) && visible.has(key)) ?? null,
    draw: (key) => {
      const picture = wanted.get(key);
      if (picture === undefined) return;
      wanted.delete(key); drawn.set(key, picture);
      for (const listener of [...listeners]) listener();
    },
    drop: (key) => { drawn.delete(key); },
    shown: (key) => drawn.get(key) ?? null,
    fresh: (key) => drawn.has(key) && !wanted.has(key),
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
