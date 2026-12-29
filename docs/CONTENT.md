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

Roads work the same way with `road`. The file's name becomes the id. Every road is driven by all eight cars before it is accepted, and every car is tried on four roads, so a broken one cannot be published this way. Do not edit the table by hand in Supabase: that skips the checks.

## Good to know
- **A car** names a built-in car it is `like`, and takes that car's body, size and engine sound. Its own power, weight, grip, gears, name and colours can differ. Once out, how it drives cannot be changed; publish a new id instead, so old times stay fair.
- **A road** has the same settings as the newer ones in `src/stages.js`, plus its shape and terrain, which `tools/build-routes.mjs` makes from map data. Changing a published road starts a fresh leaderboard for it.
- **New kinds of scenery, car bodies and sounds** still need a new version of the game.
- **Older games** leave out anything they cannot show.
