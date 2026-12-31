# Career mode: the plan

Status: all six chapters are built (3.20, on trial on a phone, not live). The career drives **Medium** with the enhanced car.

Built: `src/career.js` holds the chapters, targets and rules, `tools/lab/careergoals.mjs` measures targets, and the screens are in the Career part of `src/main.js`. Progress is kept on the device only for now, and signing out does not clear it.

**The city's gates** (`gate` in `src/career.js`): a road's gate is shut until its chapter opens, then offers its career event, and stays open for free driving once that event has been finished. Four Japan roads have no event and open with 5, 10, 15 and 20 city stars. The map outside the city shows only opened roads and the career events that can be driven now (`onMap` in `src/main.js`). A road with a record in any handling counts as open, so earlier players keep theirs. City stars come from `src/cityplay.js`: eight challenges (three stars each), four speed cameras, and one star for every five of the twenty postcards. Targets there were measured with `tools/lab/cityjobs.mjs`.

## Why
New players meet 31 roads and eight cars at once, and many start in the fastest car on a hard road. The career gives them a path: slow car, easy roads, then a faster car as the reward.

- **Success:** somebody new finishes chapter 1 without help and wants to start chapter 2.
- **It must not:** take away a car anybody can drive today, change times or leaderboards, or block a player on one hard road.

## Decided
- Cars unlock **inside the career only**. Free driving keeps all eight cars. Roads have opened through the career since 3.20.1.

## The chapters
| Chapter | Car | Roads | Finishing it brings |
|---|---|---|---|
| 1. City Start | Titli, 70 hp | Mumbai, East Coast Road, New Delhi, Sam Dunes | Nawab |
| 2. Green Hills | Nawab, 100 hp, rear drive | Munnar, Valparai, Amboli, Noida, Cherrapunji | Pahadi |
| 3. Dust and Mud | Pahadi, 140 hp, 4x4 | Gata Loops, Mandalpatti, Sela Pass, Zoji La | Raftaar, Gajraj |
| 4. Tight and Twisty | Raftaar, 180 hp | Kolkata, Penukonda, Nandi, Kolli Hills | Mayur, Cheetal |
| 5. Japan Tour | Cheetal, 205 hp, rear drive | Old Post Road, Steam Valley, Wayfarer, Crater Rim, Azalea, Seaward | Garuda |
| 6. High Himalaya | Garuda, 300 hp, 4x4 | Kibber, Zuluk, Khardung La, then Copper Leaf Steps as the finale | The last stamp |

27 events of 1.5 to 3.5 minutes. Every event is driven in its chapter's car, because the targets belong to that car.

Chapters 1 to 4 use only roads that are part of the game, so they work without internet. The Japan roads are downloaded, so chapter 5 and the finale need a connection once.

## An event
- Three stars: finish; beat the target time; reach the drift target. On roads with hardly any bends (Mumbai, East Coast Road) the third star is a faster time instead.
- Stars are never lost, and an event can be repeated as often as wanted.
- A chapter opens with 60% of the stars of the one before, so one hard road never blocks anybody.
- Each chapter opens with one short tip and one new skill: steering, drifting, loose ground, tight bends, linking slides, everything together.

## How it drives
- One handling mode for the whole career, so the targets are fair to everybody: **Medium** (Flair until 3.19). Steering, automatic gas and driving help stay the player's own choice.
- Targets belong to a road **and** a car. Today's time stamps are the same for every car, and a learner in the Titli reaches only the first on every road tried, while the Garuda reaches two.
- Targets come from stand-in drivers of three skills (`tools/lab/simple.mjs`, `tools/lab/player.mjs`), in the way the Flair drift targets were made.

## Checked before writing this
A clumsy stand-in with thumb steering finished every road above in its chapter's car, with automatic gas and with their own.

## What it touches
- A new file for the chapters and targets, and one for the rules (stars, what is open), both without screens so they can be tested.
- A Career button on the map, a chapter screen, and stars on the result screen.
- The save: a `career` part with the best stars and results per event. Signed-in players get it on their other devices as one more piece in `src/progress.js` and `server/progress.js`, joined so that the better star count always wins.
- Runs are ordinary Flair runs, so records and leaderboards keep working and the server needs no new checks.

## Other ways considered
- **Lock cars for new players everywhere:** a stronger reward, but friends could not race the same car, and old and new players would have different games.
- **A championship against computer rivals:** exciting, but it needs opponents that drive well on every road. It can be added to the career later.

## Order
1. All chapters on a phone only, to find out whether they are fun.
2. Saving online.
3. Extras: special paint for all the stars.
