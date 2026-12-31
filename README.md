# Dustline
An original rally drift game for Android, set on real Indian and Japanese roads.

The website serves the Godot game (Easy, Medium and Hard, with the enhanced car). The JavaScript game stays in `src/` so it can be ported later.

- `npm install`: run this once after downloading the project
- `npm run web`: play the Godot website build at http://localhost:5178
- `npm run dev`: play the JavaScript game in a browser at http://localhost:5178 (arrows or WASD, Space for handbrake, R to restart)
- `npm test`: handling and stage checks for the JavaScript game
- `npm run apk`: builds `dist/Dustline.apk` (needs the Android SDK and Java)

Godot project: `godot/`. Web export: `web/`. Open `godot/project.godot` in Godot 4.8. After changing the Godot game, export again into `web/`:

```sh
godot --headless --path godot --import
godot --headless --path godot --export-release Web build/web/index.html
cp -a godot/build/web/. web/
```

The Godot website is offline. Friend groups, leaderboards, Google sign-in and cloud progress stay off. Records stay on the device.

Full project summary: [docs/PROJECT.md](docs/PROJECT.md)

Road lines: OpenStreetMap contributors, Open Database Licence. Heights: open Terrain Tiles (SRTM and others).
To change a stretch of road, edit `tools/build-routes.mjs`, run `node tools/fetch-dem.mjs` once to download the terrain tiles, then run it.
To add a road without a new version of the game, use `tools/make-road.mjs`. See [docs/CONTENT.md](docs/CONTENT.md).

Car sounds are cut by `tools/build-sounds.mjs` from public-domain (CC0) freesound.org recordings, as longer stretches that crossfade while driving: engines 141240 (lovretta), 433584 (jackthemurray), 379914 (Alex_hears_things), 18620 (Walter_Odington), 273334 (ulose2piranha); tyres and gravel 71738 and 71741 (audible-edge), 637162 (kyles).

Handling numbers live in `src/physics.js`, stages in `src/stages.js`, cars in `src/cars.js`.
The APK is signed with a local test key (`android/test.keystore`). Keep that file, or updates will not install over the old version.
