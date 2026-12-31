// The career: chapters of roads, each driven in its own car, with three stars to win. It opens the city's gates and puts roads on the map; every car stays free to use.
// No screens in here. Targets were measured in each event's own car (tools/lab/careergoals.mjs).
// time: seconds for the second star. The third is drift points, or fast: a quicker time on roads with hardly a bend.
export const MODE = 'medium', SHARE = 0.6; // everybody drives the same handling; share of a chapter's stars that opens the next
export const CHAPTERS = [
  { id: 'city', name: 'City Start', car: 0, tip: 'Steer early and gently. Wide roads forgive a lot.', events: [{ road: 'mumbai', time: 114, fast: 106 }, { road: 'ecr', time: 97, fast: 94 }, { road: 'delhi', time: 159, drift: 40e3 }, { road: 'sam', time: 128, drift: 5e3 }] },
  { id: 'hills', name: 'Green Hills', car: 1, tip: 'This car pushes from the back. Turn in, let the tail swing, and ride it out.', events: [{ road: 'munnar', time: 155, drift: 120e3 }, { road: 'valparai', time: 139, drift: 70e3 }, { road: 'amboli', time: 154, drift: 120e3 }, { road: 'noida', time: 203, drift: 90e3 }, { road: 'sohra', time: 149, drift: 100e3 }] },
  { id: 'dust', name: 'Dust and Mud', car: 2, tip: 'Loose ground slides early and stops late. Brake sooner than feels right.', events: [{ road: 'gata', time: 132, drift: 30e3 }, { road: 'mandalpatti', time: 142, drift: 25e3 }, { road: 'sela', time: 138, drift: 45e3 }, { road: 'zojila', time: 160, drift: 60e3 }] },
  { id: 'twisty', name: 'Tight and Twisty', car: 3, tip: 'The front wheels pull this car. Slow in, then let it drag you out of the bend.', events: [{ road: 'kolkata', time: 138, drift: 25e3 }, { road: 'penukonda', time: 139, drift: 80e3 }, { road: 'nandi', time: 146, drift: 60e3 }, { road: 'kolli', time: 140, drift: 80e3 }] },
  { id: 'japan', name: 'Japan Tour', car: 6, tip: 'One bend leads into the next. Swing straight from slide to slide.', events: [{ road: 'postroad', time: 118, drift: 60e3 }, { road: 'steamvalley', time: 124, drift: 75e3 }, { road: 'wayfarer', time: 136, drift: 130e3 }, { road: 'craterrim', time: 147, drift: 130e3 }, { road: 'azalea', time: 140, drift: 160e3 }, { road: 'seaward', time: 143, drift: 160e3 }] },
  { id: 'himalaya', name: 'High Himalaya', car: 4, tip: 'All the power, and nothing to catch you. Everything you have learnt, together.', events: [{ road: 'spiti', time: 152, drift: 100e3 }, { road: 'zuluk', time: 164, drift: 90e3 }, { road: 'khardung', time: 172, drift: 50e3 }, { road: 'copperleaf', time: 152, drift: 120e3 }] },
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
// The gates of the city. A road opens once its event has been finished; these four have no event and open with stars won in the city.
export const EXTRAS = { plumhill: 5, orchard: 10, northwind: 15, stonespire: 20 };
// 'open': drive it freely. 'event': its career event can be driven now. 'shut': not yet. Roads added later are open to everybody.
// A road driven to the end before, in any handling, stays open: nobody loses one, and a friend's challenge can open one.
export function gate(save, road, cityStars = 0) { if ([save, ...Object.values(save.books || {})].some((b) => (b.best || {})[road])) return 'open'; if (road in EXTRAS) return cityStars >= EXTRAS[road] ? 'open' : 'shut'; const e = eventFor(road); return !e || mine(save, road).stars ? 'open' : isOpen(save, e.chapter) ? 'event' : 'shut'; }
// The road to suggest: the first open event without a star, then the first with one missing. have: whether this road is on the device.
export function suggest(save, have = () => true) { const open = all.filter((e) => isOpen(save, e.chapter) && have(e.road)); return open.find((e) => !mine(save, e.road).stars) || open.find((e) => count(mine(save, e.road).stars) < 3) || null; }
