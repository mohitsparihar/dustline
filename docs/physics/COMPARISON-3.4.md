# Handling before and after: 3.3 against 3.4-rc3

The first tables cover steps 4 and 5 (tyres, steering and help), measured in dev3. Steps 6 and 7 follow below, measured in dev4, then steps 8 and 9, measured in dev6. Measured with `tools/lab` on flat ground, stock tuning. A lab driver is a consistent comparison, not a measure of fun.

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

## Engines, drive, brakes and suspension (steps 6 and 7)

| Rally, stock tuning | Titli | Nawab | Pahadi | Raftaar | Garuda |
|---|---|---|---|---|---|
| 0-100 km/h, 3.3 to 3.4 (s) | 10.3 to 9.8 | 11.9 to 10.5 | 10.0 to 8.5 | 6.5 to 6.4 | 4.6 to 4.3 |
| Landing compression (cm) | 57 to 15 | 51 to 18 | 48 to 22 | 56 to 13 | 52 to 19 |
| Time to settle after a jump (s) | 3.1 to 0.5 | 3.1 to 0.6 | 2.4 to 0.3 | 2.6 to 0.5 | 2.6 to 0.5 |
| Roll on a 20% hill in 5 s, handbrake on (cm) | 23 to 0 | 23 to 0 | 21 to 0 | 24 to 0 | 21 to 0 |

- **Engines:** a torque curve per car, scaled so peak power is exactly the quoted bhp. Pahadi pulls from low revs, Garuda is weak below 40% of its revs and strong above 60%. Each car has its own engine braking and launch revs.
- **Differentials:** front, rear and centre, with preload and separate locking on and off the gas.
- **Gearbox:** no upshifts during a slide. The handbrake releases the rear drive and the centre differential.
- **Suspension:** real travel per car with firm, damped stops, and more damping in rebound than in bump.
- **Hill hold:** the handbrake keeps a parked car still.
- **Raftaar at full rally tuning** is slower to 100 than in 3.3 (5.4 against 4.5 s), because front tyres can no longer use all 265 bhp.

Stage times against 3.3 after these steps: Arcade 1.11, Rally 1.23, Pro 1.28. All 495 runs finished.

## Collisions and camera (steps 8 and 9)

Hitting a 35 cm tree at 72 km/h, 3.3 to Rally:

| Hit | Titli | Pahadi | Garuda |
|---|---|---|---|
| Square on | 10 to 10 km/h | 10 to 8 km/h | 10 to 9 km/h |
| Half the bumper | 24 to 14 km/h, now swings round it | 26 to 11 km/h, now swings round it | 28 to 13 km/h, now swings round it |
| Clipping the corner | 49 to 49 km/h | 57 to 38 km/h | 51 to 35 km/h |

- **Body:** a rectangle with rounded corners, in place of two points. Speed and spin both change, so where you hit matters.
- **Walls:** whichever corners touch are pushed back, with light scraping friction. Only Arcade turns the car along the wall.
- **Energy:** tests confirm that no hit adds energy, except the wall help in Arcade.
- **Ready for damage:** each hit records its strength, place and direction in `lastHit`.
- **Camera:** follows the direction of travel, so the full slide angle shows (3.3 showed 72%). It looks up to 11 degrees into the bend, stays steady in a spin, and moves the same at any frame rate. Legacy keeps the 3.3 camera.

One requirement was corrected while building. It first said a corner clip turns the car toward the tree. A rounded corner is pushed clear, so the test now checks that, and a second test covers hits further in.

## Flow (after the dev6 playtest)

The request: with good inputs, the car should drift smoothly and link one bend into the next. The measurement: smooth left-right-left steering at 76 km/h, easing off the gas at each change. Largest slide in degrees, and share of speed kept.

| Rally, gravel | Titli | Nawab | Pahadi | Raftaar | Garuda |
|---|---|---|---|---|---|
| dev6 | 77, 44% | 72, 46% | 75, 52% | 69, 61% | 70, 67% |
| rc3 | 27, 82% | 26, 81% | 22, 84% | 21, 91% | 30, 98% |

- **Cause:** steering help read the size of a slide but not its speed, so each swing grew. Front-wheel-drive cars also swung too hard when lifting.
- **Fix:** the front wheels now also react to how fast a slide is changing. Quick swings are caught, and slow slides built on purpose are left to the driver. It works only through the steering, scales with the Driving help slider, and adds no hidden turning force.
- **Balance:** a little more rear grip for Titli, Pahadi and Raftaar, a little less for Garuda.
- **Long drifts are kept:** the lab driver still holds gravel slides for at least 2.5 of 4 s in Nawab and Garuda.
- **Vibration:** wheelspin on loose or icy ground is now silent, so tidy drives of all eleven stages are too.

Requirements: `test/flow.test.js`.

## Tests
3.3 behaviour tests now run on the frozen 3.3 physics with their assertions unchanged. The new model has its own requirements in `test/rally.test.js`, `test/drivetrain.test.js`, `test/collision.test.js` and `test/camera.test.js`.

## Known limits
- **Low-speed slides tighten into a spin-like circle.** With 100 bhp, the Nawab loses speed in a long gravel slide on the skidpad.
- **Tarmac slides are short** in every car (0.6 to 1.6 s of 4 s), as grip is high and stock power modest.
- **Collisions are flat:** hits do not lift or roll the car, and trees and rocks are treated as upright posts.
- **Onlookers** beside the road still cannot be hit.
- **Small bumps** are still reduced by a fixed amount per car instead of by the suspension.
- **Drawn suspension** moves less than the physics does on the hardest landings, so wheels stay inside their arches.
- **Drift stamps** use the same targets in every preset and need checking against real scores.
- **Feel on a phone is untested.** Tilt and touch have only been checked through the same input code, not by hand.
