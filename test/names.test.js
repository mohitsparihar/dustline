// The menus have no driving tests, so this catches the simplest way to break them: using a name that does not exist.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
const KNOWN = new Set('if for while switch catch return typeof await function new delete void of in else do case throw super import async yield constructor get set static class const let var this true false null undefined NaN Infinity instanceof break continue default export extends finally try from as with Math JSON Object Array String Number Boolean Map Set Promise Date Error RangeError isFinite isNaN parseInt parseFloat Float32Array Float64Array Int16Array Int8Array Int32Array Uint8Array Uint16Array Uint32Array atob btoa document window navigator location localStorage screen performance innerWidth innerHeight devicePixelRatio addEventListener removeEventListener dispatchEvent requestAnimationFrame setTimeout setInterval clearTimeout clearInterval matchMedia URLSearchParams console globalThis arguments CustomEvent AbortController history indexedDB crypto TextEncoder'.split(' '));
export function unknown(src) {
  // Keep code, including what sits inside ${ }, and drop comments, strings, regular expressions and template text.
  let out = '', i = 0; const stack = []; const prev = () => out.trimEnd().at(-1) || '';
  while (i < src.length) {
    const c = src[i], n = src[i + 1], top = stack.at(-1);
    if (top === '`') { if (c === '\\') i += 2; else if (c === '`') { stack.pop(); out += ' 0 '; i++; } else if (c === '$' && n === '{') { stack.push('${'); out += ' ('; i += 2; } else i++; continue; }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i = src.indexOf('*/', i) + 2; continue; }
    if (c === "'" || c === '"') { let j = i + 1; while (src[j] !== c) j += src[j] === '\\' ? 2 : 1; out += ' 0 '; i = j + 1; continue; }
    if (c === '`') { stack.push('`'); i++; continue; }
    if (c === '/' && /[=(,:;!&|?{}\[]/.test(prev() || '(')) { let j = i + 1, set = false; while (src[j] !== '/' || set) { if (src[j] === '\\') j++; else if (src[j] === '[') set = true; else if (src[j] === ']') set = false; j++; } i = j + 1; while (/[a-z]/.test(src[i])) i++; out += ' 0 '; continue; }
    if (c === '{') stack.push('{'); if (c === '}') { if (stack.pop() === '${') { out += ') '; i++; continue; } }
    out += c; i++;
  }
  // Anything that appears in a binding position anywhere in the file counts as declared.
  const names = new Set(KNOWN), add = (t) => { for (const m of t.matchAll(/[A-Za-z_$][\w$]*/g)) names.add(m[0]); };
  for (const m of out.matchAll(/\bimport\s+([^;]*?)\s+from\b/g)) add(m[1]);
  for (const m of out.matchAll(/\b(?:function|class)\s*\*?\s*([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of out.matchAll(/\b(?:const|let|var)\s+([\[{][^=;]*?[\]}])\s*(?:=|of\b|in\b)/g)) add(m[1]);
  for (const m of out.matchAll(/([A-Za-z_$][\w$]*)\s*=(?![=>])/g)) names.add(m[1]);
  for (const m of out.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of out.matchAll(/([A-Za-z_$][\w$]*)\s*=>/g)) names.add(m[1]);
  for (const m of out.matchAll(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*(?:=>|\{)/g)) add(m[1]);
  for (const m of out.matchAll(/,\s*([\[{][^=;]*?[\]}])\s*=(?![=>])/g)) add(m[1]); // second and later parts of one declaration
  // Methods in classes and object literals: name(...) {
  for (const m of out.matchAll(/([A-Za-z_$][\w$]*)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*\{/g)) names.add(m[1]);
  const bad = new Set(); for (const m of out.matchAll(/(^|[^\w$.])([A-Za-z_$][\w$]*)\s*[([.]/g)) if (!names.has(m[2])) bad.add(m[2]); return [...bad];
}
test('the check itself finds a made-up name, also inside template text', () => { assert.deepEqual(unknown('const a = [1]; const f = (x) => `${a.map((q) => q + x)} ${OOPS[x].map((n) => n)}`;'), ['OOPS']); assert.deepEqual(unknown("const a = 'Nope(1)'; // Nope(2)\na.at(0);"), []); });
for (const f of readdirSync(new URL('../src/', import.meta.url)).filter((n) => n.endsWith('.js'))) test(`${f} only uses names that exist`, () => assert.deepEqual(unknown(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')), []));
