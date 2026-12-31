// Handling presets. Each one names the physics it runs on, so results can never be mixed up.
// pace: how much longer a stage takes than in 3.3, measured with the automatic driver; time stamps are scaled by it. drift: the same for drift points.
// goals: a preset's own drift targets per road; roads added later fall back to the shared ones times drift.
import * as legacy from './legacy/physics33.js';
import * as current from './physics.js';
import * as plus from './physics_plus.js';
import { DRIFT_GOALS, FLAIR_GOALS, DRIFT_STAMPS } from './score.js';
export const PRESETS = {
  easy: { name: 'Easy', physics: plus, how: current.HANDLING.easy, pace: 1.11, about: 'Lots of steering and road help. The car stays on the road while you learn it.' },
  medium: { name: 'Medium', physics: plus, how: current.HANDLING.medium, pace: 1.14, drift: 15, goals: DRIFT_GOALS, about: 'Easy to drive, with long drifts. Tap the handbrake in a bend, hold the gas to keep sliding, brake to tighten.' },
  hard: { name: 'Hard', physics: plus, how: current.HANDLING.hard, pace: 1.23, drift: 15, goals: DRIFT_GOALS, about: 'Little help, and the car is free to slide. You start the slide and you hold it.' },
  flair: { name: 'Flair', physics: current, how: current.HANDLING.flair, pace: 1.14, drift: 20, goals: FLAIR_GOALS, about: 'The liveliest car. Turn in, let the tail swing, and ride it out. Lifting off swings it too; gas pulls you straight.' },
  fusion: { name: 'Fusion', physics: current, how: current.HANDLING.fusion, pace: 1.14, drift: 15, goals: DRIFT_GOALS, about: 'Easy to drive, with long drifts. Tap the handbrake in a bend, hold the gas to keep sliding, brake to tighten.' },
  drift: { name: 'Drift', physics: current, how: current.HANDLING.drift, pace: 1.17, drift: 15, goals: DRIFT_GOALS, about: 'Start a drift with the handbrake, a brake tap, a lift or a flick. Hold gas to keep it, brake to dive in.' },
  flow: { name: 'Flow', physics: current, how: current.HANDLING.flow, pace: 1.16, drift: 2, about: 'Smooth, easy drifts. Steer in on the gas to slide, then swing into the next bend.' },
  arcade: { name: 'Arcade', physics: current, how: current.HANDLING.arcade, pace: 1.11, about: 'High grip and strong help. Relaxed and forgiving.' },
  rally: { name: 'Rally', physics: current, how: current.HANDLING.rally, pace: 1.23, about: 'The tyres do the work. Slides are yours to start, hold and end.' },
  pro: { name: 'Pro', physics: current, how: current.HANDLING.pro, pace: 1.28, about: 'Real grip and almost no help.' },
  legacy: { name: 'Legacy 3.3', physics: legacy, pace: 1, about: 'The handling from version 3.3, with its own records.' }, // frozen: never edit src/legacy
};
export const goalsFor = (id, p) => { const P = PRESETS[p]; return (P.goals && P.goals[id.split('~')[0]]) || DRIFT_STAMPS[id].map((n) => n * (P.drift || 1)); };
export const wonOf = (id, p, points) => goalsFor(id, p).filter((n) => points >= n).length;
export const DEFAULT = 'rally', MAIN = ['easy', 'medium', 'hard']; // MAIN: the three everybody is offered; the rest are earlier styles, kept with their records
export const preset = (id) => (PRESETS[id] ? id : DEFAULT);
