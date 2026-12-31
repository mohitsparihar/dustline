# Adding roads and cars from the database

New roads and cars can reach players without a new version of the game. The game always has its 20 built-in roads and 8 cars, so it starts at once and works offline.

## What happens in the browser
1. The game opens with what it has, plus anything it kept from last time.
2. It asks `/api/content` for a short list of what is in the database (a few hundred bytes).
3. It downloads only pieces that are new or changed, puts them on the map or in the garage, and keeps them on the phone.

Vercel keeps copies of the list for a minute and of each piece for good, so many players cost the database almost nothing. A road is roughly 25 to 45 KB to download.

## Publishing
Put `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in a file called `.env.local` in the project folder. Git ignores it. Never share it.

```bash
node tools/publish.mjs copy car raftaar mycar.json                      # start from a built-in car
node tools/publish.mjs check car mycar.json                             # try it without publishing
node --env-file=.env.local tools/publish.mjs car mycar.json             # check and publish
node --env-file=.env.local tools/publish.mjs list
node --env-file=.env.local tools/publish.mjs hide car mycar             # take it down
```

Roads work the same way with `road`. The file's name becomes the id. Every road is driven by every car in every handling mode before it is accepted, and every car is tried on four roads, so a broken one cannot be published this way. Do not edit the table by hand in Supabase: that skips the checks.

## Making a new road
Write a short description, such as `myroad.spec.json`:

```json
{ "id": "myroad", "name": "My Road", "road": "Downhill through the cedars", "region": "Gunma, Japan",
  "place": "One sentence about the drive.", "look": "dusk", "level": 2,
  "path": [[36.494, 138.904], [36.501, 138.906]] }
```

`path` is the start, any points in between, and the finish, as latitude and longitude. About 2 to 2.5 km of real mountain road works best. Instead of `path` you can give `line`, the full list of points.

```bash
node tools/make-road.mjs myroad.spec.json          # writes roads/myroad.json
npm run dev -- --roads=roads                       # drive it at home, leaderboards included
node tools/publish.mjs check road roads/myroad.json
node --env-file=.env.local tools/publish.mjs road roads/myroad.json
```

The tool follows public roads (through the public OSRM router), downloads the heights, enlarges short stretches, opens tight bends, limits the slope and suggests time and drift targets. `npm run dev -- --roads=roads` followed by `http://localhost:5178/?stage=myroad` opens the road directly.

- **look:** `day`, `mist`, `dusk`, `autumn`, `spring`, `night` or `seaside` (`tools/looks.mjs`).
- **shape:** `scale`, `minR`, `smooth`, `grade`, `pad`, as in `tools/build-routes.mjs`. If a car cannot finish, try a larger `scale` or `minR`.
- **set:** any setting to change, for example `{ "width": 9, "times": [150, 120, 104] }`.
- **coast:** `true` fetches the real coastline from OpenStreetMap, for the `seaside` look. `shape.floor` is the least height of the road above the sea.
- **spans:** tunnels and bridges as `[kind, from, to]` in metres along the line, for example `[["tunnel", 200, 600], ["bridge", 700, 1100]]`. Keep them clear of the start and finish.

### Settings for these roads
- `group`: the page of the map, `{ "id": "japan", "label": "Japan", "about": "...", "paper": "rose" }`. Paper can be `green`, `rose`, `sand` or `blue`. Roads without a group go on the India page.
- `woods`: for `woodland` scenery. `cedar` (two colours), `leaves` (one to four), `leafy` (0 to 1), `dense` (0.2 to 1.4), `bush`, `rock`, and `props` from `poles`, `mirrors`, `chevrons`, `vending`, `truck`, `gate`, `teahouse`.
- `seaside`: for `seaside` scenery. `town` and `hotels` are lists of `[from, to]` shares of the way along. `trees` (0 to 1.5), `leaves`, `boats`, `bridge` (colour), `arch` and `seaward` (false keeps the sea side clear of buildings).
- `goals`: the three drift targets for Drift and Fusion, which score far more than the other modes. The tool suggests them; on very straight roads set them by hand.
- `night`: moonlight and headlights.
- `walled`: guardrails on both sides all the way. Leave it out and set `walls` for rails only where the ground drops.
- `signs`: `[title, line, share of the way along, side]`. Side 1 is left, -1 right.
- `sights`: `[kind, share along, side, metres out, name]`, for example `["pagoda", 0.4, 0, 12, "Hillside pagoda"]`. In a spec, side 0 lets the tool find a clear spot. Use `null` as the kind for a name only.
- Colours are numbers, such as `15900702` for `#f2a01e`.

### Previewing and publishing without a key
- Road files in `preview/` appear on Vercel preview sites and with `node build.mjs --preview`, but never on the live site or in the app. Times on them stay on the device. Once a road of the same name is published, the published one is shown. Remove the file afterwards, or a road taken down would show again on previews.
- `node tools/publish.mjs sql road roads/myroad.json > myroad.sql` runs the same checks and writes one SQL statement. Running it in Supabase's SQL Editor publishes the road exactly as the publish command does.

## Good to know
- **A car** names a built-in car it is `like`, and takes that car's body, size and engine sound. Its own power, weight, grip, gears, name and colours can differ. Once out, how it drives cannot be changed; publish a new id instead, so old times stay fair.
- **A road** has the same settings as the newer ones in `src/stages.js`, plus its shape and terrain, which `tools/build-routes.mjs` makes from map data. Changing a published road starts a fresh leaderboard for it.
- **Any change to a published road**, even to its name, starts a fresh leaderboard and fresh records for it.
- **New kinds of scenery, car bodies and sounds** still need a new version of the game.
- **Keep obstacles still.** The server remembers where every tree stood when a road was published. If scenery code moves them, republish the affected roads or give the change a new scenery name. `test/woodland.test.js` and `test/seaside.test.js` watch for this.
- **Older games** leave out anything they cannot show.
