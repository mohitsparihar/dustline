# Dustline: project summary

Dustline is an original rally drift game for Android. It has its own name, cars, stages, art, menus and music. It aims for the feel of a good rally game and contains no code, cars, levels or artwork from any other game.

- **Current version:** 3.20.2, on trial. The live site serves Cursor's Godot edition since 31 December 2026 (`master`); this branch has not been joined with it
- **Runs on:** Android 8 or newer as an app. Works offline; only leaderboards and saved progress use the internet. Also in phone and desktop browsers: https://dustline-three.vercel.app
- **Size:** about 2 MB
- **Code:** https://github.com/mohitsparihar/dustline

## What is in the game

### Stages
Road shapes and heights come from open map data. Each stage is one stretch of the real road, about 3 km long except where noted.

| Stage | Route | Surface | Difficulty |
|---|---|---|---|
| Munnar Tea Hills | NH 85, Kerala | Good tarmac | Medium |
| Khardung La | Leh road, Ladakh | Snow and ice | Expert |
| Greater Noida Circuit | Buddh circuit, full 5.1 km lap | Race track | Medium |
| Zuluk Loops | Old Silk Route, Sikkim | Broken tarmac, mud | Expert |
| Sam Dunes | Near Jaisalmer, Rajasthan | Sand | Easy |
| Gata Loops | Manali to Leh | Dusty tarmac, gravel | Hard |
| Zoji La | Srinagar to Leh | Broken road, mud | Hard |
| Sela Pass | Guwahati to Tawang | Wet road, snow | Hard |
| Cherrapunji Road | Shillong to Cherrapunji | Wet tarmac | Medium |
| Amboli Ghat | Pune to Goa | Good tarmac | Medium |
| East Coast Road | Chennai to Pondicherry, 3.6 km | Smooth tarmac | Easy |
| Mumbai Sea Face | Marine Drive to Walkeshwar | Wide city road | Easy |
| New Delhi Avenues | Ashoka Road to Shahjahan Road | Wide city road | Easy |
| Valparai Ghat | Pollachi to Valparai, Tamil Nadu | Good tarmac | Medium |
| Kolkata Lanes | Rabindra Sarani to Dani Ghosh Street | Narrow streets | Hard |
| Penukonda Fort Road | Fort hill, Andhra Pradesh | New tarmac | Hard |
| Nandi Hills | Nandi Hill Road, Karnataka | Good tarmac | Hard |
| Mandalpatti Trail | Jeep track, Coorg, Karnataka | Dirt, mud | Hard |
| Kolli Hills | Kolli Hills Ghat Road, Tamil Nadu | Good tarmac | Expert |
| Kibber High Road | Kibber to Tashigang, Spiti | Gravel | Expert |

Zuluk, Gata, Kolli Hills, Valparai and Kibber are enlarged 1.6 times, Kolkata 1.5 and Nandi 1.4, so the hairpins fit a car at speed. The tightest mountain bends are opened up on most hill stages.

**Kanto Switchbacks** are real mountain roads in Japan, driven downhill. They come from the database and have their own page on the map, reached with the India / Japan switch. The switch appears once at least one such road is published. See [CONTENT.md](CONTENT.md).

### Cars
Made-up names and original shapes, each a common type of car in India. Power can be set to Stock, Tuned or Rally in the garage.

| Car | Type | Power (bhp) | Weight | Character |
|---|---|---|---|---|
| Titli 800 | City hatch, front-wheel drive | 70 / 85 / 105 | 690 kg | Light, planted, very straight |
| Nawab 1500 | Old saloon, rear-wheel drive | 100 / 130 / 165 | 1,180 kg | Leans, then drifts |
| Pahadi 4x4 | Off-roader, four-wheel drive | 140 / 175 / 215 | 1,420 kg | Best on rough ground |
| Raftaar GT | Turbo hatch, front-wheel drive | 180 / 220 / 265 | 1,090 kg | Flat and sharp on tarmac |
| Garuda R4 | Rally car, four-wheel drive | 300 / 360 / 420 | 1,160 kg | Late turbo punch, lively tail |
| Mayur S4 | Modern sports sedan, rear-wheel drive | 190 / 235 / 285 | 1,340 kg | Calm and planted, slides on the gas |
| Cheetal RS | Low sports coupe, rear-wheel drive | 205 / 245 / 290 | 1,180 kg | Sharp nose, willing tail |
| Gajraj 4x4 | Double-cab pickup, four-wheel drive | 185 / 230 / 280 | 1,950 kg | Heavy, tall, at home on rough roads |

Mayur, Cheetal and Gajraj borrow the engine sounds of Raftaar, Garuda and Pahadi. They are not in Legacy 3.3, which only knows the first five. New built-in cars go at the end of the list, because saves and leaderboards know a car by its place.

### Driving
- **Easy, Medium and Hard** are the three everybody is offered. They drive the enhanced car from the Godot edition (`src/physics_plus.js`, `src/drift_plus.js`), with its body movement (`src/body_motion.js`). `test/enhanced.test.js` holds it to the times Godot's own test wrote down; `tools/lab/godotmatch.mjs` compares every road. Medium has Fusion's settings and is where new players start.
- Eight earlier handling modes, each with its own records: **Flair** (Fusion with weight in it, described below), **Fusion** (the best of the others, described below), **Drift** (drifts you start on purpose and hold, described below), **Flow** (smooth, easy drifts: the wheel sets how deep the slide is, and the car is eased into it, holds it and swings to the next), **Rally** (the default on laptops and for saves from before 3.16.2; new phone players start on Fusion with thumb steering), **Arcade** (high grip, strong help), **Pro** (almost no help) and **Legacy 3.3** (the earlier handling).
- Every tyre has its own grip, and weight shifts as you brake, turn and lift off.
- In Rally and Pro only the tyres turn the car. Help works through the steering, gas and brakes, and has its own slider.
- Drifts can be started with steering, a lift, the brakes, the handbrake or power, and linked from bend to bend.
- **Drift mode** grips like a normal car until you start a slide: pull the handbrake while steering, tap the brake and get back on the gas, lift off and press again, flick the wheel one way and then the other, or (rear- and four-wheel drive, on loose ground) stamp on the gas. Keep the gas on to hold the slide, even with the wheel straight for a moment. More steering and more gas give a deeper angle. Braking mid-slide dips the nose and tightens the line. Steering firmly the other way links into the next bend, and lifting off ends the slide cleanly. Each car slides to its own depth and speed. Where Flow slides whenever you steer and straightens on the brake, Drift waits to be asked and dives in on the brake. It began as a Godot prototype.
- **Fusion mode** steers with Flow's guidance while the car grips, and hands over to Drift's controller once a slide is started on purpose, so ordinary driving is easy and slides are long. Tyres and weight work as in Rally. A road sense (`edge` in `src/drift.js`) turns a slide back only when it is about to leave the road; it does nothing while the car grips, and fades with the Driving help slider. Its numbers were found with `tools/lab/player.mjs`, a stand-in for a person with a phone.
- **Flair mode** is for the pleasure of moving the car about. The tail swings out over most of a second and settles slowly instead of snapping back, slides keep their speed, lifting off swings the tail as far as power does, loose ground slides deeper, and the body leans more. The camera joins in: it hangs a little wide in bends, opens up in a slide and floats over jumps. The controller, the numbers and the road sense are our own (`HANDLING.flair` in `src/physics.js`); `tools/lab/feel.mjs` measures the feel.
- Each car has its own engine curve, gearbox, differentials and suspension travel.
- Hits depend on speed and angle. A Reset button puts you back on the road already rolling.

### Controls
- Four ways to steer on a phone: a sliding thumb, left and right buttons, tilt, or an on-screen wheel. Thumb and buttons are helped along the road (`src/easy.js`) and can use automatic gas that slows for bends; pressing the gas yourself is the normal choice, quicker but riskier. Without a thumb the car still leaves the road.
- Gas and brake respond to how far up the pedal your thumb is. In Drift mode they are flat out from the middle up, so quick jabs count. The handbrake is on or off.
- Sliders for tilt sensitivity, dead zone, steadiness, wheel sensitivity, steering help, pedal response and vibration strength.

- Arrow keys or WASD on a laptop, with help that softens a held arrow at speed. It can be switched off, and the handbrake suspends it.
- The corner sign turns red and says Brake when the car is too fast for the next bend. Off the road, an arrow points the way back.

### The city
A free-roam city with a gate for every road, opened with City on the map. Gates are shut until career wins open them (docs/CAREER.md). Drive into an open one to start its road; leaving the road brings you back out of the gate. Blue rings start challenges, and there are postcards, speed cameras and traffic (`src/cityplay.js`, rules without drawing). It has a middle with towers, a ring road, a beach road, a hill road and a yard for drifting. Slides count, and there is no clock outside a challenge. `src/city.js` holds streets, ground and walls without any drawing, `src/cityworld.js` the looks and the little map. First version: every gate is open.

### The look
`src/rich.js` (light, sky, water, haze), `src/foliage.js` (plants and grass) and `src/fx_rich.js` (smoke, sparks, leaves) bring over the look of the Godot edition. Settings, Picture and sound, Look switches back to the classic printed look. Distant plants, and all plant shadows, use the simple shapes: on the realme XT the number of corners drawn costs more than the shading.

### Career
- Chapters of roads with three stars each, starting in the slowest car ([CAREER.md](CAREER.md)). Free driving keeps every car and road open.

### Scoring
- Three time stamps per stage: Home, Quick and Flying.
- Three drift stamps per stage: Loose, Sideways and Wild.
- Drift mode has its own targets per road (`DRIFT_GOALS` and, for Flair, `FLAIR_GOALS` in `src/score.js`, from `tools/lab/driftgoals.mjs`), and at most three swings add to one slide.
- Drift points reward angle, speed and time. Linked slides and streaks (up to x6) multiply them. A crash, a spin, leaving the road or a reset ends the streak.
- A car to chase on every stage: your own best run, or before you have one, a pace car that finishes exactly on the next time stamp.
- Real places beside the roads, such as India Gate, Girgaum Chowpatty and Penukonda Fort, with their names as you pass. Where each stands comes from OpenStreetMap; the shapes are original (`src/landmarks.js`). India Gate and a few others are drawn larger or nearer than life so they can be seen.
- Optional sign-in with Google keeps best times, ghosts, drift points and garage online, on any number of devices.
- Friend groups with leaderboards and friends' ghosts. See [ONLINE.md](ONLINE.md).
- More roads and cars can be added from the database. See [CONTENT.md](CONTENT.md).

### Look, sound and feel
- Printed-poster look: hard ink shadows, halftone dots and paper grain.
- A folding road map as the menu, which scrolls sideways.
- A real recorded engine for each car, real tyre screeches and gravel. Wind, turbo, exhaust pops and the menu music are made in code.
- Vibration only when something is wrong: off the road, wheels locking, spinning or sliding hard, crashes and hard landings. Silent in normal driving.

## How it changed

| Version | What changed |
|---|---|
| 1.0 | First playable game: three cars, three stages, full menus |
| 2.0 | Rebuilt around India: five real roads, five new cars, steering wheel and tilt |
| 2.1 | Calmer steering |
| 2.2 | Pressable gas and brake pedals |
| 2.3 | New steering model, wider bends. Fixed cars running wide, caused by 2.1 |
| 2.4 | More grip, stronger brakes, wider bends again |
| 2.5 | More engine power |
| 2.6 | Power set in bhp with tuning stages, a clear strength for each car, bumpy ground |
| 2.7 | Quick recovery from spins and crashes, Reset button, slides that follow speed |
| 2.8 | Drift points and streaks |
| 2.9 | Drift stamps |
| 2.10 | Easier drift targets |
| 3.0 | Six more roads, recorded sounds, tyre screech, vibration |
| 3.1 | A separate recorded engine for each car, no distortion |
| 3.2 | Wheels stay attached to the car off-road and on steep slopes |
| 3.3 | Vibration marked as game output and made stronger, with a test button |
| 3.4 | New driving physics with Rally, Arcade and Pro, linked drifts, engine curves, differentials, real collisions, new camera, calmer vibration |
| 3.4.1 | Longer engine and tyre recordings, stored compressed. Browser version: iPhone tilt, full screen, home-screen icon, layout for short screens |

## How it is built

The game is written in JavaScript with Three.js, bundled into one offline page, and shown by a small Android app that also provides the tilt sensor and vibration.

| Where | What it does |
|---|---|
| `src/physics.js`, `src/handling.js` | Car handling, surfaces, car numbers and the handling modes |
| `src/drift.js` | The Drift mode: how slides start, hold, dive in and link |
| `src/legacy/` | The 3.3 handling, frozen |
| `src/camera.js`, `src/saves.js` | Chase camera, and records for each mode |
| `src/playground.js`, `src/telemetry.js`, `tools/lab/` | Test courses, live readings and measurements |
| `src/track.js`, `src/stages.js` | Roads, corner calls and stage settings |
| `src/world.js`, `src/ink.js` | Scenery and the poster look |
| `src/scenery.js`, `src/woodland.js` | Scenery for the newer roads and for Japanese mountain roads |
| `src/content.js`, `server/content.js` | Roads and cars from the database |
| `src/cars.js`, `src/pose.js` | Car models, and how body and wheels move together |
| `src/score.js` | Drift points and stamps |
| `src/audio.js`, `src/haptics.js` | Sound and vibration |
| `src/web.js`, `src/web/`, `vercel.json` | Phone browsers, home-screen icon and the website build |
| `src/input.js`, `src/main.js` | Controls, menus and the race itself |
| `tools/` | Turns map data and recordings into game files |
| `android/` | The Android app and the APK build script |
| `test/` | Automatic checks |

### Commands

| Command | Result |
|---|---|
| `npm install` | Set up after downloading the project |
| `npm run dev` | Play in a browser at http://localhost:5178 |
| `npm test` | Run all checks |
| `npm run apk` | Build `dist/Dustline.apk` |

The checks include an automatic driver that must finish every stage in every car.

## Credits
- **Roads:** OpenStreetMap contributors, Open Database Licence. This credit must stay in the game and the README.
- **Virtual Bengaluru:** map from OpenStreetMap contributors, timetables from Vonter/bmtc-gtfs and Vonter/bmrcl-gtfs, all Open Database Licence. These credits must stay on its screen and in the README.
- **Heights:** open Terrain Tiles (SRTM and others).
- **Recordings:** public domain (CC0) from freesound.org, by lovretta, jackthemurray, Alex_hears_things, Walter_Odington, ulose2piranha, audible-edge and kyles.
- **Fonts:** Big Shoulders Display and Overpass, Open Font License.
- **3D library:** Three.js, MIT License.

## Good to know
- **Signing key:** `android/test.keystore` is not on GitHub. Back it up. Without it, new versions cannot install over the old one.
- **Code licence:** none chosen yet, so others have no clear permission to reuse the code.
- **Rollovers:** cars tip to about 45 degrees but cannot roll onto the roof.
- **East Coast Road** is nearly straight in real life, so it suits speed more than drifting.
- **Play Store:** the APK uses a test key. A store release would need a proper key and a store listing.

- **3.4 physics:** what changed and how it was tested is in [docs/physics](physics).

## Ideas not started
- Ghost rivals at three skill levels
- A championship across the stages
- Traffic on the East Coast Road
- Full rollovers with recovery
- Tuning the handling from measured gameplay video
