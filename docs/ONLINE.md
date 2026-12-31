# Playing with friends (3.5)

Leaderboards, friend groups and racing a friend's ghost. For groups of friends: there is no public list, and nobody sees your times without your group's code.

## How it plays
- **Friends** on the map: pick a nickname, start a group, share its six-letter code or link. No email or password.
- **Friends** on a stage: best times and drift points of the group, for the handling mode in use. **Race** puts that friend's ghost on the road.
- After a finish: your place in the group, and a button to race whoever is just ahead.
- Without a connection, runs wait on the phone and are sent later.

## Choices made
- **Friends only.** A public board would need name moderation, stronger cheat checks and a privacy policy.
- **The server drives every run again** from the recorded steering and pedals, using the game's own code (`src/run.js`). It ignores the time the phone claims. This stops made-up times, but not a program that drives the car. Classic handling uses the current car. Enhanced handling uses its own car, and its boards are named with a `+`, such as `fusion+`.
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
| `server/api.js`, `server/replay.js`, `server/store.js` | The score server, the checker, talking to the database |
| `server/supabase.sql` | The Supabase tables and the only functions that may touch them |
| `server/solids.json` | Everything a car can hit. Rebuild with `node tools/build-solids.mjs` after changing scenery |
| `api/play.js` | Vercel's way in |

After changing `server/supabase.sql`, run the whole file again in Supabase's SQL Editor **before** pushing. It keeps all scores.

**After changing how cars drive**, a test fails on purpose. Raise `RULES` in `src/run.js`; leaderboards then start fresh, because old ghosts no longer match.

## Trying it at home
`npm run dev`, then open http://localhost:5178. A pretend score server keeps scores in `dist/scores.json`. Open a second browser or a private window to be the second player.

## How it was put live
Done on 29 December 2026. The same steps set up a fresh copy:
1. Make a free Supabase project in **Mumbai (ap-south-1)**. The score server also runs in Mumbai (`regions` in `vercel.json`), so the two are close together.
2. In Supabase, open **SQL Editor**, paste all of `server/supabase.sql` and press **Run**.
3. In Supabase, open **Settings > API Keys**. Copy a **secret** key (it starts with `sb_secret_`), not the publishable one.
4. In the Vercel project, open **Settings > Environment Variables** and add `SUPABASE_URL` (the project's address, `https://….supabase.co`) and `SUPABASE_SECRET_KEY`. Never put the secret key in the code or a chat.
5. Push to `master`.
6. Finish a stage in two browsers and compare.

Pushing any other branch makes Vercel publish a separate preview site, which uses the same database. Without the database the game says the leaderboards are not switched on yet, and everything else works.

**Pausing:** Supabase pauses a free project after about a week with little use, and sends a warning email first. While it is paused the game says there is no connection, and runs wait on each phone. Open the Supabase dashboard and restore the project to bring everything back.

## What is stored
Nickname, a random player ID, a scrambled form of the phone's secret, group names and membership, and for each stage the best time, drift points, car and ghost. Internet addresses are used only in scrambled form to limit repeated tries, and cleared once they are over an hour old and somebody else plays. **Delete my player and times** removes the player, their groups and scores.

## Signing in with Google

Optional. It lets a player keep best times, ghosts, drift points and the garage online and carry on with them on another device.

- **Switch it on:** make an OAuth client of the type "Web application" in Google Cloud, with `https://dustline-three.vercel.app` as an authorised JavaScript origin. Put its client ID in Vercel as `GOOGLE_CLIENT_ID`. The ID is public; the client secret is not used and should not be stored anywhere. Until the ID is there, the game says that signing in is not switched on.
- **Database:** run `server/supabase.sql` again before publishing. It only adds to what is there.
- **How it works:** Google gives the page a signed note. `server/google.js` checks the signature, the site, the time and that the note was made for this page. The account number is scrambled at once; the name, email and picture in the note are never stored.
- **Staying signed in:** every device gets its own long random key. Signing out cancels that key only.
- **Progress:** `src/progress.js` splits a save into pieces. Each has a rank, and only a higher rank replaces a piece, so two devices cannot undo each other. Saved progress is private and never counts for leaderboards, which only take runs the server has driven again.
- **A nickname player** already on the device joins the account: the better times win and the groups come along.
- **The Android app** opens the phone's browser, because Google does not allow signing in inside an app's own page. The browser goes back to the app with a ticket that works once, for ten minutes, and only together with a secret word that never left the app.
- **Trying it at home:** `PORT=5190 node build.mjs --serve --fake-google` uses a pretend Google from `tools/lab/fake-google.mjs`.
- **Privacy page:** `src/web/privacy.html`.
- **Names:** after the first sign-in the player picks a name. No two players can have the same one; capitals, spaces and the marks `. _ ' -` do not count as a difference. Google's own name is never copied.
