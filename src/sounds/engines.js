// Written by tools/build-sounds.mjs: longer recorded stretches, pitch left as recorded.
import titli0 from './titli0.mp3';
import titli1 from './titli1.mp3';
import titli2 from './titli2.mp3';
import titli3 from './titli3.mp3';
import nawab0 from './nawab0.mp3';
import nawab1 from './nawab1.mp3';
import nawab2 from './nawab2.mp3';
import pahadi0 from './pahadi0.mp3';
import pahadi1 from './pahadi1.mp3';
import pahadi2 from './pahadi2.mp3';
import raftaar0 from './raftaar0.mp3';
import raftaar1 from './raftaar1.mp3';
import raftaar2 from './raftaar2.mp3';
import raftaar3 from './raftaar3.mp3';
import garuda0 from './garuda0.mp3';
import garuda1 from './garuda1.mp3';
import garuda2 from './garuda2.mp3';
import titlic from './titlic.mp3';
import nawabc from './nawabc.mp3';
import pahadic from './pahadic.mp3';
import raftaarc from './raftaarc.mp3';
import garudac from './garudac.mp3';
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
