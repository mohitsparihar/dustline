// Page script: renders every comparison scenario through the original Web Audio code.
import { make, drive, put, seed } from '/harness.mjs';

const list = await (await fetch('/scenarios.json')).json();
const SOLO = { wind: ['wiG'], turbo: ['tuG'], gravel: ['grG'], skid: ['skG'], squeal: ['sqG', 'sq2G'] };

function car(s) {
  return { spec: { id: s.car, redline: s.redline }, throttle: s.gas, rpm: s.red * s.redline, boost: s.boost, shift: 0, speed: s.speed,
    wheels: [0, 1, 2, 3].map(() => ({ grounded: !s.air, surface: s.surf, slide: s.slide })) };
}

let i = 0;
for (const s of list) {
  seed(100 + i++);
  const a = await make(s.dur);
  let out;
  if (s.call === 'music') {
    a.wantMusic = true; a.next = 0.1;
    Object.defineProperty(a.ctx, 'state', { get: () => 'running' });
    out = await drive(a, s.dur, () => a.sched(), 20);
  } else if (s.call === 'pops') {
    for (let k = 0; k < 3; k++) a.hiss(0.55 + k * 0.07 + Math.random() * 0.05, 0.05, 0.07, 300, a.sfx);
    out = await drive(a, s.dur, () => {}, 10);
  } else if (s.call) {
    const tone = a.tone.bind(a), hiss = a.hiss.bind(a);
    a.tone = (f, t, ...r) => tone(f, t + 0.5, ...r); a.hiss = (t, ...r) => hiss(t + 0.5, ...r);
    a[s.call](...s.args);
    out = await drive(a, s.dur, () => {}, 10);
  } else {
    if (s.solo) for (const g of ['engG', 'wiG', 'tuG', 'grG', 'skG', 'sqG', 'sq2G']) if (!SOLO[s.solo].includes(g)) a[g].disconnect();
    const c = car(s);
    // Prime the rates so the first call does not count as a sudden jump from the default rate of 1.
    for (const st of [...a.sets[s.car].map((l) => l.stretch), a.coasts[s.car].stretch, a.sq, a.sq2, a.gr]) st.rate = 10;
    out = await drive(a, s.dur, () => a.drive(c));
  }
  await put(s.name, out);
}
