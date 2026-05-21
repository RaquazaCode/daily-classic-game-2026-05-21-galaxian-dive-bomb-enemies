import assert from 'node:assert/strict';
import { advanceWithPilot } from '../src/autopilot.js';
import { createGame, renderGameToText } from '../src/game-core.js';

const game = createGame({ seed: 20260509 });
let snapshot = game.getState();

for (let index = 0; index < 320; index += 1) {
  snapshot = advanceWithPilot(game, 100);
  if (snapshot.waveClears >= 1 && snapshot.dualBursts >= 1) {
    break;
  }
}

assert.equal(snapshot.mode, 'running');
assert(snapshot.waveClears >= 1, 'self-check expected one cleared sector');
assert(snapshot.dualBursts >= 1, 'self-check expected dive-bomb usage');
assert(snapshot.score >= 1400, 'self-check expected score growth');

console.log(renderGameToText(snapshot));
console.log('self-check ok');
