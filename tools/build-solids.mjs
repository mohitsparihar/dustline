// Lists everything a car can hit on every stage, for the server. Run after changing scenery: node tools/build-solids.mjs
// The scenery code draws a few signs, so it gets a stand-in for the browser's canvas.
import { writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
export async function solidsOf(stage) {
  const ctx = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => ({ addColorStop() {} })), set: () => true }), canvas = () => ({ getContext: () => ctx });
  globalThis.document ??= { createElement: canvas, createElementNS: canvas };
  const { World } = await import('../src/world.js'), { Track } = await import('../src/track.js'); return new World(new Track(stage).prepare()).solids.list;
}
export async function listSolids() { const { STAGES } = await import('../src/stages.js'), o = {}; for (const s of STAGES) o[s.id] = await solidsOf(s); return o; }
if (process.argv[1] === fileURLToPath(import.meta.url)) { const all = await listSolids(); writeFileSync(new URL('../server/solids.json', import.meta.url), JSON.stringify(all)); console.log(Object.entries(all).map(([k, v]) => `${k} ${v.length}`).join(', ')); }
