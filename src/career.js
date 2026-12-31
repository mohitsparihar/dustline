// The career: chapters of roads, each driven in its own car, with three stars to win. Free driving is untouched by any of it.
// No screens in here. Targets were measured in each event's own car (tools/lab/careergoals.mjs).
// time: seconds for the second star. The third is drift points, or fast: a quicker time on roads with hardly a bend.
export const MODE = 'medium', SHARE = 0.6; // everybody drives the same handling; share of a chapter's stars that opens the next
export const CHAPTERS = [
  { id: 'city', name: 'City Start', car: 0, tip: 'Steer early and gently. Wide roads forgive a lot.', events: [{ road: 'mumbai', time: 114, fast: 106 }, { road: 'ecr', time: 97, fast: 94 }, { road: 'delhi', time: 159, drift: 40e3 }, { road: 'sam', time: 128, drift: 5e3 }] },
  { id: 'hills', name: 'Green Hills', car: 1, tip: 'This car pushes from the back. Turn in, let the tail swing, and ride it out.', events: [{ road: 'munnar', time: 155, drift: 120e3 }, { road: 'valparai', time: 139, drift: 70e3 }, { road: 'amboli', time: 154, drift: 120e3 }, { road: 'noida', time: 203, drift: 90e3 }, { road: 'sohra', time: 149, drift: 100e3 }] },
];
const all = CHAPTERS.flatMap((c, k) => c.events.map((e, i) => ({ ...e, car: c.car, chapter: k, at: i })));
export const eventFor = (road) => all.find((e) => e.road === road) || null;
export const nextOf = (road) => all[all.findIndex((e) => e.road === road) + 1] || null;
// Stars are three separate bits, so winning one never costs another: 1 finished, 2 in time, 4 the third.
export const won = (e, t, points) => 1 | (t <= e.time ? 2 : 0) | ((e.fast ? t <= e.fast : points >= e.drift) ? 4 : 0);
export const count = (bits) => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1);
export const mine = (save, road) => (save.career && save.career[road]) || { stars: 0, t: null, points: 0 };
export const starsIn = (save, k) => CHAPTERS[k].events.reduce((n, e) => n + count(mine(save, e.road).stars), 0);
export const needed = (k) => (k ? Math.ceil(CHAPTERS[k - 1].events.length * 3 * SHARE) : 0); // stars in the chapter before
export const isOpen = (save, k) => k === 0 || (k < CHAPTERS.length && isOpen(save, k - 1) && starsIn(save, k - 1) >= needed(k));
// Writes a finished run into the save. Says which stars are new and whether a chapter has just opened.
export function record(save, road, t, points) {
  const e = eventFor(road), had = mine(save, road), now = won(e, t, points), was = CHAPTERS.map((_, k) => isOpen(save, k));
  (save.career ||= {})[road] = { stars: had.stars | now, t: had.t === null ? t : Math.min(had.t, t), points: Math.max(had.points, points) };
  const opened = CHAPTERS.findIndex((_, k) => !was[k] && isOpen(save, k)); return { now, fresh: now & ~had.stars, stars: had.stars | now, opened: opened < 0 ? null : opened };
}
// The road to suggest: the first open event without a star, then the first with one missing.
export function suggest(save) { const open = all.filter((e) => isOpen(save, e.chapter)); return open.find((e) => !mine(save, e.road).stars) || open.find((e) => count(mine(save, e.road).stars) < 3) || null; }
