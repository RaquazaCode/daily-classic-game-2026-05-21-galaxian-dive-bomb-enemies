import { FIXED_STEP_MS } from './game-core.js';

function chooseTarget(state) {
  if (!state.enemies.length) {
    return null;
  }

  return [...state.enemies].sort((left, right) => {
    const leftDivePriority = left.status === 'diving' ? 0 : 1;
    const rightDivePriority = right.status === 'diving' ? 0 : 1;
    if (leftDivePriority !== rightDivePriority) {
      return leftDivePriority - rightDivePriority;
    }

    if (left.y !== right.y) {
      return right.y - left.y;
    }

    return Math.abs(left.x - state.player.x) - Math.abs(right.x - state.player.x);
  })[0];
}

function countThreatsNearPlayer(state) {
  return state.enemies.filter((enemy) => Math.abs(enemy.x - state.player.x) < 72).length;
}

function pilotTick(game) {
  const state = game.getState();

  if (state.mode === 'title') {
    game.start();
    return;
  }

  if (state.mode === 'paused') {
    game.togglePause();
    return;
  }

  if (state.mode === 'gameover' || state.mode === 'victory') {
    game.start();
    return;
  }

  if (state.player.respawnMs > 0) {
    return;
  }

  if (state.nextWaveMs > 0) {
    return;
  }

  const target = chooseTarget(state);
  if (!target) {
    return;
  }

  const nearbyThreats = countThreatsNearPlayer(state);
  if (state.weaponMode === 'single' && state.dualMeter >= 30 && (nearbyThreats >= 2 || state.enemyCount >= 10)) {
    game.toggleWeapon();
  }
  if (state.weaponMode === 'dual' && state.dualMeter < 12 && nearbyThreats <= 1) {
    game.toggleWeapon();
  }

  const delta = target.x - state.player.x;
  if (delta < -16) {
    game.input('left');
    return;
  }
  if (delta > 16) {
    game.input('right');
    return;
  }

  if (state.fireCooldownMs <= 0) {
    game.fire();
  }
}

export function advanceWithPilot(game, ms = FIXED_STEP_MS) {
  let remaining = Math.max(0, ms);

  while (remaining > 0) {
    const step = Math.min(FIXED_STEP_MS, remaining);
    pilotTick(game);
    game.advance(step);
    remaining -= step;
  }

  return game.getState();
}
