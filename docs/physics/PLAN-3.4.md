# Dustline 3.4 plan

**Aim:** driving that is enjoyable in itself, predictable, expressive and worth mastering. The tyres should do the work, and any help should be visible and adjustable.

**Rules:** all work stays on `physics-3.4`. 3.3 remains playable and tagged `v3.3-baseline`. No existing test is weakened. Each step is test first, then code, then lab comparison, then your playtest.

## Presets
One physics core with four sets of numbers, chosen in Settings.

| Preset | Grip | Help | For |
|---|---|---|---|
| Legacy | As 3.3 | As 3.3 | Players who prefer the earlier handling |
| Arcade | High | Strong, including optional speed carry | Relaxed play |
| Rally | Moderate | Countersteer help and light spin protection, no pushing | Default since 3.4 |
| Pro | Near real | Off, or as low as you set | Full control |

## Steps

| # | Step | Done when |
|---|---|---|
| 1 | **Smooth drawing.** Draw in-between positions on 90 and 120 Hz screens | Movement on every frame, physics results unchanged |
| 2 | **Safety net.** Freeze 3.3 as Legacy, add preset switch, tag saved times by preset | Legacy matches the 3.3 baseline exactly, old saves load |
| 3 | **Playground.** Skidpad, slalom, straight, hairpin, S-bends, mixed surfaces, jump, hills, with live telemetry | Opens from developer settings on the phone |
| 4 | **Tyres and grip.** Separate sideways and lengthways curves, a wide forgiving peak, grip set per surface instead of one multiplier | Snow, gravel, mud, sand and tarmac clearly differ in all lab runs |
| 5 | **Steering and help.** Real wheel angle by speed, countersteer help as a slider, yaw correction out of Rally and Pro | A driver holds a gravel slide for 2.5 of 3 s in rear- and four-wheel drive |
| 6 | **Engine and drive.** Torque curve per car, front, rear and centre differentials, proper launch and engine braking | Lift-off turns front-drive cars in, throttle steers rear-drive cars, four-wheel drive pulls and still slides |
| 7 | **Brakes, handbrake, suspension.** Pressure below lock-up, optional ABS, bump stops, hill hold | Landings stay within travel and settle in 1 s, parked cars stay put |
| 8 | **Collisions.** Spin from off-centre hits, scraping friction, no automatic turning in Rally and Pro | A glancing hit keeps most speed and a square hit stops the car |
| 9 | **Camera.** Look further into the bend and show the full slide angle | You can read a slide without effort |
| 10 | **Validation.** Every car, stage, tuning level and preset, plus phone frame times, touch, pause and resume | All pass, then your playtest decides the default |

Steps 1 to 3 do not change the handling. You get the first test APK after step 3, and a new one after each of steps 5, 7 and 9.

## Progress
- **Steps 1 to 3: done in 3.4-dev1, waiting for a phone test.** Handling is unchanged. Tests compare Legacy with the whole 3.3 baseline.
- **Steps 4 and 5: done in 3.4-dev3, waiting for a playtest.** Arcade, Rally and Pro can be chosen under Settings > Driving. Legacy stays the default until Rally is approved. Results: `COMPARISON-3.4.md`.
- **Steps 6 and 7: done in 3.4-dev4, waiting for a playtest.** Rally was approved to continue on 28 December 2026 but is not the default yet.
- **Steps 8 and 9: done in 3.4-dev6, waiting for a playtest.** Steps 6 and 7 were approved.
- **Flow, added after playtesting dev6:** good inputs must give smooth, linked drifts. Done in 3.4-rc3, waiting for a playtest.
- **Step 10: done, on rc4 and again on rc5.** Results are in `VALIDATION-3.4.md`.
- **Release: Rally approved as the default on 29 December 2026.** Saves from 3.3 and from the test builds switch to Rally once; their records stay under Legacy.
- **Brought forward from step 7:** brake pressure and lock-up help, because lower grip needed it.
- **Playground:** Settings > Picture and sound > Developer tools, then the Developer tab.
- **To check on a phone:** the frame rate and "frames with no movement" in the telemetry panel.

## Targets for Rally
Starting values, to be adjusted by playtesting.

| Measure | 3.3 | Target |
|---|---|---|
| Cornering on tarmac | 1.67 g | 1.1 to 1.3 g |
| 0-100, snow against tarmac | 1.01 times | At least 1.3 times |
| Held slide on gravel | 0.5 s | At least 2.5 of 3 s in rear- and four-wheel drive |
| Hands-off spin | Fixes itself in 1 s | Does not fix itself; steering and gas recover it within 3 s |
| Artificial turning effort | 14 to 33% | Under 5% with help at its lowest |
| Landing compression | 48 to 57 cm | Within suspension travel |

## Risks
- **Lower grip means slower corners.** You asked for more speed in 2.3 to 2.5, so Rally must feel fast in another way: longer slides, later braking, clearer weight shift. If it does not, grip goes back up.
- **Harder at first.** Arcade stays close to what you liked in 2.6 and 2.7.
- **The automatic driver** relies on high grip and must learn each preset. That must not hide a car that is too hard to drive.
- **Time and drift targets** need new values for each preset.

## Ready for later, not built now
- Car setup becomes plain data (tyres, springs, differentials, gears), ready for a tuning garage.
- Physics takes only inputs and a ground function, ready for AI rivals and exact replays.
- Collisions report strength and place, ready for damage.
- Results carry preset, car and tuning, ready for championships.
