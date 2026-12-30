// Puts roads and cars into the game's database, without a new version of the game.
//   node --env-file=.env.local tools/publish.mjs road myroad.json     check it, then publish it (car works the same way)
//   node --env-file=.env.local tools/publish.mjs hide road myroad     take it down again
//   node --env-file=.env.local tools/publish.mjs list                 what is there now
//   node tools/publish.mjs check road myroad.json                     only check it
//   node tools/publish.mjs sql road myroad.json > myroad.sql          check it and write the SQL that publishes it, when there is no key at hand
//   node tools/publish.mjs copy road valparai myroad.json             start from a built-in road (or car)
// The file's name is its id. .env.local holds SUPABASE_URL and SUPABASE_SECRET_KEY; keep that file to yourself.
import { readFileSync, writeFileSync } from 'node:fs'; import { basename } from 'node:path'; import { storeFrom } from '../server/store.js'; import { STAGES } from '../src/stages.js'; import { CARS } from '../src/physics.js'; import { checkRoad, checkCar, publishSql } from './lab/check-content.mjs';
const a = process.argv.slice(2), KINDS = ['road', 'car'], stop = (s) => { console.error(s); process.exit(1); }, store = () => storeFrom(process.env) || stop('No database settings. Put SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local and add --env-file=.env.local after node.');
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v), same = (x, y) => JSON.stringify(sorted(x || {})) === JSON.stringify(sorted(y || {})); // the database keeps names in its own order
if (a[0] === 'list') { const l = await store().contentList(); console.log(l.length ? l.map((p) => `${p.kind} ${p.id}, version ${p.rev}`).join('\n') : 'Nothing published yet.'); }
else if (a[0] === 'hide' && KINDS.includes(a[1]) && a[2]) console.log((await store().hide(a[1], a[2])) ? `${a[2]} is taken down.` : `There is no ${a[1]} called ${a[2]}.`);
else if (a[0] === 'copy' && KINDS.includes(a[1]) && a[3]) {
  let d; if (a[1] === 'road') { const s = STAGES.find((q) => q.id === a[2]); if (!s || !s.rise) stop(`Roads that can be copied: ${STAGES.filter((q) => q.rise).map((q) => q.id).join(', ')}`); const { land, id, route, ...rest } = s; d = { ...rest, route: JSON.parse(readFileSync(new URL('../src/routes.json', import.meta.url)))[route] }; }
  else { const c = CARS.find((q) => q.id === a[2]); if (!c) stop(`Cars: ${CARS.map((q) => q.id).join(', ')}`); d = { like: c.id, name: 'My Car', short: 'My car', line: 'One short sentence about how it drives.', stats: [3, 3, 3], num: '42', paints: [[0xe34b36, 0xf6ecd2]], spec: { bhp: c.bhp, mass: c.mass, tyre: c.tyre } }; } writeFileSync(a[3], JSON.stringify(d, null, a[1] === 'car' ? 2 : 0)); console.log(`Wrote ${a[3]}.`);
} else {
  const sql = a[0] === 'sql', only = a[0] === 'check' || sql, [kind, file] = only ? a.slice(1) : a; if (!KINDS.includes(kind) || !file) stop('Say what to do: road, car, hide, list, check, sql or copy. The top of tools/publish.mjs explains each.'); if (sql && kind !== 'road') stop('Only roads can be written as SQL.');
  const id = basename(file, '.json'); let d, r; try { d = JSON.parse(readFileSync(file, 'utf8')); r = await (kind === 'road' ? checkRoad : checkCar)(id, d); } catch (e) { stop(`Not published: ${e.message}`); } (sql ? console.error : console.log)(`Checked ${id}: ${r.note}`);
  if (sql) console.log(publishSql(id, d, r.solids));
  if (!only) { const s = store(), old = await s.contentPiece(kind, id); if (kind === 'car' && old && !(same(old.data.spec, d.spec) && old.data.like === d.like)) stop('Not published: this car is already out, and changing how it drives would make old times unfair. Publish it under a new id instead.'); const rev = await s.publish(kind, id, d, r.solids); console.log(`Published ${kind} ${id}, version ${rev}. Players get it the next time they open the game, within a minute or so.`); }
}
