// Playing in a phone browser: tilt permission, full screen and the home screen. The Android app has its own tilt sensor and
// is always full screen, so it uses none of this.
const D = typeof document === 'undefined' ? null : document, W = typeof window === 'undefined' ? null : window;
export const inApp = () => !!W.DustlineTilt;
export const phone = () => !inApp() && matchMedia('(pointer: coarse)').matches;
// iPhones share the motion sensor only after the player agrees, and only when asked during a tap.
const APPLE = /iP(hone|ad|od)/;
export const isApple = (n = navigator) => APPLE.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1); // iPads call themselves Macs
// Chrome has the same call but shares tilt without it, so only Apple devices are asked.
const asks = () => isApple() && typeof W.DeviceMotionEvent !== 'undefined' && typeof W.DeviceMotionEvent.requestPermission === 'function';
export const tilt = { state: 'unknown' }; // unknown, granted or denied
export const mustAsk = () => phone() && asks() && tilt.state !== 'granted';
export async function allowTilt() { if (!mustAsk()) { const E = W.DeviceMotionEvent; if (E && E.requestPermission) E.requestPermission().catch(() => {}); return true; } // Chrome answers this without showing anything
  try { tilt.state = await W.DeviceMotionEvent.requestPermission(); } catch { tilt.state = 'denied'; } return tilt.state === 'granted'; }

// How far the phone is turned like a steering wheel, in degrees, right positive.
export class Motion {
  constructor(apple) { this.apple = apple; this.side = null; }
  turned() { this.side = null; }
  read(g, angle) {
    if (!g || g.x === null || g.x === undefined) return null; let { x, y, z } = g, side = angle;
    // iPhones report gravity the other way round. Which side is up is read from gravity itself, and then kept until the screen turns.
    if (this.apple) { x = -x; y = -y; z = -z; if (this.side === null && Math.abs(x) > 3) this.side = x > 0 ? 90 : 270; side = this.side ?? angle; }
    const s = side === 90 ? -y : side === 270 || side === -90 ? y : x, m = Math.hypot(x, y, z) || 9.8;
    return (Math.asin(Math.max(-1, Math.min(1, -s / m))) * 180) / Math.PI;
  }
}
export function watchTilt(report) {
  const m = new Motion(isApple()); addEventListener('orientationchange', () => m.turned());
  addEventListener('devicemotion', (e) => { const v = m.read(e.accelerationIncludingGravity, (screen.orientation && screen.orientation.angle) ?? W.orientation ?? 0); if (v !== null) report(v); });
}

export const canFill = () => !!(D.documentElement.requestFullscreen || D.documentElement.webkitRequestFullscreen);
export const filled = () => !!(D.fullscreenElement || D.webkitFullscreenElement) || navigator.standalone === true || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches;
export async function fill() {
  const e = D.documentElement, go = e.requestFullscreen || e.webkitRequestFullscreen; if (!go || filled()) return;
  try { await go.call(e, { navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch {} // not every browser can turn the screen; the game still plays
}
// Marks the page so the full-screen button shows only where it helps.
export function setup() {
  if (inApp()) return; const mark = () => D.body.classList.toggle('offer-fill', phone() && !filled()); mark(); for (const n of ['fullscreenchange', 'webkitfullscreenchange']) D.addEventListener(n, mark);
  D.body.classList.toggle('can-fill', phone() && canFill());
  if (location.protocol.startsWith('http')) { const l = D.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; D.head.append(l); }
}
