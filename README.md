# Dustline
An original rally drift game for Android, set on eleven real Indian roads.

- `npm install`: run this once after downloading the project
- `npm run dev`: play in a browser at http://localhost:5178 (arrows or WASD, Space for handbrake, R to restart)
- `npm test`: handling and stage checks
- `npm run apk`: builds `dist/Dustline.apk` (needs the Android SDK and Java)

Full project summary: [docs/PROJECT.md](docs/PROJECT.md)

Road lines: OpenStreetMap contributors, Open Database Licence. Heights: open Terrain Tiles (SRTM and others).

Virtual Bengaluru (`src/bengaluru`, run with `node tools/build-bengaluru-page.mjs --serve`): streets, buildings and places from OpenStreetMap contributors; bus and metro timetables from [Vonter/bmtc-gtfs](https://github.com/Vonter/bmtc-gtfs) and [Vonter/bmrcl-gtfs](https://github.com/Vonter/bmrcl-gtfs). All under the Open Database Licence. The timetables are unofficial.
To change a stretch of road, edit `tools/build-routes.mjs`, run `node tools/fetch-dem.mjs` once to download the terrain tiles, then run it.
To add a road without a new version of the game, use `tools/make-road.mjs`. See [docs/CONTENT.md](docs/CONTENT.md).

Car sounds are cut by `tools/build-sounds.mjs` from public-domain (CC0) freesound.org recordings, as longer stretches that crossfade while driving: engines 141240 (lovretta), 433584 (jackthemurray), 379914 (Alex_hears_things), 18620 (Walter_Odington), 273334 (ulose2piranha); tyres and gravel 71738 and 71741 (audible-edge), 637162 (kyles).

Handling numbers live in `src/physics.js`, stages in `src/stages.js`, cars in `src/cars.js`.
The APK is signed with a local test key (`android/test.keystore`). Keep that file, or updates will not install over the old version.
