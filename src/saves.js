// Saved progress. Times and drift scores belong to a handling preset. Legacy keeps the original place in the save file,
// so older versions of the game can still read it.
import { DEFAULT } from './handling.js';
export function upgrade(save) {
  save.best ||= {}; save.drift ||= {}; save.books ||= {};
  // Once, when 3.4 is first opened: test builds stored Legacy without the player choosing it. Later choices are kept.
  if (!save.rallyFirst) { if (!save.handling || save.handling === 'legacy') save.handling = DEFAULT; save.rallyFirst = true; }
  for (const b of Object.values(save.best)) b.preset ||= 'legacy';
  return save;
}
export const book = (save, id) => (id === 'legacy' ? save : (save.books[id] ||= { best: {}, drift: {} }));
