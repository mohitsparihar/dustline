// Written by tools/build-sounds.mjs: longer recorded stretches, pitch left as recorded.
import titli0 from './titli0.wav';
import titli1 from './titli1.wav';
import titli2 from './titli2.wav';
import titli3 from './titli3.wav';
import nawab0 from './nawab0.wav';
import nawab1 from './nawab1.wav';
import nawab2 from './nawab2.wav';
import pahadi0 from './pahadi0.wav';
import pahadi1 from './pahadi1.wav';
import pahadi2 from './pahadi2.wav';
import raftaar0 from './raftaar0.wav';
import raftaar1 from './raftaar1.wav';
import raftaar2 from './raftaar2.wav';
import raftaar3 from './raftaar3.wav';
import garuda0 from './garuda0.wav';
import garuda1 from './garuda1.wav';
import garuda2 from './garuda2.wav';
import titlic from './titlic.wav';
import nawabc from './nawabc.wav';
import pahadic from './pahadic.wav';
import raftaarc from './raftaarc.wav';
import garudac from './garudac.wav';
export const ENGINES = {
  titli: [[820, titli0], [2420, titli1], [4200, titli2], [5300, titli3]],
  nawab: [[1430, nawab0], [2300, nawab1], [2750, nawab2]],
  pahadi: [[740, pahadi0], [1350, pahadi1], [1650, pahadi2]],
  raftaar: [[2100, raftaar0], [4000, raftaar1], [5000, raftaar2], [5600, raftaar3]],
  garuda: [[830, garuda0], [2800, garuda1], [3700, garuda2]],
};
export const COAST = {
  titli: [3600, titlic],
  nawab: [1500, nawabc],
  pahadi: [1100, pahadic],
  raftaar: [2800, raftaarc],
  garuda: [1600, garudac],
};
