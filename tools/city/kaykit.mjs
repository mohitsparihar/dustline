// Pack a few street parts from KayKit: City Builder Bits by Kay Lousberg (CC0) for the Bengaluru free roam.
//   node tools/city/kaykit.mjs <folder with the .gltf, .bin and citybits_texture.png files>
// Source: github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0. Their palette picture becomes vertex colours, so they shade like everything else.
import { readFileSync, writeFileSync } from 'node:fs';
import { png } from './relief.mjs';

const dir = process.argv[2], tex = png(readFileSync(`${dir}/citybits_texture.png`)), out = {};
for (const [name, file, size] of [['signal', 'trafficlight_B', 6.2], ['bench', 'bench', 4.4], ['bin', 'trash_A', 9]]) {
  const g = JSON.parse(readFileSync(`${dir}/${file}.gltf`, 'utf8')), bin = readFileSync(`${dir}/${g.buffers[0].uri}`), pr = g.meshes[0].primitives[0];
  const get = (i, n, T, w) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], at = (v.byteOffset || 0) + (a.byteOffset || 0); return Array.from({ length: a.count * n }, (_, k) => bin[T](at + k * w)); };
  const p = get(pr.attributes.POSITION, 3, 'readFloatLE', 4), nr = get(pr.attributes.NORMAL, 3, 'readFloatLE', 4), uv = get(pr.attributes.TEXCOORD_0, 2, 'readFloatLE', 4), ix = get(pr.indices, 1, 'readUInt16LE', 2), c = [];
  for (let i = 0; i < uv.length; i += 2) { const x = Math.min(tex.w - 1, Math.floor(uv[i] * tex.w)), y = Math.min(tex.h - 1, Math.floor(uv[i + 1] * tex.h)), k = (y * tex.w + x) * tex.ch; c.push(tex.out[k], tex.out[k + 1], tex.out[k + 2]); }
  out[name] = { v: p.map((q) => +(q * size).toFixed(3)), n: nr.map((q) => +q.toFixed(2)), c, i: ix };
  console.log(name, p.length / 3, 'points', ix.length / 3, 'triangles');
}
writeFileSync('godot/assets/city/kaykit.json', JSON.stringify({ credit: 'KayKit: City Builder Bits by Kay Lousberg, www.kaylousberg.com, CC0 1.0', ...out }));
