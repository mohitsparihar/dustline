// Playing in a phone browser: tilt from the motion sensor, and what an iPhone needs before it shares it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { statSync, readdirSync, readFileSync } from 'node:fs';
import { Motion, isApple } from '../src/web.js';
const G = 9.8, rad = Math.PI / 180;
// A phone held in landscape, leaning back a little, turned like a wheel by `deg` (right is positive). top: which side the phone's top is on.
const android = (deg, top) => { const back = 30 * rad, up = G * Math.cos(back), r = -Math.sin(deg * rad) * up, u = Math.cos(deg * rad) * up, z = G * Math.sin(back); return top === 'left' ? { x: u, y: -r, z } : { x: -u, y: r, z }; };
const iphone = (g) => ({ x: -g.x, y: -g.y, z: -g.z });
test('Android browser and iPhone read the same tilt, whichever way round the phone is', () => { for (const [top, side] of [['left', 90], ['right', 270]]) for (const deg of [-35, -10, 0, 10, 35]) { const a = new Motion(false).read(android(deg, top), side), b = new Motion(true).read(iphone(android(deg, top)), 0); assert.ok(Math.abs(a - b) < 1e-9, `${top} ${deg}: ${a} ${b}`); if (deg) assert.equal(Math.sign(a), Math.sign(deg), `${top} ${deg} gives ${a}`); } });
test('iPhone keeps its direction while tilting far, and works it out again after turning round', () => { const m = new Motion(true); m.read(iphone(android(0, 'left')), 0); const right = m.read(iphone(android(80, 'left')), 0); assert.ok(right > 40, `${right}`); m.turned(); assert.ok(m.read(iphone(android(20, 'right')), 0) > 5); });
test('only real iPhones and iPads count as Apple: Chrome has the same permission call but reports gravity the usual way', () => {
  assert.ok(isApple({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.2 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5 }));
  assert.ok(isApple({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.2 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 })); // iPad
  assert.ok(!isApple({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81', maxTouchPoints: 5 }));
  assert.ok(!isApple({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', platform: 'MacIntel', maxTouchPoints: 0 }));
});
test('missing sensor values are ignored', () => { const m = new Motion(true); assert.equal(m.read(null, 0), null); assert.equal(m.read({ x: null, y: null, z: null }, 0), null); });
test('the recordings stay small enough for mobile data', () => { const d = new URL('../src/sounds/', import.meta.url), total = readdirSync(d).reduce((a, f) => a + statSync(new URL(f, d)).size, 0); assert.ok(total < 1.4e6, `${total} bytes`); });
test('everything the home-screen page points to exists', () => { const d = new URL('../src/web/', import.meta.url), m = JSON.parse(readFileSync(new URL('manifest.webmanifest', d), 'utf8')); for (const i of m.icons) assert.ok(statSync(new URL(i.src, d)).size > 500, i.src); assert.ok(statSync(new URL('icon-180.png', d)).size > 500); assert.equal(m.orientation, 'landscape'); });
