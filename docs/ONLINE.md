# Playing with friends (3.5)

Leaderboards, friend groups and racing a friend's ghost. For groups of friends: there is no public list, and nobody sees your times without your group's code.

## How it plays
- **Friends** on the map: pick a nickname, start a group, share its six-letter code or link. No email or password.
- **Friends** on a stage: best times and drift points of the group, for the handling mode in use. **Race** puts that friend's ghost on the road.
- After a finish: your place in the group, and a button to race whoever is just ahead.
- Without a connection, runs wait on the phone and are sent later.

## Choices made
- **Friends only.** A public board would need name moderation, stronger cheat checks and a privacy policy.
- **The server drives every run again** from the recorded steering and pedals, using the game's own code (`src/run.js`). It ignores the time the phone claims. This stops made-up times, but not a program that drives the car.
- **Same maths everywhere.** Browsers round `sin`, `atan2` and `pow` differently, so the driving code uses `src/exact.js`. Safari's engine and Node gave identical results.
- **Legacy 3.3 has no leaderboard**: its code is frozen and uses the browser's own maths.
- **Old best times are not sent.** They have no recording to check.
- **A player lives on one phone.** Clearing the browser's data loses it. The website and the Android app count as two players.

## Files
| File | Job |
|---|---|
| `src/run.js` | The rules of a run, shared by game and server. Holds `RULES`, the leaderboard version |
| `src/packing.js` | Small text forms of runs and ghosts |
| `src/online.js`, `src/friends.js` | Sending and waiting; the screens |
| `server/api.js`, `server/replay.js`, `server/store.js` | The score server, the checker, the database |
| `server/solids.json` | Everything a car can hit. Rebuild with `node tools/build-solids.mjs` after changing scenery |
| `api/play.js` | Vercel's way in |

**After changing how cars drive**, a test fails on purpose. Raise `RULES` in `src/run.js`; leaderboards then start fresh, because old ghosts no longer match.

## Trying it at home
`npm run dev`, then open http://localhost:5178. A pretend score server keeps scores in `dist/scores.json`. Open a second browser or a private window to be the second player.

## Putting it live
Nothing here is live until these are done:
1. In the Vercel project, open **Storage**, choose **Upstash for Redis** in the Marketplace, take the free plan and connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Never put these in the code.
2. Merge this branch into `master` and push.
3. Finish a stage in two browsers and compare.

Pushing the branch alone makes Vercel publish a separate preview site. Without the database the game says the leaderboards are not switched on yet, and everything else works.

## What is stored
Nickname, a random player ID, a scrambled form of the phone's secret, group names and membership, and for each stage the best time, drift points, car and ghost. Internet addresses are used only in scrambled form to limit repeated tries, and forgotten after an hour. **Delete my player and times** removes the player, their groups and scores.
