// Downloads the roads and cars published on the live Dustline site (read only) into tools/bake/roads.
// node tools/bake/fetch-content.mjs [https://dustline-three.vercel.app]
import fs from 'node:fs';
const base = process.argv[2] || 'https://dustline-three.vercel.app', dir = new URL('./roads/', import.meta.url).pathname;
const get = async (q) => { const r = await fetch(base + '/api/content' + q); if (!r.ok) throw new Error(`content ${r.status}`); return r.text(); };
const list = await get('');
for (const { kind, id, rev } of JSON.parse(list)) { fs.writeFileSync(`${dir}${id}.json`, await get(`?kind=${kind}&id=${id}&rev=${rev}`)); console.log(kind, id, rev); }
fs.writeFileSync(dir + 'index.list', list);
