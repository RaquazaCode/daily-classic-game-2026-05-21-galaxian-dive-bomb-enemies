import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceWithPilot } from '../src/autopilot.js';
import { PLAYER_START_X, createGame, renderGameToText } from '../src/game-core.js';

test('pilot clears the first sector and proves dive-bomb use', () => {
  const game = createGame({ seed: 20260509 });
  let snapshot = game.getState();

  for (let index = 0; index < 320; index += 1) {
    snapshot = advanceWithPilot(game, 100);
    if (snapshot.waveClears >= 1 && snapshot.dualBursts >= 1) {
      break;
    }
  }

  assert.equal(snapshot.mode, 'running');
  assert(snapshot.waveClears >= 1, 'expected the pilot to clear the first sector');
  assert(snapshot.dualBursts >= 1, 'expected the pilot to use the dive-bomb option');
  assert(snapshot.score >= 1400, `expected meaningful scoring, got ${snapshot.score}`);
});

test('pause freezes state and reset restores the title shell', () => {
  const game = createGame({ seed: 20260509 });

  advanceWithPilot(game, 1400);
  const live = game.getState();
  assert.equal(live.mode, 'running');

  game.togglePause();
  const pausedBefore = game.getState();
  game.advance(2200);
  const pausedAfter = game.getState();
  assert.equal(pausedAfter.elapsedMs, pausedBefore.elapsedMs);
  assert.deepEqual(pausedAfter.playerShots, pausedBefore.playerShots);

  game.reset();
  const reset = game.getState();
  assert.equal(reset.mode, 'title');
  assert.equal(reset.score, 0);
  assert.equal(reset.player.x, PLAYER_START_X);
  assert(reset.bestScore >= live.score);
});

test('render_game_to_text includes deterministic automation fields', () => {
  const game = createGame({ seed: 20260509 });
  advanceWithPilot(game, 1600);
  const payload = JSON.parse(renderGameToText(game.getState()));

  assert.equal(typeof payload.weaponMode, 'string');
  assert.equal(typeof payload.dualMeter, 'number');
  assert.equal(typeof payload.enemyCount, 'number');
  assert.equal(typeof payload.accuracy, 'number');
  assert(Array.isArray(payload.recentEvents));
});
