// Written by tools/build-sounds.mjs: steady recorded holds, pitch left as recorded.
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
import titlis from './titlis.mp3';
export const ENGINES = {
  titli: [[790, titli0], [2490, titli1], [4030, titli2], [6320, titli3]],
  nawab: [[800, nawab0], [1430, nawab1], [2790, nawab2]],
  pahadi: [[730, pahadi0], [1520, pahadi1], [2740, pahadi2]],
  raftaar: [[960, raftaar0], [2000, raftaar1], [4710, raftaar2], [5780, raftaar3]],
  garuda: [[730, garuda0], [2910, garuda1], [3750, garuda2]],
};
export const COAST = {
  titli: [3600, titlic],
  nawab: [1500, nawabc],
  pahadi: [1100, pahadic],
  raftaar: [1400, raftaarc],
  garuda: [2100, garudac],
};
export const SHIFT = {
  titli: [3600, titlis],
};
