# Dustline: design (approved 2026-12-27)
An original rally drift game for Android. Own name, cars, stages, art, UI and music; no assets, cars, layouts or branding from any existing game.

- **Driving:** weight transfer, per-tyre combined slip, FWD/RWD/AWD, tarmac/gravel/snow, handbrake, adjustable steering help.
- **Look:** screen-printed travel poster: ink shadows, halftone, paper grain, few colours per stage. High chase camera that swings wide in slides.
- **Cars:** Tamarin 1300 (FWD hatch), Sorrel 2000 (RWD coupe), Halberd T4 (AWD wedge).
- **Stages:** Saltpan Cut (gravel canyon), Monsoon Terrace (wet tarmac, tea hills), Lantern Pass (snow, night).
- **Screens:** folding road-map menu -> stage -> garage -> drive -> result. Race HUD: time, speed, next corner.
- **Extras:** dust, tyre marks, synth engine sound, best-run ghost, quick restart.
- **Out of scope:** multiplayer, career, damage, Play Store release.

## Approach
Three.js bundled into one offline page inside a small Android WebView app (chosen: fast tuning, testable here).
Rejected for now: Godot (better performance, large download, slower tuning).
Physics and track code are pure JS modules, tested in Node with an automatic driver.
