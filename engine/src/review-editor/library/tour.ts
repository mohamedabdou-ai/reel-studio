export type Play = "rest" | "tour" | "loop" | "frozen";
export type TourEvent = { type: "wall"; keys: readonly string[] } // the ready cards on screen, in wall order
  | { type: "settled"; now: number; same?: true } | { type: "drawn"; key: string } | { type: "tick"; now: number } | { type: "ended"; key: string } | { type: "hover"; key: string | null } | { type: "typed" } | { type: "stop" };
export type TourState = { order: readonly string[]; starts: ReadonlyMap<string, number>; toured: ReadonlySet<string>; hover: string | null; frozen: ReadonlySet<string>; open: boolean; last: number };
export const TOUR = { cards: 3, besideHover: 2, stagger: 500 } as const;

export const quietTour: TourState = { order: [], starts: new Map(), toured: new Set(), hover: null, frozen: new Set(), open: false, last: -Infinity };

const room = (state: TourState): number => (state.hover === null ? TOUR.cards : TOUR.besideHover) - state.starts.size;
const waitingIn = (state: TourState): string[] => (state.open ? state.order.filter((key) => !state.toured.has(key) && !state.starts.has(key) && key !== state.hover) : []);

/** Lets the next card in when there is a place and half a second has passed since the last one started. */
function admit(state: TourState, now: number): TourState {
  const [key] = waitingIn(state);
  if (key === undefined || room(state) <= 0 || now - state.last < TOUR.stagger) return state;
  return { ...state, starts: new Map(state.starts).set(key, now), last: now };
}
/** Takes cards off the stage. `done` says their turn is over; without it they wait for another. */
const leave = (state: TourState, keys: readonly string[], done = true): TourState => {
  const starts = new Map(state.starts);
  for (const key of keys) starts.delete(key);
  return { ...state, starts, toured: done ? new Set([...state.toured, ...keys]) : state.toured };
};

export function tour(state: TourState, event: TourEvent): TourState {
  switch (event.type) {
    case "wall": return { ...leave(state, [...state.starts.keys()].filter((key) => !event.keys.includes(key))), order: event.keys };
    // `same`: the words are the ones the cards already played, so nobody's turn begins again.
    case "settled": return admit({ ...state, open: true, frozen: new Set(), ...(event.same ? {} : { toured: new Set(), starts: new Map(), last: -Infinity }) }, event.now);
    case "drawn": return state.frozen.has(event.key) ? { ...state, frozen: new Set([...state.frozen].filter((key) => key !== event.key)) } : state;
    case "tick": return admit(state, event.now);
    case "ended": return state.starts.has(event.key) ? leave(state, [event.key]) : state;
    case "hover": {
      if (event.key === null) return { ...state, hover: null };
      // The card pointed at is being watched, so its turn is over. One that only makes room for it plays later, from its beginning.
      const watched = leave({ ...state, hover: event.key }, state.starts.has(event.key) ? [event.key] : []);
      return leave(watched, [...watched.starts.keys()].slice(TOUR.besideHover), false);
    }
    case "typed": return { ...state, open: false, frozen: new Set([...state.frozen, ...state.starts.keys(), ...(state.hover ? [state.hover] : [])]), starts: new Map(), hover: null };
    case "stop": return { ...leave(state, [...state.starts.keys()]), open: false, frozen: new Set(), hover: null };
  }
}
export const playOf = (state: TourState, key: string): Play => (state.frozen.has(key) ? "frozen" : state.hover === key ? "loop" : state.starts.has(key) ? "tour" : "rest");
export const nextStart = (state: TourState): number | null => (waitingIn(state).length && room(state) > 0 ? state.last + TOUR.stagger : null);
