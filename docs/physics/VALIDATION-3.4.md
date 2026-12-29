# Validation of 3.4

## In the lab (3.4-rc5)
- 246 tests pass, including linked drifts, collisions, old saves and one test for each stage.
- 495 automatic stage runs (3 handling modes, 5 cars, 3 tunings, 11 stages): all finish, and none spends over 4 seconds off the road.
- Average stage time against 3.3: Arcade 1.11 times, Rally 1.23, Pro 1.28. The 3.3 handling file is unchanged.
- In the browser: three fingers at once, lifting one finger, a cancelled touch, tilt steering, and saves from 3.3.

## On a phone (3.4-rc4, Rally, Garuda)
Each stage drove itself for 20 seconds, without sound or vibration. The display runs at up to 120 Hz; the game drew at 60.

| | Result |
|---|---|
| Average frame rate | 59.8 to 59.9 on all 11 stages |
| 99% of frames within | 16.8 ms |
| Longest frame | 33 ms (Zuluk and Sohra), 17 ms elsewhere |
| Loading a stage | 0.18 to 0.31 s |
| Memory | 83 to 105 MB, highest at the end |
| Battery temperature | 32 to 33 °C |
| Script errors | none in this run |

**Repeated on rc5, with the sound fix:** all 11 stages ran and the run ended with no script errors. Ten stages reported 59.8 to 59.9 frames a second, a longest frame of 33 ms (Noida) and 0.16 to 0.29 s to load. Khardung La's own line is missing from the saved log, so its figures come from rc4 only. Memory was 82 to 102 MB and the battery 30 to 31 °C.

- Home: pauses, and returns to the pause menu at the same moment.
- Back: closes the pause menu, and opens it while driving.
- Screen off, then unlocked: same process, still paused at the same moment, no vibration left running.

## Found and fixed
- **Invalid sound value at the start of a race.** A frame drawn before the car's first physics step had no tyre slip value, so the browser refused the sound change and lost that frame. It depended on timing, and 3.3 had it too. Fixed in rc5; `test/audio.test.js` fails without the fix.
- The app now writes script errors to the developer log with their file and line.
- When the game drives itself, the pedals show the gas, brake and handbrake being used, in percent.

## Not covered
- Long sessions, other phones, and frame rate with sound and vibration on.
- The feel of Rally, which only a playtest can judge.
