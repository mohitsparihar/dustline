# Namma Bengaluru: the city free roam

A separate Godot game that lives beside Dustline and shares its car physics, sounds, fonts and menus. It has its own first scene, save files and web page. Nothing in Dustline's `web/`, `main.tscn` or export presets is changed by it.

## Play
- From the project: `cd godot && godot res://bengaluru.tscn`
- As a web page: `tools/city/export.sh && node tools/city/serve.mjs`, then open http://localhost:5190
- Options after `--`: `--at=hsr`, `--mode=dog|drive`, `--time=morning|noon|dusk|night|rain`, `--fresh`

**Dog:** WASD walk, Shift run, Space jump, F bark, Q sniff, E say hello or beg, drag to look. Up to three pups wander off near every place; bark near them or follow the scent, then bring them back to the kennel.
**Car:** WASD, Space handbrake, V camera, T reset. C changes between paws and wheels, M opens the map.
Phones get a stick and buttons.

## Knowing where you are
- **The card under the small map**: part of town, street (with its highway number), which way you face, metres above the sea, the next two streets and which side they are on, and the nearest well-known place. Phones show the first three. In the car it adds the speed limit where the map has one.
- **The small map**: street names along the streets, a north mark, and a red beam for the way you are looking. Entering a new part of town shows its name.
- **The big map (M)** opens close in on you with a flag that says where you are. Zoom in for lanes, bus stops, gyms and public buildings. The paper's tint shows high and low ground, and pink flowers mark where the trumpet trees are thickest.
- **On the street**: a green board at junctions with the street's name, area and height; overhead boards on main roads with the way and distance to the next districts; bus stops with their names and routes.

## What is in it
About 46 x 36 km, Yelahanka to Electronic City and Kengeri to Varthur: 25,000 km of streets, the lakes, parks, metro lines and elevated stations, 40 places to travel to and 16 landmarks. It streams in 200 m squares.

Real: street lines, names, widths where mapped, flyovers, lakes, parks, metro, landmark positions, about 4,800 bus stops with their names and routes, ground heights, 690 gyms and playgrounds.
Ground heights are smoothed over about 120 m. Hills are drawn half as steep again as they are (`HILL` in `city_data.gd`), because the real ones are so gentle they hardly show. The heights written on screen are the real ones. Hills are only drawn: cars do not slow down on them.
Partly real: the pink trumpet trees (*Tabebuia rosea*, which the city calls its cherry blossom) are thickest where newspapers and the map say they are (`BLOOM` in `places.mjs`), and about one other named street in seven is planted with them by chance. They flower all year here; the real ones do so around January to March. About 1,060 parks without a mapped gym are given one. Buses carry real route numbers but do not follow the routes.
Imagined: ordinary buildings, shop signs, other trees, people, traffic, and the shapes of the landmarks, which are simplified. Turn restrictions, signals and road surfaces are not copied.

## Where it comes from
Streets, water, parks, rail: © OpenStreetMap contributors, Open Database Licence. The credit is shown on the map and the pause page and must stay there. `bengaluru.dlm` is a database made from that data, so the same licence covers it.
Bus stops and routes: [Vonter/bmtc-gtfs](https://github.com/Vonter/bmtc-gtfs) by Vivek Matthew, Open Database Licence. The stops in `bengaluru.dlm` come from it. This is not an official BMTC product.
Ground heights: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen, here mostly from SRTM data courtesy of the U.S. Geological Survey.
Traffic signals, park benches and bins: [KayKit City Builder Bits](https://github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0) by Kay Lousberg, CC0, packed into `kaykit.json` by `tools/city/kaykit.mjs`.
The look of each district (kerb colours, trees, flyover piers, shop fronts) follows this project's written street notes. No Google Maps or Street View pictures or data are used. All other models are original, including the buses, bus stops, trumpet trees and gyms: no openly licensed outdoor gym or Bengaluru bus turned up.
The dog mode is inspired by the idea of Blender Studio's DOGWALK; none of its code, models or art is used.
The trees, bus shelters and stop posts, fruit carts, auto-rickshaws, people, rooftop tanks, gyms, playgrounds and the title poster are modelled in Blender, from our own shapes only. See "Blender models" below.

## Make it again
1. `node tools/city/fetch.mjs <folder>` downloads the map, bus stops and height tiles (slow, be gentle with the public server)
2. `node --max-old-space-size=6000 tools/city/bake.mjs <folder>` writes `godot/assets/city/bengaluru.dlm` (about two minutes)
Places and landmarks are listed in `tools/city/places.mjs`.

## Blender models
Made with Blender 5.2. The scripts are in `tools/city/`, the files to open and edit in `tools/city/blender-src/`, and what the game loads in `godot/assets/city/blender/`.
- `blender -b -P tools/city/blender_models.py` builds every model. In `namma-models.blend` each one stands twice: its named parts with live modifiers, and behind them the single light mesh the game gets. Running it again replaces that file, so put lasting changes in the script.
- `blender -b tools/city/blender-src/namma-models.blend -P tools/city/blender_poster.py` sets the models on a little stage and prints the title poster.
- `blender_shots.py` renders pictures of the models; `blender_window.py` takes pictures of the Blender window with them open.
- After any change run `godot --headless --import` in `godot/`.

Colours are painted on the corners of each mesh, with shade gathered in the creases. Pure white takes each copy's own paint, `22304a` shines like glass, corner alpha under 0.3 glows at night, and on trees alpha is how far a point sways. The shelter's name board, the gym's machines and the playground's posts must keep their places: the game writes on the one and has bumps at the others. If a model is missing, the plainer shape in `city_kit.gd` is used. An exported game carries the imported models and not the `.glb` files, so load them with `load()`.

## Check it
- `cd godot && godot --headless -s res://tests/city_test.gd -- --fresh --fixed --save=user://citytest.json`
- Pictures: `xvfb-run godot -s res://tests/city_play.gd -- --fresh --fixed --out=/tmp --do=start:dog,wait:1,shot:dog`

## Files
`godot/scripts/city/`: `city_game` (modes, menus), `city_world` (streaming), `city_data` (the map file), `city_ground` (collision), `city_walk` and `dog` (the dog), `city_traffic`, `city_route`, `city_map`, `city_hud`, `city_kit` and `city_marks` (models), `city_sounds`. Shaders are `godot/shaders/city_*`.

Everything is worked out on a flat plan. The shaders (`land()` in `city.gdshaderinc`) and `_climb()` in `city_game.gd` lift it onto the hills as it is drawn, so collision, traffic and routes never need to know about height. `tools/city/relief.mjs` reads the height tiles.
