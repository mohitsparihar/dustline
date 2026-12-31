import * as THREE from 'three';
import { CARS } from './physics.js';
import { PRESETS, MAIN, preset, goalsFor, wonOf } from './handling.js';
import * as web from './web.js';
import { shadowsWork } from './shadowcheck.js';
import { upgrade, book, newcomer } from './saves.js';
import { snapshot, blend, fineness, Beat } from './smooth.js';
import { Chase } from './camera.js';
import * as tele from './telemetry.js';
import { COURSES, LAB_SURFACES, labStage } from './playground.js';
import { Track, autopilot, DS } from './track.js';
import { Run } from './run.js';
import { Friends, esc } from './friends.js';
import { Content, roadFrom, carFrom, isRoad, drafts } from './content.js';
import { STAGES, LEVELS } from './stages.js';
import { World } from './world.js';
import { GARAGE, buildCar, poseCar } from './cars.js';
import { inkMat, ink, Geo } from './ink.js';
import { Fx } from './fx.js';
import { FxRich } from './fx_rich.js';
import { look as style, fx as shared } from './rich.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Haptics } from './haptics.js';
import { DRIFT_NAMES } from './score.js';
import { WAYS, wayOf } from './easy.js';
import * as career from './career.js';
import { City } from './city.js';
import { CityWorld, drawCity } from './cityworld.js';
import { Play, JOBS, CARDS, CAMS, PER_STAR, MOST, blank, cityStars } from './cityplay.js';
import { drawMap, mapWidth, pages, pageOf, rowsFor, paperOf, HOME_PAGE } from './map.js';
import { passing } from './landmarks.js';
import { Account } from './account.js';
import { lean, tooFast, wayBack, paceCar, stampNews } from './pace.js';

const $ = (s) => document.querySelector(s), B = document.body, Q = new URLSearchParams(location.search);
const KEY = 'dustline.v2', FIRST = (() => { try { return localStorage.getItem(KEY) === null; } catch { return true; } })();
const save = Object.assign({ car: 0, paint: [0, 0, 0, 0, 0], setup: [0, 0, 0, 0, 0], assist: 5, tilt: true, tiltSens: 5, tiltDead: 2, tiltSmooth: 4, tiltCentre: 0, wheelSens: 5, steerHelp: 6, autoGas: false, pedal: 7, analog: true, view: 0, buzz: true, buzzAmt: 6, sound: true, music: true, ghost: true, chase: 'best', keyHelp: true, fill: true, quality: 1, style: 'rich', best: {}, points: true, drift: {}, dev: false, tele: false, labSurface: 'tarmac' }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
// Move untouched old steering defaults to the calmer ones; keep anything the player changed.
if (save.tune !== 2) { if (save.tiltSens === 6) save.tiltSens = 5; if (save.tiltSmooth === 3) save.tiltSmooth = 4; save.tune = 2; }
// These roads were reshaped, so runs recorded on the old shape no longer fit.
if (save.roads !== 3) { delete save.best.munnar; delete save.best.zuluk; delete save.best.khardung; save.roads = 3; }
let race = null, trip = null, roam = null, city = null; // trip: the career event being driven, which decides the car and the handling
upgrade(save);
const mode = () => (trip ? career.MODE : preset(save.handling));
// Records of the handling in use: the current race's, or the one chosen in settings.
// Cars from the database go by name instead of number. Their paint and tuning are kept apart, because the old lists only take numbers.
const added = []; save.more ||= {};
const OLD = PRESETS.legacy.physics.CARS.length, carNow = () => trip ? trip.car : (CARS[save.car] && (save.car < OLD || preset(save.handling) !== 'legacy') ? save.car : 0); // the 3.3 handling only knows its own cars
const look = (k, what) => (typeof k === 'number' ? save[what][k] : (save.more[k] && save.more[k][what])) || 0;
const setLook = (k, what, v) => { if (typeof k === 'number') save[what][k] = v; else (save.more[k] ||= {})[what] = v; };
const records = () => book(save, race ? race.preset : mode());
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const touched = () => { save.touched = Date.now(); store(); account.sync.run(); }; // the garage or handling was changed by hand
const LAPTOP = matchMedia('(hover: hover) and (pointer: fine)').matches && !web.inApp(); if (LAPTOP) B.classList.add('keys', 'laptop');
if (FIRST) newcomer(save, !LAPTOP);
// Stamp times in seconds: finish, quick, flying.
const STAMPS = { munnar: [165, 132, 112], khardung: [195, 158, 138], noida: [200, 160, 137], zuluk: [188, 154, 136], sam: [115, 95, 80], gata: [145, 115, 99], zojila: [182, 145, 123], sela: [155, 123, 105], sohra: [160, 127, 109], amboli: [161, 128, 110], ecr: [92, 79, 68] }, SNAME = ['Home', 'Quick', 'Flying'];
// Home is for getting there. Easier roads leave more room for a first try; the harder two stamps are the same for everyone.
const HOME = [1, 1.25, 1.12, 1.05, 1];
const num = (n) => Math.round(n).toLocaleString('en-IN');
const fmt = (t, d = 1) => { const u = 10 ** d, n = Math.round(t * u), m = Math.floor(n / (60 * u)); return `${m}:${((n - m * 60 * u) / u).toFixed(d).padStart(d ? 3 + d : 2, '0')}`; };

const gl = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true });
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
if (!shadowsWork(gl)) gl.shadowMap.type = THREE.BasicShadowMap;
const cam = new THREE.PerspectiveCamera(46, 1, 0.4, 6500);
// Drops render resolution when the phone cannot hold the frame rate (not on Sharp).
let scale = 1, ema = 16, held = 0;
function adapt(raw) {
  if (save.quality === 2 || raw > 250) return;
  ema += (raw - ema) * 0.05; held += raw;
  if (held > 1200 && ema > 20 && scale > 0.5) { scale = Math.max(0.5, scale * 0.84); held = 0; ema = 16; resize(); }
}
// Shows the steering and pedals that belong to the chosen way of driving.
function controls() { save.steerBy = wayOf(save); for (const w of WAYS) B.classList.toggle(`way-${w}`, save.steerBy === w); B.classList.toggle('autogas', !!save.autoGas); if (input) input.release(); }
function resize() {
  const pr = fineness(save.quality, innerWidth, innerHeight, devicePixelRatio || 1) * scale; gl.setPixelRatio(pr); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  ink.uDot.value = Math.max(2.5, 3.1 * pr); shared.uRes.value.set(gl.domElement.width, gl.domElement.height); if (race) race.fx.mat.uniforms.h.value = (innerHeight * pr) / (2 * Math.tan((cam.fov * Math.PI) / 360)); if (screen === 'map') paint();
}
const audio = new Audio(save), haptics = new Haptics(save), input = new Input(save), tracks = STAGES.map((s) => new Track(s)); controls();
// Puts a road or car from the database into the game. A road with a known name takes that road's place.
function addPiece(kind, id, rev, data, draft = false) {
  if (kind === 'car') { const c = carFrom(id, data); if (![c.look.name, c.look.short, c.look.line].every((q) => typeof q === 'string') || !c.look.paints.length) throw new Error('unfinished'); CARS[id] = c.spec; GARAGE[id] = c.look; if (!added.includes(id)) added.push(id); if (screen === 'garage' && show) card(); return; }
  const s = roadFrom(id, rev, data), T = new Track(s), at = STAGES.findIndex((q) => isRoad(q, id)); if (!LEVELS[s.level] || !World.prototype.has(s.scenery)) throw new Error('needs a newer game'); if (draft) s.draft = true;
  if (race && race.stage === STAGES[at]) return; if (at < 0) { STAGES.push(s); tracks.push(T); } else { STAGES[at] = s; tracks[at] = T; } if (screen === 'map') paint();
}
let screen = 'map', sel = -1, show = null, sheet = null, resume = null;
addEventListener('pointerdown', (e) => { audio.unlock(); if (e.pointerType !== 'mouse') B.classList.remove('keys'); }, true); for (const n of ['pointerup', 'touchend', 'click']) addEventListener(n, () => audio.unlock(), true); // iPhones allow sound only when a finger lifts
 addEventListener('keydown', (e) => { audio.unlock(); if (screen === 'race' && /Arrow|Key[WASD]|Space/.test(e.code)) { e.preventDefault(); B.classList.add('keys'); } if (e.code === 'Escape') back(); if (e.code === 'KeyR' && race && !sheet) restart(); if (e.code === 'KeyT' && !sheet) recover(); });
document.addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest('#pedals')) audio.click(); });

function go(s) { screen = B.dataset.screen = s; audio.wantMusic = s !== 'race'; if (s !== 'race') audio.drive(null); }
function openSheet(kind, html) { haptics.stop(); sheet = kind; $('#card').innerHTML = html; $('#card').scrollTop = 0; B.classList.add('sheet'); input.release(); }
function closeSheet() { sheet = null; B.classList.remove('sheet'); }

// Each handling preset has its own pace, so its time stamps are scaled to match.
const nowPreset = () => (race ? race.preset : mode()), stampTimes = (id) => (STAMPS[id] || STAGES.find((s) => s.id === id).times).map((t, i) => Math.round(t * PRESETS[nowPreset()].pace * (i ? 1 : HOME[STAGES.find((s) => s.id === id).level])));
// ---- Map
const stampsHTML = (id, t) => `<div class="stamps">${stampTimes(id).map((s, i) => `<div class="stamp ${t && t <= s ? 'got' : ''}">${SNAME[i]}<br>${fmt(s, 0)}</div>`).join('')}</div>`;
let spots = [];
const driftHTML = (id, p) => save.points ? `<div class="stamps tickets">${goalsFor(id, nowPreset()).map((n, i) => `<div class="stamp ${p >= n ? 'got' : ''}">${DRIFT_NAMES[i]}<br>${num(n)}</div>`).join('')}</div>` : '';
const newHere = () => ![save, ...Object.values(save.books)].some((b) => Object.keys(b.best).length), START = 'mumbai';
const levelHTML = (s) => `<em class="lv" data-l="${s.level}">${LEVELS[s.level]}</em>`;
function paint() {
  const seen = STAGES.filter(onMap), all = pages(seen), free = STAGES.filter((s) => doorState(s.id) === 'open').length; if (sel >= 0 && STAGES[sel]) save.page = pageOf(STAGES[sel]);
  const page = all.find((p) => p.id === save.page) || HOME_PAGE, here = STAGES.map((s, i) => i).filter((i) => onMap(STAGES[i]) && pageOf(STAGES[i]) === page.id), sw = $('#pages');
  sw.hidden = all.length < 2; $('#legend').classList.toggle('paged', all.length > 1); sw.innerHTML = all.length < 2 ? '' : all.map((p) => `<button data-page="${esc(p.id)}" aria-pressed="${p === page}">${esc(p.label)}</button>`).join('');
  $('#legend p').textContent = free < STAGES.length ? `${free} of ${STAGES.length} roads open. Finish the yellow career events to open more.` : page.about || ''; $('#map').style.setProperty('--paper', paperOf(page)[0]);
  $('#wide').style.width = `max(100vw,${mapWidth(here.length, page === HOME_PAGE ? 3 : rowsFor(here.length))}px)`;
  const pts = drawMap($('#paper'), here.map((i) => tracks[i]), here.indexOf(sel), page); spots = []; here.forEach((i, k) => (spots[i] = pts[k]));
  $('#pins').innerHTML = pts.map((p, k) => { const i = here[k]; const next = doorState(STAGES[i].id) === 'event'; return `<button class="pin${STAGES[i].id === START && newHere() ? ' first' : ''}${next ? ' event-pin' : ''}" data-stage="${i}" aria-pressed="${sel === i}" data-side="${p.side}" style="left:${p.x}px;top:${p.y}px">${STAGES[i].name}<small>${levelHTML(STAGES[i])}${next ? 'Career event' : records().best[STAGES[i].id] ? 'Best ' + fmt(records().best[STAGES[i].id].t) : STAGES[i].surfaceName}</small></button>`; }).join('');
}
// Roads still shut are not on the map. Opened ones and the career events that can be driven now are.
const onMap = (s) => s.draft || doorState(s.id) !== 'shut';
function pick(i) {
  if (i >= 0 && !(STAGES[i] && onMap(STAGES[i]))) i = -1; sel = i; paint(); B.classList.toggle('flapped', i >= 0); if (i < 0) return;
  const box = $('#scroll'); box.scrollTo({ left: spots[i].cx - box.clientWidth / 2, behavior: 'smooth' });
  const s = STAGES[i], b = records().best[s.id];
  $('#flap').innerHTML = `<h2>${s.name}</h2><p>${levelHTML(s)}${s.road}, ${s.region}. ${newHere() && s.level > 2 ? 'A tough place to begin: try an Easy road first.' : s.place}</p>${s.draft ? '<p class="draft">Preview only. Not published yet, so times stay on this device.</p>' : ''}<dl><dt>${s.surfaceName}</dt><dd>${((tracks[i].finish - tracks[i].start) / 1000).toFixed(1)} km</dd><dt>Best time</dt><dd>${b ? fmt(b.t, 2) : 'Not driven yet'}</dd><dt>Best drift</dt><dd>${records().drift[s.id] ? num(records().drift[s.id]) : 'No points yet'}</dd></dl>${stampsHTML(s.id, b && b.t)}${driftHTML(s.id, records().drift[s.id] || 0)}<div class="two"><button class="go" data-act="garage">Choose a car</button>${s.draft ? '' : '<button class="plain" data-act="board">Friends</button>'}</div>`;
}
$('#map').addEventListener('click', (e) => { const p = e.target.closest('[data-stage]'), pg = e.target.closest('[data-page]'); if (pg) { if (pg.getAttribute('aria-pressed') !== 'true') { save.page = pg.dataset.page; store(); pick(-1); $('#scroll').scrollLeft = 0; } } else if (p && doorState(STAGES[+p.dataset.stage].id) === 'event' && !STAGES[+p.dataset.stage].draft) { pick(-1); eventCard(STAGES[+p.dataset.stage].id); } else if (p) pick(sel === +p.dataset.stage ? -1 : +p.dataset.stage); else if (e.target.closest('[data-act=garage]')) garage(); else if (e.target.closest('[data-act=board]')) friends.board(STAGES[sel].id); else if (e.target.closest('#friends-open')) friends.home(); else if (e.target.closest('#account-open')) account.home(); else if (e.target.closest('#settings-open')) settings(); else if (e.target.closest('#career-open')) careerHome(); else if (e.target.closest('#city-open')) toCity(); else if (e.target.closest('#fill')) bigger(); else if (e.target.id === 'paper' || e.target.id === 'pins' || e.target.id === 'wide') pick(-1); });

// ---- Garage
function garage() {
  go('garage'); dropRace();
  if (!show) {
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x3a9aa0);
    const L = new THREE.DirectionalLight(0xffffff, Math.PI); L.position.set(5, 9, 6); L.castShadow = true; L.shadow.mapSize.set(1024, 1024); Object.assign(L.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 25 }); L.shadow.bias = -0.002; sc.add(L);
    const g = new Geo().add(new THREE.CylinderGeometry(3.1, 3.1, 0.16, 48), 0xffc52e, new THREE.Matrix4().makeTranslation(0, -0.08, 0)).add(new THREE.CylinderGeometry(60, 60, 0.1, 48), 0x3a9aa0, new THREE.Matrix4().makeTranslation(0, -0.2, 0));
    const f = new THREE.Mesh(g.build(), inkMat()); f.receiveShadow = true; sc.add(f); show = { sc, spin: 0.6, drag: null };
  }
  card();
}
function card() {
  const i = carNow(), c = GARAGE[i], bar = (n, v) => `<div class="bar"><span>${n}</span><i style="--v:${v}"></i></div>`;
  $('#carcard').innerHTML = `<h2>${c.name}</h2>${friends.rivalHTML() || `<p>${c.line}</p>`}<p class="spec">${CARS[i].bhp[look(i, 'setup')]} bhp, ${CARS[i].mass} kg, ${CARS[i].drive[0] && CARS[i].drive[1] ? 'four' : CARS[i].drive[0] ? 'front' : 'rear'}-wheel drive</p>${bar('Grip', c.stats[0])}${bar('Stability', c.stats[1])}${bar('Rough roads', c.stats[2])}<div class="seg tune">${['Stock', 'Tuned', 'Rally'].map((n, k) => `<button data-tune="${k}" aria-pressed="${look(i, 'setup') === k}">${n}</button>`).join('')}</div><button class="go" data-act="drive" style="--n:${STAGES[Math.max(0, sel)].name.length + 6}">Drive ${STAGES[Math.max(0, sel)].name}</button>`;
  $('#carnav').innerHTML = `<div class="paints">${c.paints.map((p, k) => `<button data-paint="${k}" aria-label="Paint ${k + 1}" aria-pressed="${look(i, 'paint') === k}" style="background:linear-gradient(135deg,#${p[0].toString(16).padStart(6, '0')} 58%,#${p[1].toString(16).padStart(6, '0')} 0)"></button>`).join('')}</div>` + (preset(save.handling) === 'legacy' ? [...GARAGE.keys()].slice(0, OLD) : [...GARAGE.keys(), ...added]).map((k) => `<button class="plain" data-car="${k}" aria-pressed="${k === i}">${GARAGE[k].short}</button>`).join('');
  if (show.car) { show.sc.remove(show.car.root); free(show.car.root); }
  show.car = buildCar(i, look(i, 'paint')); show.sc.add(show.car.root);
}
const free = (r) => r.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
$('#garage').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.car) { save.car = added.includes(t.dataset.car) ? t.dataset.car : +t.dataset.car; touched(); card(); } else if (t.dataset.paint) { setLook(carNow(), 'paint', +t.dataset.paint); touched(); card(); } else if (t.dataset.tune) { setLook(carNow(), 'setup', +t.dataset.tune); touched(); card(); } else if ('back' in t.dataset) back(); else if (t.dataset.act === 'drive') leave();
});
function leave() { if (web.phone() && save.fill !== false) web.fill(); if (save.tilt && web.mustAsk() && web.tilt.state === 'unknown') web.allowTilt().then(load); else { if (save.tilt && web.phone()) web.allowTilt(); load(); } }
$('#garage').addEventListener('pointerdown', (e) => { if (e.target.id === 'garage') show.drag = e.clientX; });
addEventListener('pointermove', (e) => { if (show && show.drag !== null) { show.spin += (e.clientX - show.drag) * 0.01; show.drag = e.clientX; } });
addEventListener('pointerup', () => { if (show) show.drag = null; });

// ---- Settings, pause, result
const seg = (k, label, opts) => `<div class="set"><span>${label}</span><div class="seg">${opts.map(([v, n]) => `<button data-set="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${save[k] === v}">${n}</button>`).join('')}</div></div>`;
const slide = (k, label, lo, hi, min = 1, max = 10) => `<label class="set"><span>${label}</span><span class="slide"><small>${lo}</small><input type="range" data-range="${k}" min="${min}" max="${max}" step="1" value="${save[k]}"><small>${hi}</small></span></label>`;
let tab = 'steer';
function settings() {
  const y = $('#card').scrollTop, on = [[false, 'Off'], [true, 'On']], from = sheet === 'settings' ? resume : sheet; resume = from; const has = input.hasTilt;
  const body = tab === 'steer'
    ? `<div class="meter"><i id="meter"></i></div>${LAPTOP ? '' : seg('steerBy', 'Steer with', [['thumb', 'Thumb'], ['arrows', 'Buttons'], ['tilt', 'Tilt'], ['wheel', 'Wheel']])}${input.simple && !LAPTOP ? `<p class="hint">${save.steerBy === 'thumb' ? 'Slide your left thumb sideways, anywhere on the left.' : 'Hold left or right.'}</p>${seg('autoGas', 'Gas', [[false, 'I press it'], [true, 'Automatic']])}<p class="hint">${save.autoGas ? 'Easiest: the car speeds up and slows for bends by itself.' : 'More fun: you choose when to press the gas and when to brake for a bend.'}</p>${slide('steerHelp', 'Steering help', 'Light', 'Strong', 0, 10)}` : save.tilt ? (web.mustAsk() ? `<div class="set"><span>${web.tilt.state === 'denied' ? 'Tilt was not allowed. Close this tab, open it again and choose Allow.' : 'This phone asks before it shares tilt'}</span><button class="plain" data-act="tilt">Allow tilt</button></div>` : has ? `<div class="set"><span>Hold the phone how you like to play</span><button class="plain" data-act="centre">Set as straight</button></div>` : '<p class="hint">No motion sensor found here, so the wheel does the steering.</p>') + slide('tiltSens', 'Tilt sensitivity', 'Calm', 'Quick') + slide('tiltDead', 'Dead zone in the middle', 'None', 'Wide', 0, 8) + slide('tiltSmooth', 'Steadiness', 'Raw', 'Smooth', 0, 10) : ''}${input.simple && !LAPTOP ? '' : slide('wheelSens', 'Wheel sensitivity', 'Calm', 'Quick')}${LAPTOP ? seg('keyHelp', 'Steadier steering with keys', on) + '<p class="hint">Arrows or WASD to drive, Space for the handbrake, T to get back on the road, R to restart, Esc to pause.</p>' : ''}`
    : tab === 'drive' ? `${seg('handling', 'Driving', MAIN.map((k) => [k, PRESETS[k].name]))}<p class="hint">${PRESETS[preset(save.handling)].about}${race && race.preset !== preset(save.handling) ? ' Starts with your next run.' : ' Each has its own records.'}</p>${seg('handling', 'Earlier styles', Object.entries(PRESETS).filter(([k]) => !MAIN.includes(k)).map(([k, v]) => [k, v.name]))}${slide('assist', 'Driving help', 'None', 'Strong', 0, 10)}${seg('analog', 'Gas and brake', [[true, 'Slide to press'], [false, 'On or off']])}${slide('pedal', 'Pedal response', 'Gentle', 'Instant')}${seg('view', 'Camera', [[0, 'Chase'], [1, 'High']])}${seg('points', 'Drift points', on)}${seg('ghost', 'Car to chase', on)}${save.ghost ? seg('chase', 'Which one', [['best', 'My best run'], ['pace', 'Next stamp']]) : ''}${seg('buzz', 'Vibration', on)}${save.buzz ? slide('buzzAmt', 'Vibration strength', 'Light', 'Strong') + '<div class="set"><span>Feel it now</span><button class="plain" data-act="buzztest">Test vibration</button></div>' : ''}`
    : tab === 'dev' ? `${seg('tele', 'Live telemetry while driving', on)}${seg('labSurface', 'Course surface', LAB_SURFACES.map((n) => [n, n[0].toUpperCase() + n.slice(1)]))}<div class="courses">${COURSES.map((c) => `<button class="plain" data-lab="${c.id}">${c.name}<small>${c.about}</small></button>`).join('')}</div>`
    : `${seg('style', 'Look', [['rich', 'Rich'], ['classic', 'Classic']])}<p class="hint">${save.style === 'classic' ? 'The simpler printed look.' : 'Fuller trees, grass, clouds, smoke and softer light.'}${race && (save.style !== 'classic') !== race.world.rich && !race.lab ? ' Starts the next time you open a road.' : ''}</p>${seg('quality', 'Picture', [[0, 'Fast'], [1, 'Balanced'], [2, 'Sharp']])}<p class="hint">Fast keeps the device coolest. Sharp draws the finest, smoothest picture and warms it most.</p>${web.phone() && web.canFill() ? seg('fill', 'Full screen when driving', on) : ''}${seg('sound', 'Engine and tyres', on)}${seg('music', 'Menu music', on)}${seg('dev', 'Developer tools', on)}<p class="hint">Road lines © OpenStreetMap contributors, under the Open Database Licence. Heights from open Terrain Tiles (SRTM and others). Zuluk, Gata, Kolli Hills, Valparai, Kibber, Kolkata, Nandi and some roads added later are enlarged up to 1.6 times, and the tightest mountain bends are opened up, so they flow at speed. Engine, tyre and gravel recordings are public domain, from lovretta, jackthemurray, Alex_hears_things, Walter_Odington, ulose2piranha, audible-edge and kyles on freesound.org.</p>`;
  openSheet('settings', `<div class="tabs">${[['steer', 'Steering'], ['drive', 'Driving'], ['more', 'Picture and sound'], ...(save.dev ? [['dev', 'Developer']] : [])].map(([k, n]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${n}</button>`).join('')}<button class="go" data-act="close">Done</button></div>${body}`);
  $('#card').scrollTop = y;
}
$('#card').addEventListener('input', (e) => { const k = e.target.dataset.range; if (!k) return; save[k] = +e.target.value; store(); if (race) race.help(save.assist / 10); });
function pause() { if (!race || sheet || race.state === 'done') return; audio.drive(null); if (race.track.city) return cityPause(); openSheet('pause', `<h2>Paused</h2><p>${race.stage.name}, ${fmt(race.t)}</p><div class="row"><button class="go" data-act="close">Keep driving</button><button class="plain" data-act="restart">Restart stage</button><button class="plain" data-act="settings">Settings</button><button class="plain" data-act="quit">Leave stage</button></div>`); }
$('#pause').addEventListener('click', pause);
$('#card').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return; const a = t.dataset.act;
  if (t.dataset.fr) return friends.press(t); if (t.dataset.ac) return account.press(t);
  if (t.dataset.tab) { tab = t.dataset.tab; $('#card').scrollTop = 0; return settings(); } if (t.dataset.lab) return loadLab(t.dataset.lab); if (a === 'buzztest') { t.textContent = haptics.test() ? 'Buzzing' : 'Not available'; setTimeout(() => (t.textContent = 'Test vibration'), 1200); return; } if (a === 'tilt') { web.allowTilt().then(() => setTimeout(settings, 250)); return; } if (a === 'centre') { input.centre(); store(); t.textContent = 'Set'; return; }
  if (t.dataset.set) { save[t.dataset.set] = JSON.parse(t.dataset.v); if (t.dataset.set === 'steerBy') { save.tilt = save.steerBy === 'tilt'; if (!input.simple) save.autoGas = false; controls(); } if (t.dataset.set === 'autoGas') controls(); if (t.dataset.set === 'handling') touched(); else store(); scale = 1; audio.levels(); if (race) { race.help(save.assist / 10); if (race.ghost) race.ghost.root.visible = race.friend ? true : save.ghost; } resize(); settings(); }
  else if (a === 'close') { const k = sheet; shut(); if (k === 'welcome') banner(roam.aim ? `Follow the arrow to ${roam.aim.name}` : 'Go where you like'); } else if (a === 'restart') { closeSheet(); restart(); } else if (a === 'settings') settings(); else if (a === 'quit') { closeSheet(); toMap(); } else if (a === 'car') { closeSheet(); garage(); } else if (a === 'job') { closeSheet(); startJob(t.dataset.job); } else if (a === 'todo') cityHome(); else if (a === 'stopjob') { closeSheet(); endJob(); } else if (a === 'aim') { closeSheet(); roam.aim = JSON.parse(t.dataset.to); banner(`Follow the arrow to ${roam.aim.name}`); } else if (a === 'career') { closeSheet(); if (screen === 'map' || (race && race.track.city)) careerHome(); else toMap(); } else if (a === 'through') { closeSheet(); sel = STAGES.findIndex((s) => s.id === t.dataset.road); leave(); } else if (a === 'event') eventCard(t.dataset.road); else if (a === 'go') { const e = career.eventFor(t.dataset.road); closeSheet(); trip = e; sel = STAGES.findIndex((s) => s.id === e.road); leave(); }
});
// Full screen. iPhone Safari cannot do it from a page, but a game opened from the home screen has no address bar.
function bigger() { if (web.canFill()) web.fill(); else openSheet('fill', `<h2>Play without the address bar</h2><p>In Safari, tap Share, then Add to Home Screen. Open Dustline from its new icon. Your times in this tab stay here, so do this before you set records.</p><div class="row"><button class="go" data-act="close">Got it</button></div>`); }
document.addEventListener('click', () => { if (web.phone() && web.canFill() && innerHeight > innerWidth) web.fill(); }); // held upright: a tap turns the game sideways
web.setup();
function shut() { if (sheet === 'career' && race && race.track.city) return closeSheet(); if (sheet === 'settings' && resume === 'pause') { closeSheet(); resume = null; pause(); } else if ((sheet === 'friends' || sheet === 'career') && race && race.state === 'done') { closeSheet(); toMap(); } else closeSheet(); }
// ---- The city. gate: the road just driven, to come back out of its gate.
const cityKept = () => (save.city ||= blank()), doorState = (id) => career.gate(save, id, cityStars(cityKept())), nameOf = (id) => STAGES.find((s) => s.id === id)?.name || id, plenty = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function toCity(gate) {
  sel = -1; trip = null; if (web.phone() && save.fill !== false) web.fill(); if (!city || city.gates.length !== STAGES.length) city = new City(STAGES); city.state = doorState; city.play = new Play(city, cityKept(), ONCITY); city.begin(gate);
  roam = { by: gate || null, ver: 0, open: roam && roam.open, aim: null }; const now = city.gates.filter((g) => doorState(g.id) === 'open').map((g) => g.id), news = roam.open ? now.filter((id) => !roam.open.includes(id)) : []; roam.open = now; const next = career.suggest(save, (id) => STAGES.some((s) => s.id === id)); if (next) roam.aim = spot(next.road);
  closeSheet(); B.classList.add('wait'); audio.wantMusic = false; setTimeout(() => { start(-1, city); $('#job').hidden = true; B.classList.remove('wait'); if (!save.cityHello) setTimeout(() => { if (!race || !race.track.city || sheet) return; save.cityHello = true; store(); welcome(); }, 900); else if (news.length) { audio.score(6); banner(`Gate open: ${news.map(nameOf).join(', ')}`, 5); } else if (roam.aim) banner(`Next: ${roam.aim.name}. Follow the arrow`, 5); }, 80);
}
const spot = (id) => { const g = city.gates.find((q) => q.id === id); return g ? { x: g.x, z: g.z, name: g.stage.name } : null; };
function banner(text, sec = 4) { if (roam) roam.banner = { text, until: performance.now() + sec * 1000 }; }
function welcome() { const l = city.gates.filter((g) => doorState(g.id) === 'open').length; openSheet('welcome', `<h2>Welcome to Dustline City</h2><ul class="goals"><li><b style="color:#d79a00">&#9679;</b>Yellow gates are career events. Finish one and its gate stays open for you.</li><li><b style="color:#2f86d6">&#9632;</b>Blue rings are challenges. Stop in one to begin.</li><li><b style="color:#e2452b">&#10022;</b>${CARDS.length} postcards are hidden around town, and ${CAMS.length} speed cameras want to see you fly.</li></ul><p class="hint">${l ? `${plenty(l, 'gate')} of ${city.gates.length} already open.` : 'Every gate starts closed.'} The map outside shows the roads you have opened.</p><div class="row"><button class="go" data-act="close">Drive</button><button class="plain" data-act="todo">Things to do</button></div>`); }
function gateCard(g) {
  const s = g.stage, st = doorState(s.id), e = career.eventFor(s.id), m = e && career.mine(save, s.id), b = records().best[s.id], stay = '<button class="plain" data-act="close">Stay in the city</button>', head = `<h2>${s.name}</h2><p>${levelHTML(s)}${s.surfaceName}. ${s.place}</p>`;
  if (st === 'event') return eventCard(s.id, true);
  if (st === 'shut') { let why; if (!e) { const n = career.EXTRAS[s.id], have = cityStars(cityKept()); why = `This gate opens with <strong>${n} city stars</strong>. You have ${have}. Win them in the city's challenges.`; } else { const k = e.chapter, first = career.CHAPTERS.findIndex((_, i) => !career.isOpen(save, i)), before = career.CHAPTERS[first - 1]; why = `This gate belongs to career chapter ${k + 1}, <strong>${career.CHAPTERS[k].name}</strong>. ${k === first ? `Win ${plenty(career.needed(k) - career.starsIn(save, k - 1), 'more star')} in ${before.name} to reach it.` : `First comes ${before.name}, which you are driving now.`}`; } return openSheet('gate', `${head}<p>${why}</p><div class="row">${e ? '<button class="go" data-act="career">See the career</button>' : '<button class="go" data-act="todo">See the challenges</button>'}${stay}</div>`); }
  openSheet('gate', `${head}<p>${b ? `Your best is <strong>${fmt(b.t, 2)}</strong>.` : 'You have not driven this road yet.'}${m ? ` Career: ${starRow(m.stars)}` : ''}</p><div class="row"><button class="go" data-act="through" data-road="${s.id}">Drive this road</button>${m && career.count(m.stars) < 3 ? `<button class="plain" data-act="event" data-road="${s.id}">Go for more stars</button>` : ''}${stay}</div>`);
}
const goal = (j, v) => (j.kind === 'drift' ? `${num(v)} points` : j.kind === 'chai' ? `${v}% left in the glass` : `under ${fmt(v, 0)}`), result = (j, v) => (j.kind === 'drift' ? num(v) : j.kind === 'chai' ? `${v}%` : fmt(v, 2)), cityRow = (n) => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map((k) => STAR(n >= k)).join('')}</span>`, first = (j) => (j.kind === 'drift' ? 'Score any points' : j.kind === 'chai' ? `Deliver it within ${j.sec} seconds` : j.kind === 'round' ? 'Deliver all six' : 'Reach the end');
function jobCard(j) { const had = cityKept().jobs[j.id], n = had ? had.stars : 0; openSheet('gate', `<p>City challenge</p><h2>${j.name}</h2><p>${j.about}</p><ul class="goals">${[first(j), goal(j, j.two), goal(j, j.three)].map((t, k) => `<li class="${n > k ? 'got' : ''}">${STAR(n > k)}${t[0].toUpperCase() + t.slice(1)}</li>`).join('')}</ul>${had ? `<p class="hint">Your best: ${result(j, had.best)}</p>` : ''}<div class="row"><button class="go" data-act="job" data-job="${j.id}">Start</button><button class="plain" data-act="close">Not now</button></div>`); }
function startJob(id) { const r = race; if (!r || !r.track.city) return; r.drift.bank(); city.play.start(id, r.car, r.drift.total); roam.by = id; roam.job = id; Object.assign(r, { snap: true, dir: r.car.yaw, shake: 0 }); r.chase.reset(r.car); r.fx.clear(); r.fx.last = [null, null, null, null]; input.release(); }
function endJob() { city.play.stop(); $('#count').textContent = ''; }
// What the city tells the game.
const ONCITY = (e) => {
  if (e.type === 'count') { $('#count').textContent = e.n > 0 ? e.n : 'Go'; audio.count(e.n <= 0); if (e.n <= 0) race.msgT = 0.8; return; } if (e.type === 'point') return audio.score(2); store(); roam.ver++;
  const opened = () => { const now = city.gates.filter((g) => doorState(g.id) === 'open').map((g) => g.id), l = now.filter((id) => !roam.open.includes(id)); roam.open = now; race.world.doorways(); return l; };
  if (e.type === 'card') { const l = opened(); audio.score(e.star ? 6 : 4); return banner(`Postcard ${e.n} of ${CARDS.length}: ${e.name}${l.length ? `. Gate open: ${l.map(nameOf).join(', ')}` : e.star ? '. A city star!' : ''}`); }
  if (e.type === 'cam') { const l = opened(); audio.score(e.star ? 6 : 2); return banner(`${e.v} km/h${e.star ? '. A city star!' : e.best && e.v < e.cam.kmh ? `. ${e.cam.kmh} wins a star` : ''}${l.length ? ` Gate open: ${l.map(nameOf).join(', ')}` : ''}`); }
  haptics.stop(); audio.drive(null); const j = e.job, again = `<button class="go" data-act="job" data-job="${j.id}">${e.type === 'fail' ? 'Try again' : 'Go again'}</button><button class="plain" data-act="close">Keep driving</button><button class="plain" data-act="todo">Things to do</button>`; $('#count').textContent = '';
  if (e.type === 'fail') return openSheet('job', `<p>${j.name}</p><h2>${e.why}</h2><p>${j.kind === 'chai' ? 'Brake early, turn gently, and the tea stays in the glass.' : 'Follow the arrow from one light to the next.'}</p><div class="row">${again}</div>`);
  const l = opened(), had = e.had ? e.had.stars : 0; if (e.stars > had) audio.score(3 + e.stars); openSheet('job', `<p>${j.name}</p><div class="big">${result(j, e.v)}</div>${l.length ? `<p class="opened"><strong>Gate open: ${l.map(nameOf).join(', ')}.</strong></p>` : ''}<ul class="goals">${[first(j), goal(j, j.two), goal(j, j.three)].map((t, k) => `<li class="${Math.max(had, e.stars) > k ? 'got' : ''}${e.stars > k && had <= k ? ' fresh' : ''}">${STAR(Math.max(had, e.stars) > k)}${t[0].toUpperCase() + t.slice(1)}</li>`).join('')}</ul><p>${!e.had ? 'First result here.' : e.best ? `New best. Before: ${result(j, e.had.best)}.` : `Your best is ${result(j, e.had.best)}.`}</p><div class="row">${again}</div>`);
};
function cityPause() { const j = city.play.job; openSheet('pause', `<h2>${j ? j.def.name : 'Dustline City'}</h2><p>${j ? j.def.about : `${plenty(cityStars(cityKept()), 'city star')}. ${roam.open.length} of ${city.gates.length} gates open.`}</p><div class="row"><button class="go" data-act="close">Keep driving</button>${j ? `<button class="plain" data-act="job" data-job="${j.def.id}">Start again</button><button class="plain" data-act="stopjob">Give up</button>` : '<button class="plain" data-act="todo">Things to do</button><button class="plain" data-act="restart">Back to the start</button>'}<button class="plain" data-act="settings">Settings</button><button class="plain" data-act="quit">Leave the city</button></div>`); }
function cityHome() {
  const k = cityKept(), to = (o) => `data-act="aim" data-to='${JSON.stringify(o).replace(/'/g, '&#39;')}'`, all = cityStars(k), next = Object.entries(career.EXTRAS).filter(([id, n]) => n > all && STAGES.some((s) => s.id === id)).sort((a, b) => a[1] - b[1])[0], ready = city.gates.filter((g) => doorState(g.id) === 'event'); city.play.stop();
  openSheet('todo', `<div class="tabs"><h2>Things to do</h2><button class="go" data-act="close">Drive</button></div><p>${plenty(all, 'city star')} of ${MOST}.${next ? ` ${next[1]} open the gate to ${nameOf(next[0])}.` : ''} Choose something and an arrow leads you there.</p>
<div class="chapter"><h3>Challenges</h3><div class="events">${city.play.jobs.map((j) => `<button class="plain event" ${to({ x: j.at.x, z: j.at.z, name: j.name })}><span>${j.name}</span>${cityRow(k.jobs[j.id] ? k.jobs[j.id].stars : 0)}<small>${k.jobs[j.id] ? 'Best ' + result(j, k.jobs[j.id].best) : 'Not tried yet'}</small></button>`).join('')}</div></div>
<div class="chapter"><h3>Gates to win<small>${roam.open.length} of ${city.gates.length} open</small></h3>${ready.length ? `<div class="events">${ready.map((g) => `<button class="plain event" ${to({ x: g.x, z: g.z, name: g.stage.name })}><span>${g.stage.name}</span><small>Career event</small></button>`).join('')}</div>` : '<p>Win more stars at the gates you have opened to reach the next chapter.</p>'}</div>
<div class="chapter"><h3>Speed cameras</h3><div class="events">${CAMS.map((c) => `<button class="plain event" ${to({ x: c.x, z: c.z, name: c.name })}><span>${c.name}</span><span class="stars">${STAR((k.cams[c.id] || 0) >= c.kmh)}</span><small>${k.cams[c.id] ? `Best ${k.cams[c.id]}, ` : ''}${c.kmh} km/h for a star</small></button>`).join('')}</div></div>
<div class="chapter"><h3>Postcards<small>Every ${PER_STAR} are worth a city star</small><b>${k.cards.length} / ${CARDS.length}</b></h3><p>${CARDS.map((c, i) => (k.cards.includes(i) ? `<strong class="done-note">${c.name}</strong>` : c.name)).join(', ')}.</p></div>`);
}
function toMap() { if (roam && race && !race.track.city) return toCity(race.stage.id); if (roam) endJob(); roam = null; friends.drop(); dropRace(); const was = trip; trip = null; if (was) sel = -1; go('map'); pick(sel); if (was) careerHome(); }
function back() { if (sheet === 'result') { closeSheet(); toMap(); } else if (sheet) shut(); else if (screen === 'race') pause(); else if (screen === 'garage') toMap(); else if (sel >= 0) pick(-1); else return false; return true; }
window.dustlineBack = back; window.dustlineTicket = (t) => account.back(t); window.dustlinePause = (p) => { if (p) pause(); audio.pause(p); };
document.addEventListener('visibilitychange', () => { window.dustlinePause(document.hidden); if (!document.hidden) friends.net.flush(); });
// ---- Friends: leaderboards and their ghosts
const content = new Content({ base: location.protocol.startsWith('http') ? '' : 'https://dustline-three.vercel.app', add: addPiece });
const friends = new Friends({ $, fmt, num, openSheet, closeSheet, cars: GARAGE, cardata: CARS, stages: STAGES, handling: () => preset(save.handling), presets: PRESETS, sheet: () => sheet, points: () => save.points,
  drive(id) { closeSheet(); if (screen === 'race' && race && race.stage.id === id) { haunt(); restart(); } else { sel = STAGES.findIndex((s) => s.id === id); garage(); } }, account: () => account.home(), signed: () => account.label() });
// Progress from another device has arrived, or was cleared by signing out: show it.
const account = new Account({ net: friends.net, save, store, openSheet, sheet: () => sheet, friends: () => friends.home(), changed() { if (screen === 'map') pick(sel); else if (screen === 'garage') card(); } });

// ---- Race
function dropRace() { haptics.stop(); if (race) { race.world.dispose(); race = null; } }
function load() { B.classList.add('wait'); audio.wantMusic = false; setTimeout(() => { start(Math.max(0, sel)); B.classList.remove('wait'); }, 80); }
// Developer courses run freely: no countdown, finish, records or automatic resets.
function loadLab(id) { closeSheet(); resume = null; B.classList.add('wait'); audio.wantMusic = false; setTimeout(() => { start(-1, new Track(labStage(id, save.labSurface))); B.classList.remove('wait'); }, 80); }
function start(i, lab = null) {
  dropRace(); const mine = carNow(), track = (lab || tracks[i]).prepare(), stage = track.stage, world = (style.rich = save.style !== 'classic', style.grass = [0.3, 0.5, 1][save.quality] ?? 0.5, new (track.city ? CityWorld : World)(track)), how = mode(), P = PRESETS[how].physics, car = new P.Vehicle(P === PRESETS.legacy.physics ? P.CARS[mine] : CARS[mine], (x, z) => track.ground(x, z), trip ? 0 : look(mine, 'setup'), PRESETS[how].how); car.assist = save.assist / 10;
  const model = buildCar(mine, look(mine, 'paint'), false, world.rich ? (stage.night ? 1 : stage.weather || stage.fog[1] < 1500 ? 0.5 : 0) : null); world.scene.add(model.root);
  race = Object.assign(new Run(track, car, P, (x, z) => world.near(x, z), { lab: !!lab, on: ON }), { i, mine, preset: how, stage, world, model, fx: world.rich ? new FxRich(world.scene, stage.colors.dust, stage.colors.ink, { leaves: world.dressed.leaf, much: world.dressed.leaves, wet: stage.weather === 'rain' }) : new Fx(world.scene, stage.colors.dust, stage.colors.ink), cp: new THREE.Vector3(), look: new THREE.Vector3(), auto: Q.has('auto') });
  ema = 16; held = -2500; scale = Math.min(1, scale / 0.84); // a new road gets another chance at a sharper picture, and its first seconds do not count
  haunt(); go('race'); restart(); resize(); gl.compile(world.scene, cam);
}
// The ghost on the road: the friend being raced, or your own best run.
function haunt() {
  const r = race; if (r.ghost) { r.world.scene.remove(r.ghost.root); free(r.ghost.root); r.ghost = null; }
  const f = r.lab || trip ? null : friends.rivalFor(r.stage.id, r.preset), best = r.lab ? null : trip ? null : records().best[r.stage.id], b = f || (best && best.g && save.chase !== 'pace' ? best : pacer(r, best)) || best; r.friend = f; r.chase0 = b && b.g ? b : null;
  if (r.chase0) { r.ghost = buildCar(GARAGE[b.car] ? b.car : 0, 0, true); if (b.pace) r.ghost.root.traverse((o) => o.material && o.material.color.set(0xffc52e)); r.ghost.root.visible = f ? true : save.ghost; r.world.scene.add(r.ghost.root); }
}
// A car that reaches the finish exactly on the next stamp still to be won.
function pacer(r, best) {
  if (r.lab || !save.ghost) return null; const l = trip ? [trip.time, ...(trip.fast ? [trip.fast] : [])].filter((_, k) => !(career.mine(save, trip.road).stars & (k ? 4 : 2))) : stampTimes(r.stage.id), i = l.findIndex((t) => !best || best.t > t); if (i < 0) return null; const key = [r.stage.id, r.preset, r.mine].join(); if (!r.pace0 || r.pace0.key !== key) { const P = r.P, car = new P.Vehicle(r.car.spec, (x, z) => r.track.ground(x, z), r.car.tune, r.car.how); car.assist = 0.5; const p = paceCar(r.track, car, P, r.near, 1); if (!p) return null; r.pace0 = { ...p, key }; }
  const p = r.pace0, t = l[i]; return { ...p, t, rate: p.rate / t, splits: p.splits.map((s) => s * t), car: r.mine, pace: trip ? 'star' : SNAME[i], name: trip ? 'the star' : SNAME[i] };
}
function restart() {
  const r = race; if (r.track.city) endJob(); if (r.stale) { r.stale = false; haunt(); } r.begin();
  Object.assign(r, { dir: r.car.yaw, msgT: 0, lastNote: null, shake: 0, thudT: 0, driftT: 0, shown: -1, tried: !!r.auto }); $('#drift').className = $('#points').className = ''; r.fx.clear(); r.snap = true; r.cp.set(0, -999, 0);
  haptics.stop(); r.a = r.b = r.view = null; r.chase = new Chase().reset(r.car); r.telePrev = null; pace = new tele.Pace(); // forget the loading pause
  if (r.lab) { $('#count').textContent = ''; if (save.tilt) input.centre(); }
  $('#delta').className = ''; $('#msg').textContent = ''; input.release(); if (LAPTOP) { const e = $('#keyhelp'); e.classList.add('show'); clearTimeout(helpT); helpT = setTimeout(() => e.classList.remove('show'), 9000); }
  const ch = r.friend || (save.ghost && r.chase0 && r.chase0.pace ? r.chase0 : null); if (ch) { const e = $('#delta'); e.textContent = ch.pace ? `Chase the ${ch.pace} car, ${fmt(ch.t, 0)}` : `Racing ${ch.name}, ${fmt(ch.t, 2)}`; e.style.cssText = 'background:#ffc52e;color:#23204a'; e.className = 'show'; clearTimeout(tagT); tagT = setTimeout(() => (e.className = ''), 7000); }
}
function recover() { const r = race; if (r && r.track.city) { const c = r.car, q = r.track.nearest(c.x, c.z), p = r.track.pose(q.i * 2 || 2), back = Math.cos(c.yaw - p.a) < 0; c.launch(p.x, p.z, p.a + (back ? Math.PI : 0), 0); r.snap = true; r.chase.reset(c); r.fx.last = [null, null, null, null]; return; } if (r && r.lab) return restart(); if (r) r.recover(true); }
let tagT = 0, helpT = 0;
// What a run tells the game. The run itself knows nothing about screens, sound or vibration.
const ON = {
  count(n) { $('#count').textContent = n > 0 ? n : 'Go'; audio.count(n <= 0); if (n === 1 && save.tilt && !race.centred) { input.centre(); store(); race.centred = true; } if (n <= 0) race.msgT = 0.8; },
  hit(v, kind) { const r = race; if (r.track.city) city.play.bumped(v); r.shake = Math.max(r.shake, Math.min(1, v / 12)); if (r.fx.sparks && v > 2 && (kind === 'solid' || !(r.thudT > 0))) r.fx.sparks(r.car, v); if (r.car.plus) { r.model.motion?.bump(v, r.car.hit_side); r.chase.bump(v, r.car.hit_side); } if (kind === 'solid') { audio.thud(v); if (v > 2) haptics.hit(v); } else if (v > 2.5 && !(r.thudT > 0)) { audio.thud(v); r.thudT = 0.3; haptics.hit(v); } },
  split(k) { const r = race, o = r.chase0 && r.chase0.splits && r.chase0.splits[k]; if (!o) return; const d = r.t - o, e = $('#delta'); e.textContent = `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}${r.friend || r.chase0.pace ? ' ' + r.chase0.name : ''}`; e.style.cssText = d < 0 ? 'background:#ffc52e;color:#23204a' : 'background:#e2452b;color:#fff'; e.className = 'show'; clearTimeout(tagT); tagT = setTimeout(() => (e.className = ''), 3000); },
  drift(e) { award(e); },
  recover(p) { const r = race; r.snap = true; r.chase.reset(r.car); r.dir = p.a; r.cp.y = -999; r.fx.last = [null, null, null, null]; say('Go', 0.6); },
  wrong() { say('Wrong way', 0.3); },
  finish() { finish(); },
};
$('#reset').addEventListener('click', recover);
function say(t, d) { $('#msg').textContent = t; race.msgT = d; }
// Drift points on screen
function award(e) {
  const r = race, el = $('#drift'); if (!e || !save.points) return;
  if (e.type === 'bank') { el.className = 'show bank'; el.innerHTML = `<b>+${num(e.points)}</b><span>${e.links ? (e.links > 1 ? `${e.links} links` : 'Linked') + ', ' : ''}${e.streak > 1 ? `streak x${e.streak}` : 'clean slide'}</span>`;
    if (trip) { const goal = trip.drift, had = career.mine(save, trip.road).stars & 4; if (goal && !had && r.drift.total >= goal && r.drift.total - e.points < goal) { el.innerHTML = `<b>Drift star</b><span>${num(r.drift.total)} points</span>`; e.stamp = true; } audio.score(e.stamp ? 7 : e.streak); r.driftT = e.stamp ? 2.2 : 1.3; return; }
    if (r.track.city) { audio.score(e.streak); r.driftT = 1.3; return; } const id = r.stage.id, now = wonOf(id, r.preset, r.drift.total), had = Math.max(wonOf(id, r.preset, r.drift.total - e.points), wonOf(id, r.preset, records().drift[id] || 0)); if (now > had) { el.innerHTML = `<b>${DRIFT_NAMES[now - 1]} stamp</b><span>+${num(e.points)}, ${num(r.drift.total)} in all</span>`; e.stamp = true; } audio.score(e.stamp ? 7 : e.streak); r.driftT = e.stamp ? 2.2 : 1.3; }
  else { el.className = 'show lost'; el.innerHTML = `<b>${e.why}</b><span>Streak lost</span>`; r.driftT = 1.1; }
}
function drawDrift(dt) {
  const r = race, d = r.drift, el = $('#drift'), box = $('#points'); if (!save.points) { el.className = box.className = ''; return; }
  box.className = d.total || d.streak > 1 ? 'show' : ''; if (r.shown !== d.total + d.streak / 10) { r.shown = d.total + d.streak / 10; box.innerHTML = `${num(d.total)}${d.streak > 1 ? ` <i>x${d.streak}</i>` : ''}`; }
  if (d.time > 0.35 && d.value >= 100) { r.driftT = 0; el.className = 'show'; el.innerHTML = `<b>${num(d.value)}</b><span>${r.car.slide && r.car.slide.label ? `${r.car.slide.label}${d.streak > 1 ? `, x${d.streak}` : ''}` : d.streak > 1 ? `x${d.streak}` : 'Sliding'}</span>`; }
  else if (r.driftT > 0) r.driftT -= dt; else el.className = '';
}
// How far the time was from the next stamp, so a near miss is a reason to go again.
const nextStamp = (id, t) => stampNews(stampTimes(id), t, SNAME);
function finish() {
  if (trip) return arrived();
  const r = race, id = r.stage.id, old = records().best[id], better = !old || r.t < old.t, f = r.friend; haptics.stop();
  const pts = r.drift.total, was = records().drift[id] || 0; if (save.points && pts > was) { records().drift[id] = pts; store(); }
  if (better) { records().best[id] = { t: +r.t.toFixed(3), car: r.mine, tune: r.car.tune, preset: r.preset, splits: r.splits, g: r.rec }; store(); r.stale = !f; } else if (r.chase0 && r.chase0.pace) r.stale = true;
  if (!r.tried && !r.stage.draft) friends.finished(r, r.mine); if (!r.auto && !r.stage.draft) account.sync.run();
  setTimeout(() => { if (race !== r || r.state !== 'done') return; audio.drive(null);
    openSheet('result', `<p>${r.stage.name} in the ${GARAGE[r.mine].name}, ${r.car.bhp} bhp, ${PRESETS[r.preset].name}</p><div class="big">${fmt(r.t, 2)}</div>${f ? `<p><strong>${r.t < f.t ? `You beat ${esc(f.name)} by ${(f.t - r.t).toFixed(2)} s.` : r.t > f.t ? `${esc(f.name)} was ${(r.t - f.t).toFixed(2)} s quicker.` : `Dead level with ${esc(f.name)}.`}</strong></p>` : ''}<p>${!old ? 'First time recorded. Your ghost is waiting.' : better ? `New best, ${(old.t - r.t).toFixed(2)} s quicker.` : `${(r.t - old.t).toFixed(2)} s off your best.`} ${nextStamp(id, r.t)}</p>${save.points ? `<p class="drifted"><strong>${num(pts)} drift points.</strong> ${pts > was ? (was ? `New best, up ${num(pts - was)}.` : 'Your first score here.') : pts ? `Your best is ${num(was)}.` : 'Hold a slide to score.'}${r.drift.longest > 0.5 ? ` Longest slide ${r.drift.longest.toFixed(1)} s${r.drift.best > 1 ? `, best streak x${r.drift.best}` : ''}.` : ''}</p>` : ''}<div id="standing"></div><div class="both">${stampsHTML(id, r.t)}${driftHTML(id, pts)}</div><div class="row"><button class="go" data-act="restart">Run it again</button><button class="plain" data-act="car">Change car</button><button class="plain" data-act="quit">${roam ? 'Back to the city' : 'Back to map'}</button></div>`);
    if (!r.stage.draft) friends.standing(r); }, 1300);
}
// ---- Career
const STAR = (on) => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>`, starRow = (bits) => `<span class="stars" role="img" aria-label="${career.count(bits)} of 3 stars">${[1, 2, 4].map((b) => STAR(bits & b)).join('')}</span>`;
const roadName = (id) => { const s = STAGES.find((q) => q.id === id); return s ? s.name : id; };
const third = (e) => (e.fast ? `Finish in ${fmt(e.fast, 0)}` : `Score ${num(e.drift)} drift points`);
function careerHome() {
  const here = (id) => STAGES.some((s) => s.id === id), next = career.suggest(save, here);
  openSheet('career', `<div class="tabs"><h2>Career</h2><button class="go" data-act="close">Done</button></div>` + career.CHAPTERS.map((c, k) => { const open = career.isOpen(save, k), have = career.starsIn(save, k); return `<div class="chapter${open ? '' : ' shut'}"><h3>${k + 1}. ${c.name}<small>${GARAGE[c.car].name}, ${CARS[c.car].bhp[0]} bhp</small><b>${have} / ${c.events.length * 3}${STAR(1)}</b></h3>${open ? `<div class="events">${c.events.map((e) => { const m = career.mine(save, e.road); return `<button class="plain event${next && next.road === e.road ? ' next' : ''}" data-act="event" data-road="${e.road}"${here(e.road) ? '' : ' disabled'}><span>${roadName(e.road)}</span>${starRow(m.stars)}<small>${!here(e.road) ? 'Go online once to fetch this road' : m.t === null ? 'Not driven yet' : 'Best ' + fmt(m.t)}</small></button>`; }).join('')}</div>` : `<p>Win ${career.needed(k) - career.starsIn(save, k - 1)} more star${career.needed(k) - career.starsIn(save, k - 1) === 1 ? '' : 's'} in ${career.CHAPTERS[k - 1].name} to open this and drive the ${GARAGE[c.car].short}.</p>`}</div>`; }).join('') + '<p class="hint">Finishing an event puts that road on your map and opens its gate in the city. Every car can always be used in free driving.</p>');
}
function eventCard(road, gate = false) {
  const e = career.eventFor(road), c = career.CHAPTERS[e.chapter], m = career.mine(save, road), s = STAGES.find((q) => q.id === road), line = (bit, text) => `<li class="${m.stars & bit ? 'got' : ''}">${STAR(m.stars & bit)}${text}</li>`;
  openSheet('career', `<p>${c.name}, event ${e.at + 1} of ${c.events.length}</p><h2>${s.name}</h2><p>${levelHTML(s)}${s.surfaceName}. You drive the ${GARAGE[e.car].name}.</p><ul class="goals">${line(1, 'Reach the finish')}${line(2, `Finish in ${fmt(e.time, 0)}`)}${line(4, third(e))}</ul><p class="hint">${gate ? 'Finish it once and this gate stays open. ' : ''}${c.tip}</p><div class="row"><button class="go" data-act="go" data-road="${road}">Drive</button>${gate ? '<button class="plain" data-act="close">Stay in the city</button>' : '<button class="plain" data-act="career">All events</button>'}</div>`);
}
// The end of a career run. It is an ordinary Medium run as well, so it counts for records and leaderboards.
function arrived() {
  const r = race, e = trip, id = r.stage.id, pts = r.drift.total, old = records().best[id]; haptics.stop();
  if (pts > (records().drift[id] || 0)) records().drift[id] = pts; if (!old || r.t < old.t) records().best[id] = { t: +r.t.toFixed(3), car: r.mine, tune: r.car.tune, preset: r.preset, splits: r.splits, g: r.rec };
  const q = r.auto ? { fresh: 0, now: 0, stars: career.mine(save, e.road).stars, opened: null } : career.record(save, e.road, +r.t.toFixed(3), pts); store(); r.stale = true; if (!r.tried) friends.finished(r, r.mine); if (!r.auto) account.sync.run();
  const n = career.nextOf(e.road), on = n && career.isOpen(save, n.chapter) && STAGES.some((s) => s.id === n.road) ? n : null, c = q.opened === null ? null : career.CHAPTERS[q.opened], row = (bit, text, miss) => `<li class="${q.stars & bit ? 'got' : ''}${q.fresh & bit ? ' fresh' : ''}">${STAR(q.stars & bit)}${text}${q.now & bit ? '' : `<small>${miss}</small>`}</li>`;
  setTimeout(() => { if (race !== r || r.state !== 'done') return; audio.drive(null); if (q.fresh) audio.score(3 + career.count(q.fresh));
    openSheet('result', `<p>${r.stage.name} in the ${GARAGE[r.mine].name}</p><div class="big">${fmt(r.t, 2)}</div>${c ? `<p class="opened"><strong>Chapter ${q.opened + 1} is open: ${c.name}.</strong> You have won the ${GARAGE[c.car].name}.</p>` : ''}${q.fresh & 1 ? `<p class="opened"><strong>${r.stage.name} is open.</strong> It is on your map, and its gate in the city is up.</p>` : ''}<ul class="goals">${row(1, 'Reached the finish', '')}${row(2, `Finish in ${fmt(e.time, 0)}`, `${(r.t - e.time).toFixed(1)} s too slow this time`)}${row(4, third(e), e.fast ? `${(r.t - e.fast).toFixed(1)} s too slow this time` : `${num(pts)} this time`)}</ul><div class="row">${on && q.stars & 1 ? `<button class="go" data-act="event" data-road="${on.road}">Next event</button><button class="plain" data-act="restart">Run it again</button>` : '<button class="go" data-act="restart">Run it again</button>'}${roam ? '<button class="plain" data-act="quit">Back to the city</button>' : '<button class="plain" data-act="career">All events</button>'}</div>`); }, 1300);
}
const ARC = [165, 105, 80, 58, 40, 24, 14], GN = ['Hairpin', 'Tight', 'Sharp', 'Medium', 'Open', 'Fast', 'Flat'];
function noteSVG(n) { const a = (ARC[n.grade] * Math.PI) / 180, R = 15, pts = []; let x = 0, y = 16, h = 0; pts.push([x, y]); y -= 14; pts.push([x, y]); for (let i = 0; i < 12; i++) { h += a / 12; x += Math.sin(h) * (R * a) / 12; y -= Math.cos(h) * (R * a) / 12; pts.push([x, y]); } for (let i = 0; i < 2; i++) { x += Math.sin(h) * 5; y -= Math.cos(h) * 5; pts.push([x, y]); }
  const m = pts.map((p) => p.map((v) => v.toFixed(1)).join()).join(' '), A = (d) => `${(x + Math.sin(h + d) * 11).toFixed(1)},${(y - Math.cos(h + d) * 11).toFixed(1)}`, head = `${A(0)} ${A(2.1)} ${A(-2.1)}`;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return `<svg viewBox="${cx - 28} ${cy - 28} 56 56"><g transform="${n.dir < 0 ? `translate(${2 * cx} 0) scale(-1 1)` : ''}" fill="none" stroke-linejoin="round" stroke-linecap="round"><polyline points="${m}" stroke="#23204a" stroke-width="13"/><polygon points="${head}" fill="#23204a" stroke="#23204a" stroke-width="7"/><polyline points="${m}" stroke="${n.grade < 3 ? '#ffc52e' : '#fff'}" stroke-width="7"/><polygon points="${head}" fill="${n.grade < 3 ? '#ffc52e' : '#fff'}"/></g></svg>`; }

function simulate(dt) {
  const r = race, c = r.car, inp = r.auto ? autopilot(r.track, c, r.test ? 0.8 : 0.98, r.P) : input.read(dt, (input.drift = !!c.slide, input.at = r, input.road = input.wantsRoad && !r.track.city ? lean(r.track, c) : null)); r.thudT -= dt; if (r.track.city && city.play.holding) Object.assign(inp, { steer: 0, gas: 0, brake: 0, hand: 1 });
  if (r.state === 'count') c.rpm += (input.read(0).gas * 5200 - c.rpm) * 0.05; // engine note only
  r.step(inp); if (r.track.city) { city.play.traffic.step(c, dt, (v) => r.bump(v, 'solid')); city.play.step(c, dt, r.drift.total, () => { ON.drift(r.drift.bank()); return r.drift.total; }); }
  if (r.state === 'run') { haptics.update(c, dt, r.stage.off === r.stage.surface ? null : r.stage.off); $('#reset').className = r.stuck > 0.6 || r.wrong > 0.6 || r.d > r.track.w + 5 ? 'need' : ''; }
  if (c.landed > 0.12 && !(r.thudT > 0)) { const v = c.landed, m = c.spec.mass; r.thudT = 0.25; haptics.land(v, m); audio.land(v, m, r.P.SURFACES[c.wheels[2].surface].dust > 0.5 ? 1 : 0); r.model.weight?.land(v); r.model.motion?.land(v); r.chase.land(v); r.fx.land(c, v, r.P.SURFACES); r.shake = Math.max(r.shake, v * 0.15); }
  if (r.msgT > 0 && (r.msgT -= dt) <= 0) { $('#msg').textContent = ''; $('#count').textContent = ''; }
  if (save.tele) { r.tele = tele.read(c, r.telePrev, dt); r.telePrev = { vx: c.vx, vz: c.vz }; }
  // Keep the last two states for drawing. After a reset there is nothing to blend from.
  const old = r.a; r.a = r.b; r.b = snapshot(c, old || undefined); if (!r.a || r.snap) r.a = snapshot(c);
}
// The dial runs from 0 on the left to 240 km/h on the right. It is redrawn only when the number changes.
let dial = -1; const DIAL = 240;
function drawSpeed(kmh) { const v = Math.round(kmh); if (v === dial) return; dial = v; const at = Math.min(DIAL, v), el = $('#speed'); el.querySelector('b').textContent = v; el.querySelector('.fill').style.strokeDasharray = `${at} 999`; el.querySelector('.needle').style.transform = `rotate(${((at / DIAL) * 180).toFixed(1)}deg)`; el.classList.toggle('fast', v >= 160); }
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function present(dt, now, part = 1) {
  const r = race, hint = r.track.hint; if (!r.b) { r.b = snapshot(r.car); r.a = snapshot(r.car); }
  const c = (r.view = blend(r.a, r.b, part, r.view || undefined)); poseCar(r.model, c, r.snap ? 0 : dt); const fresh = r.snap; r.snap = false; if (r.model.lights) r.model.lights.brake(r.inp ? Math.max(r.inp.brake, r.state === 'run' ? r.inp.hand : 0) : 0, dt); r.fx.update(c, dt, r.P.SURFACES);
  let sx, cz; input.draw(r.inp ? r.inp.steer : 0, r.auto && r.inp ? r.inp : null);
  if (r.preset === 'legacy') { // the 3.3 camera, kept with the 3.3 handling
    const mv = c.speed > 4 && c.vf > 0 ? c.yaw + c.driftAngle * 0.72 : c.yaw; r.dir += angle(mv - r.dir) * (1 - Math.exp(-dt * 3.6));
    const hi = save.view, v = Math.min(1, c.speed / 36), D = hi ? 12 + v * 4.5 : 8.6 + v * 3, H = hi ? 6.6 + v * 1.6 : 3.5 + v * 0.9, g = c.y; sx = Math.sin(r.dir); cz = Math.cos(r.dir);
    const tx = c.x - sx * D, tz = c.z - cz * D, ty = Math.max(g + H, r.track.ground(tx, tz).h + (hi ? 2.4 : 1.7)); r.track.hint = hint; // drawing must leave the physics untouched
    if (r.cp.y < -900) r.cp.set(tx, ty, tz); else { r.cp.x = tx; r.cp.z = tz; r.cp.y += (ty - r.cp.y) * (1 - Math.exp(-dt * 5)); }
    r.shake *= Math.exp(-dt * 6); const k = r.shake * 0.35; cam.position.set(r.cp.x + Math.sin(now * 61) * k, r.cp.y + Math.sin(now * 77) * k, r.cp.z);
    const ah = hi ? 1.6 + v * 3.6 : 7 + v * 6; const sl = r.track.y[Math.min(r.track.n - 1, Math.round((r.s + ah + 8) / DS))] - r.track.pose(r.s).y; r.slope = (r.slope || 0) + (sl * 0.6 - (r.slope || 0)) * (1 - Math.exp(-dt * 3)); cam.lookAt(c.x + sx * ah, g + (hi ? 0.5 : 0.9 + r.slope), c.z + cz * ah);
    // Speed widens the view; cornering load tips it slightly.
    const fov = (hi ? 44 : 46) + 11 * Math.min(1, Math.max(0, c.speed - 10) / 45); cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 3)); cam.updateProjectionMatrix();
    r.tip = (r.tip || 0) + ((calmView ? 0 : Math.max(-0.035, Math.min(0.035, c.yawRate * c.speed * 0.0022))) - (r.tip || 0)) * (1 - Math.exp(-dt * 4)); cam.rotateZ(r.tip);
  } else {
    const T = r.track, travel = c.speed > 3 ? c.yaw + Math.atan2(c.vl, c.vf) : c.yaw, see = 10 + c.speed * 0.8, at = T.city ? () => 0 : (d) => T.y[Math.min(T.n - 1, Math.max(0, Math.round((r.s + d) / DS)))];
    const o = r.chase.update(c, { ahead: T.city ? 0 : angle(T.pose(r.s + see).a - travel), rise: at(16 + c.speed * 0.16) - at(0), ground: (x, z) => T.ground(x, z).h }, dt, { high: !!save.view, calm: calmView }); T.hint = hint;
    r.shake *= Math.exp(-dt * 6); const k = r.shake * 0.35 + o.rumble * 0.025; cam.position.set(o.x + Math.sin(now * 61) * k, o.y + Math.sin(now * 77) * k, o.z); cam.lookAt(o.lx, o.ly, o.lz); cam.rotateZ(o.tip);
    cam.fov = o.fov; cam.updateProjectionMatrix(); r.dir = o.dir; sx = Math.sin(o.dir); cz = Math.cos(o.dir);
  }
  ink.uHead.value.set(c.x, c.y, c.z); ink.uHeadDir.value.set(Math.sin(c.yaw), Math.cos(c.yaw)); ink.uLamp.value = 1;
  r.world.update(now, cam, new THREE.Vector3(c.x + sx * 9, c.y, c.z + cz * 9), c, r.s, fresh);
  const b = r.chase0; if (r.ghost && b) { const f = Math.min(b.g.length / 4 - 1.001, (r.t - (1 - part) * H) * 10 * (b.rate || 1)), i = Math.max(0, f | 0), u = f - i, G = b.g, o = i * 4; if (o + 7 < G.length) { r.ghost.root.position.set(G[o] + (G[o + 4] - G[o]) * u, G[o + 1] + (G[o + 5] - G[o + 1]) * u, G[o + 2] + (G[o + 6] - G[o + 2]) * u); r.ghost.root.rotation.y = G[o + 3] + (G[o + 7] - G[o + 3]) * u; const run = Math.hypot(G[o + 4] - G[o], G[o + 6] - G[o + 2]); if (run > 0.3) r.ghost.chassis.rotation.x += (-Math.atan2(G[o + 5] - G[o + 1], run) - r.ghost.chassis.rotation.x) * 0.15; } }
  audio.drive(sheet ? null : r.car);
  if (save.tele && r.tele) { $('#tele').hidden = false; if (now - (r.teleAt || 0) > 0.1) { r.teleAt = now; tele.draw($('#tele'), r.tele, pace.stats, `${PRESETS[r.preset].name}, ${GARAGE[r.mine].short}, ${r.car.bhp} bhp`); } } else $('#tele').hidden = true;
  B.classList.toggle('roaming', !!r.track.city); if (r.track.city) roaming(r, c, now); else { $('#job').hidden = true; $('#place').hidden = false; }
  // Off the road: an arrow points the way back.
  const to = r.track.city ? heading(c) : null, back = to ? to.turn : r.state === 'run' && !r.lab ? wayBack(r.track, r.car) : null, ar = $('#wayback'); if (back !== null) { const w = to ? `${Math.max(10, Math.round(to.d / 10) * 10)} m` : 'Road', sp = ar.lastElementChild; if (sp.textContent !== w) sp.textContent = w; } ar.classList.toggle('show', back !== null); if (back !== null) ar.firstElementChild.style.transform = `rotate(${(-(back + r.car.yaw - r.dir) * 57.3).toFixed(0)}deg)`;
  // The name of a real place, shown for a few seconds as it comes up.
  if (!r.track.city) if (r.state === 'run' && !r.lab) { const L = r.track.length, p = passing(r.stage).find((q) => r.s > q[1] * L - 110 && r.s < q[1] * L + 10), el = $('#place'); if (p && r.sight !== p) { r.sight = p; el.textContent = p[4]; } el.classList.toggle('show', !!p); } else $('#place').classList.remove('show');
  drawDrift(dt); $('#time').textContent = fmt(r.t); drawSpeed(c.speed * 3.6);
  const n = r.track.nextNote(r.s), away = n ? n.s - r.s : 999, el = $('#note'), hot = r.state === 'run' && !r.stage.lab && tooFast(r.track, r.car, r.s), vis = n && away < Math.max(130, c.speed * 5) && r.state !== 'done' && !r.stage.lab; el.classList.toggle('show', !!vis);
  if (vis) { if (r.lastNote !== n) { r.lastNote = n; el.innerHTML = noteSVG(n) + `<div>${GN[n.grade]} ${n.dir > 0 ? 'right' : 'left'}<small></small></div>`; } r.hot = hot ? 0.35 : Math.max(0, (r.hot || 0) - dt); el.classList.toggle('brake', r.hot > 0); el.querySelector('small').textContent = r.hot > 0 ? `Brake${away > 6 ? `, ${Math.round(away / 10) * 10 || 10} m` : ''}` : away > 6 ? `${Math.round(away / 10) * 10 || 10} m` : 'Now'; }
}
// Where the arrow points in the city: the next place of the challenge, or what the player chose to go to.
function heading(c) { const P = city.play, l = P.targets, p = l.length ? l.reduce((a, b) => (Math.hypot(a.x - c.x, a.z - c.z) < Math.hypot(b.x - c.x, b.z - c.z) ? a : b)) : P.job ? null : roam.aim; return p ? { turn: angle(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw), d: Math.hypot(p.x - c.x, p.z - c.z) } : null; }
// The city's own screen: the little map, the name of what is ahead, the challenge being driven, and the cards when the car stops somewhere.
function roaming(r, c, now) {
  const P = city.play, T = r.track, j = P.job, el = $('#place'), box = $('#job'); if (roam.aim && Math.hypot(roam.aim.x - c.x, roam.aim.z - c.z) < 14) roam.aim = null; const marks = j ? P.targets : roam.aim ? [roam.aim] : []; r.world.show(P, marks, c);
  if (now - (r.mapAt || 0) > 0.05 || r.mapAt > now) {
    r.mapAt = now; drawCity($('#minimap'), T, c, { ver: roam.ver, marks, t: now, busy: !!j }); const s = Math.sin(c.yaw), k = Math.cos(c.yaw), ahead = (l, far) => l.map((q) => [Math.hypot(q.x - c.x, q.z - c.z), q]).filter(([d, q]) => d < far && (q.x - c.x) * s + (q.z - c.z) * k > -4).sort((a, b) => a[0] - b[0])[0], g = ahead(T.gates, 90), w = !g && ahead(P.jobs.map((q) => ({ x: q.at.x, z: q.at.z, name: q.name })), 45), say = roam.banner && performance.now() < roam.banner.until ? roam.banner.text : null, st = g && doorState(g[1].id);
    r.gateNear = !j && !!(say || g || w); const text = say || (g ? `${g[1].stage.name}, ${st === 'shut' ? 'closed' : st === 'event' ? 'career event' : LEVELS[g[1].stage.level]}` : w ? `${w[1].name}: stop in the blue ring` : ''); if (text && el.textContent !== text) el.textContent = text;
    box.hidden = !j; if (j) { const d = j.def, left = d.points.length ? `<em>${d.points.length - j.left.length} / ${d.points.length}</em>` : ''; box.innerHTML = d.kind === 'chai' ? `<span>Chai</span><b>${Math.round(j.chai)}%</b><em>${Math.max(0, Math.ceil(d.sec - j.t))} s left</em>` : d.kind === 'drift' ? `<span>Points</span><b>${num(r.drift.total - j.base)}</b>${d.sec ? `<em>${Math.max(0, Math.ceil(d.sec - j.t))} s left</em>` : left}` : `<span>${d.name}</span><b>${fmt(j.t)}</b>${left}`; }
  }
  el.classList.toggle('show', !!r.gateNear); el.hidden = !!j; if (j || sheet || r.t < 1) return; const at = T.gateAt(c.x, c.z), job = P.jobAt(c.x, c.z, c.speed), here = at ? at.id : job ? job.id : null;
  if (!here) { const q = P.jobs.find((x) => x.id === roam.by); if (!q || Math.hypot(q.at.x - c.x, q.at.z - c.z) > 8) roam.by = null; } else if (roam.by !== here) { roam.by = here; at ? gateCard(at) : jobCard(job); }
}
const calmView = matchMedia('(prefers-reduced-motion: reduce)').matches;
let prev = performance.now(), acc = 0; const H = 1 / 60; let pace = new tele.Pace(); let lastX = 0, lastZ = 0; const beat = new Beat();
function frame(ms) {
  requestAnimationFrame(frame); if (!beat.due(ms, save.quality)) return;
  if (sheet === 'settings' && tab === 'steer') { const m = $('#meter'); if (m) m.style.transform = `translateX(${(input.read(1 / 60).steer * 50).toFixed(1)}%)`; }
  const raw = ms - prev, dt = Math.min(0.1, raw / 1000); prev = ms;
  if (screen === 'race' && race && !B.classList.contains('wait')) {
    if (!sheet || sheet === 'result') { acc += dt; let n = 0; while (acc >= H && n++ < 6) { simulate(H); acc -= H; } if (n >= 6) acc = 0; adapt(raw); present(dt, ms / 1000, sheet === 'result' ? 1 : Math.min(1, acc / H)); if (save.tele || race.test) { pace.add(raw, race.car.speed < 1 || Math.hypot(race.view.x - lastX, race.view.z - lastZ) > 1e-4); lastX = race.view.x; lastZ = race.view.z; } gl.render(race.world.scene, cam); }
  } else if (screen === 'garage' && show && !sheet) {
    if (show.drag === null) show.spin += dt * 0.35; show.car.root.rotation.y = show.spin; ink.uInk.value.set(0x23204a); ink.uTint.value.set(0xffffff); ink.uNight.value = 0;
    if (cam.fov !== 46) { cam.fov = 46; cam.updateProjectionMatrix(); } cam.position.set(1.55, 2.5, 8.6); cam.lookAt(1.55, 0.42, 0); gl.render(show.sc, cam);
  }
}
addEventListener('resize', resize);
// Self-test for development: drives every stage in real time and reports frame times through the console. Silent, and nothing
// is saved: settings are put back afterwards and no run is long enough to reach a finish.
async function selfTest(seconds = 20, how = 'rally') {
  const keep = { ...save }, errors = [], note = (e) => errors.push(e.message || String(e.reason)), say2 = (o) => { const n = window.DustlineTilt; if (n && n.note) n.note(JSON.stringify(o)); else console.log('DUSTLINE-TEST ' + JSON.stringify(o)); }; addEventListener('error', note); addEventListener('unhandledrejection', note);
  Object.assign(save, { handling: how, car: 4, sound: false, music: false, buzz: false, ghost: false, tele: false }); audio.unlock(); audio.levels(); const all = [];
  for (let i = 0; i < STAGES.length; i++) {
    if (document.hidden || (race && sheet === 'pause')) { say2({ stopped: 'the game was not on screen', stages: all.length }); break; }
    const t0 = performance.now(); start(i); const load = Math.round(performance.now() - t0); Object.assign(race, { auto: true, test: true, centred: true, cd: 0.4 }); await new Promise((r) => setTimeout(r, 1500)); pace = new tele.Pace(9999); const s0 = race.s;
    await new Promise((r) => setTimeout(r, seconds * 1000)); const p = pace.stats, o = { stage: STAGES[i].id, load, fps: +p.fps.toFixed(1), avg: +p.avg.toFixed(1), p99: +p.worst.toFixed(1), max: +p.max.toFixed(0), slow: +(p.slow * 100).toFixed(1), still: +(p.still * 100).toFixed(1), scale: +scale.toFixed(2), metres: Math.round(race.s - s0), calls: gl.info.render.calls, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, errors: errors.length }; all.push(o); say2(o);
  }
  for (const k of Object.keys(save)) if (!(k in keep)) delete save[k]; Object.assign(save, keep); audio.levels(); toMap(); removeEventListener('error', note); removeEventListener('unhandledrejection', note); say2({ done: true, stages: all.length, errors }); return all;
}
window.__d = { selfTest, start, toCity, startJob, get city() { return city; }, get roam() { return roam; },  set scale(v) { scale = v; resize(); }, shared, friends, account, content, get stages() { return STAGES; }, loadLab, present, audio, recover, input, cam, get scale() { return scale; }, get ema() { return ema; }, get race() { return race; }, save, step(sec) { for (let i = 0; i < sec * 60; i++) { simulate(H); if (i % 2 === 0) present(H * 2, i / 60); } gl.render(race.world.scene, cam); }, gl };
document.fonts.load('900 40px "Big Shoulders Display"').finally(() => {
  resize(); B.classList.add('unfold'); setTimeout(() => B.classList.remove('unfold'), 1200); audio.wantMusic = true;
  const named = Q.has('stage') && !/^\d+$/.test(Q.get('stage')); if (Q.has('car') && Q.has('stage')) save.car = +Q.get('car'); if (Q.has('stage') && !named) { sel = +Q.get('stage'); start(sel); }
  requestAnimationFrame(frame); friends.open(Q.get('join')); account.open(Q.get('app'), (location.hash.match(/^#ticket=([a-f0-9]{48})$/) || [])[1]); if (location.hash.startsWith('#ticket')) history.replaceState(null, '', location.pathname); content.start().then(() => content.refresh()).then(() => (typeof DRAFTS !== 'undefined' && DRAFTS ? drafts({ have: content.have, add: addPiece }) : 0)).then(() => { if (named) { const i = STAGES.findIndex((s) => isRoad(s, Q.get('stage'))); if (i >= 0) { sel = i; start(i); } } });
  if (location.hash.startsWith('#selftest')) setTimeout(() => selfTest(+(location.hash.split('=')[1] || 20)), 1500);
});
