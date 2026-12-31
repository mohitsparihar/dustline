// Page script: renders the synthesised sounds with the original tone(), hiss() and sched() code.
import { synth, render, put, seed } from '/harness.mjs';

const R = 48000;
const cfg = await (await fetch('/cfg.json')).json();
seed(7);

async function shot(name, len, fn) {
  const a = synth(len + 0.03, R);
  fn(a, a.ctx);
  await put(name, await render(a));
}

await shot('click', 0.07, (a) => a.click());
for (let n = 1; n <= cfg.scores; n++) await shot('score' + n, 0.37, (a) => a.score(n));
await shot('count', 0.16, (a) => a.count(false));
await shot('go', 0.5, (a) => a.count(true));
await shot('thud', 0.18, (a) => a.thud(7.5));
for (let i = 0; i < cfg.pops; i++) await shot('pop' + i, 0.3, (a) => { for (let k = 0; k < 3; k++) a.hiss(0.05 + k * 0.07 + Math.random() * 0.05, 0.05, 0.07, 300, a.sfx); });

// land() split into stems that each scale linearly with one factor.
for (let i = 0; i < cfg.masses.length; i++) {
  const h = cfg.masses[i], n = cfg.landRef;
  await shot('thump' + i, 0.16 + 0.12 * h, (a) => a.tone(118 / Math.sqrt(h), 0, 0.16 + 0.12 * h, 0.2 + 0.4 * n, 'sine', a.sfx, 34));
  await shot('knock' + i, 0.09, (a) => a.tone(210 / h, 0.012, 0.07, 0.1 * n, 'triangle', a.sfx, 90));
  await shot('knockb' + i, 0.34, (a) => { a.tone(210 / h, 0.012, 0.07, 0.1 * n, 'triangle', a.sfx, 90); a.tone(74 / Math.sqrt(h), 0.2, 0.14, 0.12 * n, 'sine', a.sfx, 40); });
}
for (let i = 0; i < cfg.loose.length; i++) {
  const l = cfg.loose[i], n = cfg.landRef;
  await shot('grit' + i, 0.08 + 0.14 * l, (a) => a.hiss(0, 0.08 + 0.14 * l, (0.08 + 0.2 * l) * n, l ? 700 : 1500, a.sfx));
}

// Music: two passes of the 64-step loop; the second pass carries the tails of the first.
{
  const step = 60 / 104 / 4, len = Math.round(64 * step * R);
  const a = synth((2 * len) / R + 0.1, R);
  Object.defineProperty(a.ctx, 'state', { get: () => 'running' });
  let now = 0; Object.defineProperty(a.ctx, 'currentTime', { get: () => now, configurable: true });
  a.wantMusic = true; a.next = 0; a.beat = 0;
  while (a.beat < 128) { now = a.next; a.sched(); }
  const d = await render(a);
  await put('music', d.slice(len, 2 * len));
}
