# Handling before and after: 3.3 against 3.4-dev3

Covers steps 4 and 5 of the plan (tyres, steering and help) plus the basic brake fix from step 7. Measured with `tools/lab` on flat ground, stock tuning. A lab driver is a consistent comparison, not a measure of fun.

## Results

| Measure | Legacy 3.3 | Rally | Target | Met |
|---|---|---|---|---|
| Gravel slide held, of 4 s: Nawab / Garuda | 0.4 / 0.4 s | 2.7 / 2.8 s | 2.5 s | Yes |
| Tarmac cornering at 60 km/h, five cars | 1.51 to 1.84 g | 0.96 to 1.15 g | 1.1 to 1.3 g | Partly: Titli, Nawab and Pahadi are lower |
| 0-100 on snow against tarmac | About the same | 1.3 to 1.7 times slower | 1.3 times | Yes, except Pahadi |
| Wheels locked under full braking on tarmac | About 75% of the stop | Under 10% | Below lock-up | Yes |
| Artificial turning in a held gravel slide | 17 to 27% over a flick and slide | Under 5% | Under 5% | Yes |
| Hands-off spin | Fixed in 1 s by a hidden force | Straightens in about 1.6 s | Should not fix itself | No, see below |

- Pahadi takes 9.8 s on tarmac and 10.0 s on snow. It is geared low and has four-wheel drive, so grip rarely limits it.
- In Rally a spin still settles with the wheel released, because the front wheels follow the slide and light spin protection steps in. In Pro no car recovers without the driver.

## Stages
All 495 runs finished: five cars, eleven stages, three tuning levels, three presets. No run spent more than 4 s off the road. Average time against 3.3: Arcade 1.12, Rally 1.24, Pro 1.28. Time stamps are scaled to match.

## What changed

| Area | 3.3 | 3.4 |
|---|---|---|
| Grip | One multiplier of 1.95 | A value for each surface; presets scale by 1.4, 1.06 or 0.96 |
| Tyre curve | One curve in all directions | Separate limits for cornering and for driving or braking, with a wide top and a gentle fall |
| Build-up | Instant | Sideways force builds as the tyre rolls |
| Steering | Asks for cornering force | A wheel angle that shrinks with speed and opens up for countersteer |
| Slide target, yaw correction, straight-line damping | Always on | Removed. Arcade has its own slide catch. Rally has spin protection past about 43 degrees. Pro has none |
| Speed carry | Always on | Arcade only |
| Brakes | Locked at about a quarter of the pedal | Full pedal is near the limit on tarmac, with adjustable lock-up help |
| Power | No help | Adjustable wheelspin help |
| Weight transfer | Scaled to 0.62 and 0.55 | 0.85 and 0.80 |

The Driving help slider scales every kind of help. At None, only the tyres turn the car, in all three presets.

## Tests
3.3 behaviour tests now run on the frozen 3.3 physics with their assertions unchanged. The new model has its own requirements in `test/rally.test.js`.

## Known limits
- **Low-speed slides tighten into a spin-like circle.** With 100 bhp, the Nawab loses speed in a long gravel slide on the skidpad.
- **Tarmac slides are short** in every car (0.6 to 1.6 s of 4 s), as grip is high and stock power modest.
- **Still from 3.3:** engine curves, gears, differentials, suspension travel, hill hold, collisions and camera. These are steps 6 to 9.
- **Drift stamps** use the same targets in every preset and need checking against real scores.
- **Feel on a phone is untested.** Tilt and touch have only been checked through the same input code, not by hand.
