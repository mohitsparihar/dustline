# Namma Bengaluru: the city free roam

A separate Godot game that lives beside Dustline and shares its car physics, sounds, fonts and menus. It has its own first scene, save files and web page. Nothing in Dustline's `web/`, `main.tscn` or export presets is changed by it.

## Play
- From the project: `cd godot && godot res://bengaluru.tscn`
- As a web page: `tools/city/export.sh && node tools/city/serve.mjs`, then open http://localhost:5190
- Options after `--`: `--at=hsr`, `--mode=dog|drive`, `--time=morning|noon|dusk|night|rain`, `--fresh`

**Dog:** WASD walk, Shift run, Space jump, F bark, Q sniff, E say hello or beg, drag to look. Up to three pups wander off near every place; bark near them or follow the scent, then bring them back to the kennel.
**Car:** WASD, Space handbrake, V camera, T reset. C changes between paws and wheels, M opens the map.
Phones get a stick and buttons.

## What is in it
About 46 x 36 km, Yelahanka to Electronic City and Kengeri to Varthur: 25,000 km of streets, the lakes, parks, metro lines and elevated stations, 40 places to travel to and 16 landmarks. It streams in 200 m squares.

Real: street lines, names, widths where mapped, flyovers, lakes, parks, metro, landmark positions.
Imagined: ordinary buildings, shop signs, trees, people, traffic, and the shapes of the landmarks, which are simplified. Turn restrictions, signals and road surfaces are not copied.

## Where it comes from
Streets, water, parks, rail: © OpenStreetMap contributors, Open Database Licence. The credit is shown on the map and the pause page and must stay there. `bengaluru.dlm` is a database made from that data, so the same licence covers it.
The look of each district (kerb colours, trees, flyover piers, shop fronts) follows this project's written street notes. No Google Maps or Street View pictures or data are used. All models are original.
The dog mode is inspired by the idea of Blender Studio's DOGWALK; none of its code, models or art is used.

## Make it again
1. `node tools/city/fetch.mjs <folder>` downloads the map tiles (slow, be gentle with the public server)
2. `node --max-old-space-size=6000 tools/city/bake.mjs <folder>` writes `godot/assets/city/bengaluru.dlm` (about two minutes)
Places and landmarks are listed in `tools/city/places.mjs`.

## Check it
- `cd godot && godot --headless -s res://tests/city_test.gd -- --fresh --fixed --save=user://citytest.json`
- Pictures: `xvfb-run godot -s res://tests/city_play.gd -- --fresh --fixed --out=/tmp --do=start:dog,wait:1,shot:dog`

## Files
`godot/scripts/city/`: `city_game` (modes, menus), `city_world` (streaming), `city_data` (the map file), `city_ground` (collision), `city_walk` and `dog` (the dog), `city_traffic`, `city_route`, `city_map`, `city_hud`, `city_kit` and `city_marks` (models), `city_sounds`. Shaders are `godot/shaders/city_*`.
