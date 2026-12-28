// Handling presets. Each one names the physics it runs on, so results can never be mixed up.
import * as legacy from './legacy/physics33.js';
import * as current from './physics.js';
export const PRESETS = {
  legacy: { name: 'Legacy 3.3', physics: legacy }, // frozen: never edit src/legacy
  next: { name: '3.4 in progress', physics: current }, // becomes Arcade, Rally and Pro
};
export const DEFAULT = 'legacy';
export const preset = (id) => (PRESETS[id] ? id : DEFAULT);
