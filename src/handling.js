// Handling presets. Each one names the physics it runs on, so results can never be mixed up.
// pace: how much longer a stage takes than in 3.3, measured with the automatic driver; time stamps are scaled by it. drift: the same for drift points.
import * as legacy from './legacy/physics33.js';
import * as current from './physics.js';
export const PRESETS = {
  drift: { name: 'Drift', physics: current, how: current.HANDLING.drift, pace: 1.17, drift: 2, about: 'Start a drift with the handbrake, a brake tap, a lift or a flick. Hold gas to keep it, brake to dive in.' },
  flow: { name: 'Flow', physics: current, how: current.HANDLING.flow, pace: 1.16, drift: 2, about: 'Smooth, easy drifts. Steer in on the gas to slide, then swing into the next bend.' },
  arcade: { name: 'Arcade', physics: current, how: current.HANDLING.arcade, pace: 1.11, about: 'High grip and strong help. Relaxed and forgiving.' },
  rally: { name: 'Rally', physics: current, how: current.HANDLING.rally, pace: 1.23, about: 'The tyres do the work. Slides are yours to start, hold and end.' },
  pro: { name: 'Pro', physics: current, how: current.HANDLING.pro, pace: 1.28, about: 'Real grip and almost no help.' },
  legacy: { name: 'Legacy 3.3', physics: legacy, pace: 1, about: 'The handling from version 3.3, with its own records.' }, // frozen: never edit src/legacy
};
export const DEFAULT = 'rally';
export const preset = (id) => (PRESETS[id] ? id : DEFAULT);
