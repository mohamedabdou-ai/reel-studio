/** A clock that moves only when told to. `cost` is what each look at it takes, as real work would. */
export function handClock() {
  let time = 0, count = 0;
  const jobs = [], clock = {cost: 0, paint: 16, pending: () => jobs.length, now: () => (time += clock.cost), after: (ms, run) => { const job = {at: time + ms, order: count++, run}; jobs.push(job); return () => { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); }; }, turn: (run) => clock.after(clock.paint, run),
    go(ms) { const end = time + ms; for (;;) { const next = jobs.filter((job) => job.at <= end).sort((a, b) => a.at - b.at || a.order - b.order)[0]; if (!next) break; jobs.splice(jobs.indexOf(next), 1); time = Math.max(time, next.at); next.run(); } time = Math.max(time, end); }};
  return clock;
}
