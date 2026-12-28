# Physics audit of Dustline 3.3

The starting point for 3.4. Dustline is an original game, and this work improves its own handling model.
Numbers come from `tools/lab` and can be repeated with the commands at the end.

## Summary
The four-wheel structure is sound: separate loads, slip, wheel speeds and suspension. On top of it sit several forces that turn or push the car directly. They make the car safe, but they also end slides for the player, hide the differences between cars and surfaces, and leave little to master.

## Measured behaviour

| Finding | Evidence |
|---|---|
| Drifts cannot be held | A driver actively balancing a slide on gravel keeps it for 0.5 s on average, out of 3 s |
| Spins fix themselves | With no pedals and no steering, every car straightens in 0.9 to 1.2 s on tarmac, gravel and snow |
| Surfaces accelerate alike | Average 0-100: 8.7 s on tarmac, 8.8 s on snow |
| Grip is about double | Tarmac corners at 1.67 g on average. Effective grip is 1.91 on tarmac, 1.07 on snow, 0.66 on ice |
| Drivetrains barely differ | Flooring it mid-corner on gravel adds 0.9 degrees of slide in the rear-drive car and 3.1 in the four-wheel-drive car |
| Wheels lock when braking | Full brake locks at least one wheel for about three quarters of the stop |
| Landings bottom out | After a 1.1 s jump the suspension compresses 48 to 57 cm, and takes 2.4 to 3.1 s to settle |
| Tuning adds no top speed | All three tuning levels share one top speed per car, set by gearing |
| Handbrake does not hold a hill | A parked car creeps 21 to 24 cm in 5 s on a 20% slope |

## Artificial forces

| Force | Where | What it does | Effect when removed |
|---|---|---|---|
| Yaw correction | `right`, `damp` in `physics.js` | Rotates the body toward its direction of travel | Slides last twice as long (1.1 s), but no car recovers by itself. **The largest influence** |
| Global grip | `GRIP = 1.95` | Nearly doubles every surface | Snow becomes slower than tarmac (11.0 against 8.6 s). Corner grip falls to 0.91 g |
| Speed carry | `push` | Pushes the car along while cornering on the gas, worth 6 to 22 bhp | Sand cornering speed drops from 52 to 47 km/h |
| Slide target | `wantSlide`, `short` | Cuts rear grip until a chosen drift angle is reached | Almost no measured change, so it can go |
| Self-steer | `nose * follow` | Points the front wheels where the car is going | Little change alone, because yaw correction covers for it |
| Backwards helper | `back` | Cuts grip by 80% to swing a reversed car round | Part of spin recovery |
| Straight-line calm | `steady` | Extra yaw damping when the wheel is near centre | Included in yaw correction |

During a flick and slide, 14 to 33% of the turning effort comes from these forces and not from the tyres.

**With all of them off and grip at 1.0,** the rear-drive car finally answers the throttle, with 31 degrees of power slide. But slides still last only 1.4 s and nothing recovers. Deleting the helpers is therefore not enough: the tyre curve and steering need work too.

## Other problems found
1. **Screen smoothness.** Physics runs 60 times a second and is drawn without in-between positions. By calculation, a 120 Hz screen shows no movement on half its frames and a 90 Hz screen on a third. This is likely to feel like stutter and needs checking on a phone.
2. **Collisions.** Obstacles are upright circles against two points on the car. There is no friction, no spin from an off-centre hit, and walls turn the car toward the road.
3. **Tilt.** Pitch and roll use small-angle formulas and stop at about 45 degrees. Load transfer is scaled down (0.62 and 0.55) to prevent tipping.
4. **Gears** follow road speed and ignore wheelspin. All cars share one torque curve shape.
5. **Differentials** are the same viscous coupling in every car.
6. **Bumps** use one fixed pattern, and `soak` hides them per car instead of the suspension doing it.
7. **The camera** follows 72% of the slide angle, so slides look smaller than they are.
8. **Saved times** do not record which physics set them, so times from different handling would mix.

## What works and should stay
- Left and right behave identically (0 cm mirror error).
- Results do not depend on frame rate (0 m difference from 30 to 240 Hz).
- Cars are still at rest, and the gearbox does not hunt.
- Per-wheel structure, semi-implicit wheel speeds, pedals, tilt filtering and the wheel-and-body pose from 3.2.

## Existing tests that describe forced behaviour
These pass because of the helpers, so they belong to the Legacy and Arcade presets. They will stay, unchanged, for those presets. Rally and Pro get their own requirements.
- "a spun car comes back quickly and still moving"
- "slides grow with speed and steering on sand"
- "a handbrake flick is big but catchable on medium help"
- "full steering bites at speed instead of washing wide"

## Limits of this audit
- The slide-holding driver is a simple controller. A person may do better, so treat it as a comparison and not a skill limit.
- Nothing here measures fun. That needs playtesting on a phone.

## Repeat it
```
node tools/lab/baseline.mjs src/physics.js out.json
node tools/lab/ablate.mjs src/physics.js
node tools/lab/stages.mjs munnar
```
Results: `baseline-3.3.json`, `ablation-3.3.txt`, `stages-3.3.json`.
