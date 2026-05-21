export const WORLD_WIDTH = 920;
export const WORLD_HEIGHT = 720;
export const FIXED_STEP_MS = 50;
export const PLAYER_START_X = WORLD_WIDTH / 2;
export const PLAYER_Y = WORLD_HEIGHT - 84;
export const PLAYER_MOVE_STEP = 46;

const PLAYER_WIDTH = 68;
const PLAYER_HEIGHT = 34;
const MAX_LIVES = 3;
const MAX_DUAL_METER = 100;
const DUAL_COST = 26;
const DUAL_RECHARGE_PER_SECOND = 12;
const DUAL_KILL_RECHARGE = 8;
const SINGLE_COOLDOWN_MS = 180;
const DUAL_COOLDOWN_MS = 280;
const PLAYER_BULLET_SPEED = 620;
const ENEMY_BULLET_SPEED = 300;
const ENEMY_BULLET_DRIFT = 80;
const PLAYER_RESPAWN_MS = 900;
const NEXT_WAVE_DELAY_MS = 1200;
const TOTAL_WAVES = 4;
const SLOT_GAP_X = 86;
const SLOT_GAP_Y = 66;
const FORMATION_STEP_X = 28;
const FORMATION_STEP_Y = 26;
const REJOIN_SPEED = 280;
const ENEMY_HALF_W = 22;
const ENEMY_HALF_H = 18;
const PLAYER_HALF_W = PLAYER_WIDTH / 2;
const PLAYER_HALF_H = PLAYER_HEIGHT / 2;
const FORMATION_LEFT_BOUND = 76;
const FORMATION_RIGHT_BOUND = WORLD_WIDTH - 76;

const ROW_POINTS = [180, 140, 110, 80];
const ENEMY_COLORS = ['#f94144', '#f9c74f', '#43aa8b', '#577590'];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return Math.abs(Math.trunc(seed)) || 1;
  }

  const text = String(seed ?? 'galaxian');
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

function nextRandom(state) {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

function pushEvent(state, message) {
  state.recentEvents.push(message);
  if (state.recentEvents.length > 9) {
    state.recentEvents.shift();
  }
}

function syncBestScore(state) {
  state.bestScore = Math.max(state.bestScore, state.score);
}

function awardScore(state, points, message) {
  state.score += points;
  syncBestScore(state);
  if (message) {
    pushEvent(state, `${message} +${points}.`);
  }
}

function computeAccuracy(state) {
  return state.shotsFired > 0 ? round(state.hits / state.shotsFired) : 1;
}

function createFreshState(seed, sessionBestScore = 0) {
  return {
    seed,
    rngState: normalizeSeed(seed),
    mode: 'title',
    elapsedMs: 0,
    score: 0,
    bestScore: sessionBestScore,
    waveNumber: 0,
    waveClears: 0,
    totalEnemiesDefeated: 0,
    shotsFired: 0,
    hits: 0,
    combo: 0,
    maxCombo: 0,
    lives: MAX_LIVES,
    weaponMode: 'single',
    dualMeter: MAX_DUAL_METER,
    dualBursts: 0,
    fireCooldownMs: 0,
    formationOriginX: 180,
    formationOriginY: 118,
    formationDirection: 1,
    formationTimerMs: 0,
    formationDescents: 0,
    nextDiveMs: 0,
    nextEnemyShotMs: 0,
    nextWaveMs: 0,
    waveEnemyCount: 0,
    lastWaveBonus: 0,
    statusLine: 'Press Start or Enter to launch the squadron.',
    player: {
      x: PLAYER_START_X,
      y: PLAYER_Y,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
      respawnMs: 0,
    },
    enemies: [],
    playerShots: [],
    enemyShots: [],
    recentEvents: [
      'Enter starts the run.',
      'Arrow keys or A/D strafe the ship.',
      'Space fires. X toggles the dive-bomb option. P pauses and R resets.',
    ],
  };
}

function getSlotPosition(state, enemy) {
  return {
    x: state.formationOriginX + enemy.slotCol * SLOT_GAP_X,
    y: state.formationOriginY + enemy.slotRow * SLOT_GAP_Y,
  };
}

function syncFormationEnemyPositions(state) {
  for (const enemy of state.enemies) {
    if (enemy.status !== 'formation') {
      continue;
    }

    const target = getSlotPosition(state, enemy);
    enemy.x = target.x;
    enemy.y = target.y;
  }
}

function buildWaveEnemies(state) {
  let rowPatterns;
  if (state.waveNumber === 1) {
    rowPatterns = [[1, 2, 3, 4], [1, 2, 3, 4], [0, 2, 3, 5], []];
  } else if (state.waveNumber === 2) {
    rowPatterns = [[1, 2, 3, 4], [0, 1, 4, 5], [0, 1, 4, 5], [1, 2, 3, 4]];
  } else {
    rowPatterns = [[0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [1, 2, 3, 4]];
  }
  const enemies = [];

  rowPatterns.forEach((columns, row) => {
    columns.forEach((slotCol, columnIndex) => {
      const enemy = {
        id: `${state.waveNumber}-${row}-${slotCol}`,
        slotRow: row,
        slotCol,
        x: 0,
        y: 0,
        status: 'formation',
        points: ROW_POINTS[row],
        color: ENEMY_COLORS[row],
        diveOriginX: 0,
        diveOriginY: 0,
        diveElapsedMs: 0,
        diveSpeed: 0,
        diveDrift: 0,
        diveAmplitude: 0,
        firedDuringDive: false,
        indexKey: columnIndex,
      };

      const slot = getSlotPosition(state, enemy);
      enemy.x = slot.x;
      enemy.y = slot.y;
      enemies.push(enemy);
    });
  });

  return enemies;
}

function computeFormationInterval(state) {
  const defeatedThisWave = state.waveEnemyCount - state.enemies.length;
  return Math.max(210, 580 - (state.waveNumber - 1) * 42 - defeatedThisWave * 6);
}

function computeDiveInterval(state) {
  return Math.max(650, 1500 - (state.waveNumber - 1) * 120);
}

function computeEnemyShotInterval(state) {
  return Math.max(460, 1050 - (state.waveNumber - 1) * 90);
}

function triggerVictory(state) {
  syncBestScore(state);
  state.mode = 'victory';
  state.nextWaveMs = 0;
  state.playerShots = [];
  state.enemyShots = [];
  state.statusLine = 'All four sectors cleared. Press Enter to fly again.';
  pushEvent(state, 'Victory. The dive-bomb squadron held the line.');
}

function spawnWave(state) {
  state.waveNumber += 1;
  state.lastWaveBonus = 0;
  state.combo = 0;
  state.fireCooldownMs = 0;
  state.nextWaveMs = 0;
  state.playerShots = [];
  state.enemyShots = [];
  state.formationOriginX = 180 + ((state.waveNumber + 1) % 2) * 18;
  state.formationOriginY = 118 + (state.waveNumber - 1) * 10;
  state.formationDirection = state.waveNumber % 2 === 0 ? -1 : 1;
  state.formationTimerMs = 0;
  state.nextDiveMs = computeDiveInterval(state);
  state.nextEnemyShotMs = computeEnemyShotInterval(state);
  state.enemies = buildWaveEnemies(state);
  state.waveEnemyCount = state.enemies.length;
  syncFormationEnemyPositions(state);
  state.statusLine = `Sector ${state.waveNumber}/${TOTAL_WAVES} deployed. Toggle X for dive-bomb.`;
  pushEvent(
    state,
    `Sector ${state.waveNumber} launched with ${state.waveEnemyCount} bugs and full dual reserves.`
  );
}

function hitEnemy(shot, enemy) {
  const horizontalTolerance = shot.mode === 'dual' ? ENEMY_HALF_W + 12 : ENEMY_HALF_W + 6;
  return (
    Math.abs(shot.x - enemy.x) <= horizontalTolerance &&
    Math.abs(shot.y - enemy.y) <= ENEMY_HALF_H + 8
  );
}

function hitPlayer(projectile, player) {
  return (
    Math.abs(projectile.x - player.x) <= PLAYER_HALF_W &&
    Math.abs(projectile.y - player.y) <= PLAYER_HALF_H
  );
}

function loseLife(state, reason) {
  if (state.player.respawnMs > 0 || state.mode !== 'running') {
    return;
  }

  state.lives -= 1;
  state.combo = 0;
  state.player.x = PLAYER_START_X;
  state.playerShots = [];
  state.enemyShots = [];
  state.fireCooldownMs = 0;

  if (state.lives <= 0) {
    syncBestScore(state);
    state.mode = 'gameover';
    state.statusLine = 'Last ship lost. Press Enter to restart the sortie.';
    pushEvent(state, `${reason}. Final ship destroyed.`);
    return;
  }

  state.player.respawnMs = PLAYER_RESPAWN_MS;
  state.statusLine = `Ship hit. ${state.lives} reserve ${state.lives === 1 ? 'ship' : 'ships'} left.`;
  pushEvent(state, `${reason}. Respawn shield engaged.`);
}

function resolveWave(state) {
  if (state.enemies.length > 0 || state.mode !== 'running') {
    return;
  }

  state.waveClears += 1;
  const bonus = 240 + state.waveNumber * 80 + state.lives * 50 + Math.round(state.dualMeter);
  state.lastWaveBonus = bonus;
  awardScore(state, bonus, `Sector ${state.waveNumber} clear bonus`);
  state.statusLine = `Sector ${state.waveNumber} cleared. Formation reloading.`;

  if (state.waveNumber >= TOTAL_WAVES) {
    triggerVictory(state);
    return;
  }

  state.nextWaveMs = NEXT_WAVE_DELAY_MS;
}

function defeatEnemy(state, enemyIndex, shotMode) {
  const [enemy] = state.enemies.splice(enemyIndex, 1);
  const points = enemy.points + (enemy.status === 'diving' ? 60 : 0) + (shotMode === 'dual' ? 12 : 0);

  state.totalEnemiesDefeated += 1;
  state.hits += 1;
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.dualMeter = clamp(state.dualMeter + DUAL_KILL_RECHARGE, 0, MAX_DUAL_METER);

  awardScore(
    state,
    points,
    enemy.status === 'diving' ? `Dive pickup ${enemy.id}` : `Formation bug ${enemy.id}`
  );

  if (enemy.status === 'diving') {
    state.statusLine = 'Dive broken. Formation pressure eased for a beat.';
  } else if (state.combo >= 3) {
    state.statusLine = `Combo ${state.combo}. Keep the formation collapsing.`;
  } else {
    state.statusLine = `${state.enemies.length} invaders remain in the sector.`;
  }

  resolveWave(state);
}

function createPlayerShot(state, x, mode) {
  state.playerShots.push({
    x,
    y: state.player.y - 22,
    vy: PLAYER_BULLET_SPEED,
    mode,
  });
}

function fireEnemyShot(state, enemy, fromDive = false) {
  state.enemyShots.push({
    x: enemy.x,
    y: enemy.y + 18,
    vy: ENEMY_BULLET_SPEED + state.waveNumber * 22,
    vx: fromDive ? clamp((state.player.x - enemy.x) * 0.35, -ENEMY_BULLET_DRIFT, ENEMY_BULLET_DRIFT) : 0,
  });
}

function startDive(state) {
  const formationEnemies = state.enemies.filter((enemy) => enemy.status === 'formation');
  if (formationEnemies.length < 3) {
    return;
  }

  const candidatesByColumn = new Map();
  for (const enemy of formationEnemies) {
    const existing = candidatesByColumn.get(enemy.slotCol);
    if (!existing || enemy.slotRow < existing.slotRow) {
      candidatesByColumn.set(enemy.slotCol, enemy);
    }
  }

  const candidates = [...candidatesByColumn.values()];
  const enemy = candidates[Math.floor(nextRandom(state) * candidates.length)];
  enemy.status = 'diving';
  enemy.diveOriginX = enemy.x;
  enemy.diveOriginY = enemy.y;
  enemy.diveElapsedMs = 0;
  enemy.diveSpeed = 220 + state.waveNumber * 18 + enemy.slotRow * 8;
  enemy.diveAmplitude = 44 + nextRandom(state) * 18;
  enemy.diveDrift = (state.player.x - enemy.x) * 0.58 + (nextRandom(state) - 0.5) * 120;
  enemy.firedDuringDive = false;

  state.statusLine = `Diver incoming from lane ${enemy.slotCol + 1}.`;
  pushEvent(state, `Diver ${enemy.id} broke formation.`);
}

function fireFormationShot(state) {
  const candidatesByColumn = new Map();
  for (const enemy of state.enemies) {
    if (enemy.status !== 'formation') {
      continue;
    }

    const existing = candidatesByColumn.get(enemy.slotCol);
    if (!existing || enemy.slotRow > existing.slotRow) {
      candidatesByColumn.set(enemy.slotCol, enemy);
    }
  }

  const diveCandidates = state.enemies.filter(
    (enemy) => enemy.status === 'diving' && enemy.y < state.player.y - 96
  );
  const candidates = [...candidatesByColumn.values(), ...diveCandidates];
  if (candidates.length === 0) {
    return;
  }

  const enemy = candidates[Math.floor(nextRandom(state) * candidates.length)];
  fireEnemyShot(state, enemy, enemy.status === 'diving');
}

function updateFormationMovement(state, dt) {
  const formationEnemies = state.enemies.filter((enemy) => enemy.status === 'formation');
  if (formationEnemies.length === 0) {
    return;
  }

  state.formationTimerMs += dt;
  const interval = computeFormationInterval(state);
  while (state.formationTimerMs >= interval) {
    state.formationTimerMs -= interval;

    const minCol = Math.min(...formationEnemies.map((enemy) => enemy.slotCol));
    const maxCol = Math.max(...formationEnemies.map((enemy) => enemy.slotCol));
    const nextOriginX = state.formationOriginX + state.formationDirection * FORMATION_STEP_X;
    const nextLeft = nextOriginX + minCol * SLOT_GAP_X - ENEMY_HALF_W;
    const nextRight = nextOriginX + maxCol * SLOT_GAP_X + ENEMY_HALF_W;

    if (nextLeft < FORMATION_LEFT_BOUND || nextRight > FORMATION_RIGHT_BOUND) {
      state.formationDirection *= -1;
      state.formationOriginY += FORMATION_STEP_Y;
      state.formationDescents += 1;
    } else {
      state.formationOriginX = nextOriginX;
    }

    syncFormationEnemyPositions(state);
  }

  if (
    formationEnemies.some((enemy) => enemy.y > state.player.y - 116) &&
    state.player.respawnMs <= 0
  ) {
    loseLife(state, 'Formation breach');
  }
}

function updateEnemies(state, dt) {
  updateFormationMovement(state, dt);

  for (const enemy of state.enemies) {
    if (enemy.status === 'diving') {
      enemy.diveElapsedMs += dt;
      const seconds = enemy.diveElapsedMs / 1000;
      enemy.x = enemy.diveOriginX + enemy.diveDrift * seconds + Math.sin(seconds * 8) * enemy.diveAmplitude;
      enemy.y = enemy.diveOriginY + enemy.diveSpeed * seconds;

      if (!enemy.firedDuringDive && seconds > 0.85) {
        fireEnemyShot(state, enemy, true);
        enemy.firedDuringDive = true;
      }

      if (enemy.y > WORLD_HEIGHT + 60) {
        enemy.status = 'rejoining';
        enemy.x = clamp(enemy.x, 80, WORLD_WIDTH - 80);
        enemy.y = -40;
      }
      continue;
    }

    if (enemy.status === 'rejoining') {
      const target = getSlotPosition(state, enemy);
      const dx = target.x - enemy.x;
      const dy = target.y - enemy.y;
      const distance = Math.hypot(dx, dy);
      const step = (REJOIN_SPEED * dt) / 1000;

      if (distance <= step) {
        enemy.status = 'formation';
        enemy.x = target.x;
        enemy.y = target.y;
      } else {
        enemy.x += (dx / distance) * step;
        enemy.y += (dy / distance) * step;
      }
    }
  }
}

function updatePlayerShots(state, dt) {
  for (let shotIndex = state.playerShots.length - 1; shotIndex >= 0; shotIndex -= 1) {
    const shot = state.playerShots[shotIndex];
    shot.y -= (shot.vy * dt) / 1000;
    if (shot.y < -30) {
      state.playerShots.splice(shotIndex, 1);
      continue;
    }

    let collision = false;
    for (let enemyIndex = state.enemies.length - 1; enemyIndex >= 0; enemyIndex -= 1) {
      const enemy = state.enemies[enemyIndex];
      if (!hitEnemy(shot, enemy)) {
        continue;
      }

      collision = true;
      state.playerShots.splice(shotIndex, 1);
      defeatEnemy(state, enemyIndex, shot.mode);
      break;
    }

    if (collision) {
      continue;
    }
  }
}

function updateEnemyShots(state, dt) {
  for (let shotIndex = state.enemyShots.length - 1; shotIndex >= 0; shotIndex -= 1) {
    const shot = state.enemyShots[shotIndex];
    shot.x += (shot.vx * dt) / 1000;
    shot.y += (shot.vy * dt) / 1000;

    if (shot.y > WORLD_HEIGHT + 30 || shot.x < -40 || shot.x > WORLD_WIDTH + 40) {
      state.enemyShots.splice(shotIndex, 1);
      continue;
    }

    if (state.player.respawnMs > 0) {
      continue;
    }

    if (hitPlayer(shot, state.player)) {
      state.enemyShots.splice(shotIndex, 1);
      loseLife(state, 'Enemy volley connected');
      return;
    }
  }
}

function updateDiveCollisions(state) {
  if (state.player.respawnMs > 0) {
    return;
  }

  for (const enemy of state.enemies) {
    if (enemy.status !== 'diving') {
      continue;
    }

    if (hitPlayer(enemy, state.player)) {
      loseLife(state, 'Dive collision');
      return;
    }
  }
}

function advanceRunningState(state, dt) {
  state.elapsedMs += dt;
  state.fireCooldownMs = Math.max(0, state.fireCooldownMs - dt);
  state.player.respawnMs = Math.max(0, state.player.respawnMs - dt);
  state.dualMeter = clamp(state.dualMeter + (dt / 1000) * DUAL_RECHARGE_PER_SECOND, 0, MAX_DUAL_METER);

  if (state.nextWaveMs > 0) {
    state.nextWaveMs = Math.max(0, state.nextWaveMs - dt);
    if (state.nextWaveMs === 0) {
      spawnWave(state);
    }
    return;
  }

  if (state.enemies.length === 0) {
    return;
  }

  state.nextDiveMs -= dt;
  if (state.nextDiveMs <= 0) {
    startDive(state);
    state.nextDiveMs = computeDiveInterval(state) + nextRandom(state) * 260;
  }

  state.nextEnemyShotMs -= dt;
  if (state.nextEnemyShotMs <= 0) {
    fireFormationShot(state);
    state.nextEnemyShotMs = computeEnemyShotInterval(state) + nextRandom(state) * 180;
  }

  updateEnemies(state, dt);
  updatePlayerShots(state, dt);
  updateEnemyShots(state, dt);
  updateDiveCollisions(state);
}

export function cloneState(state) {
  return {
    seed: state.seed,
    rngState: state.rngState,
    mode: state.mode,
    elapsedMs: round(state.elapsedMs),
    score: state.score,
    bestScore: state.bestScore,
    waveNumber: state.waveNumber,
    waveClears: state.waveClears,
    totalEnemiesDefeated: state.totalEnemiesDefeated,
    lives: state.lives,
    weaponMode: state.weaponMode,
    dualMeter: round(state.dualMeter),
    dualBursts: state.dualBursts,
    shotsFired: state.shotsFired,
    hits: state.hits,
    accuracy: computeAccuracy(state),
    combo: state.combo,
    maxCombo: state.maxCombo,
    fireCooldownMs: round(state.fireCooldownMs),
    nextWaveMs: round(state.nextWaveMs),
    formationOriginX: round(state.formationOriginX),
    formationOriginY: round(state.formationOriginY),
    formationDescents: state.formationDescents,
    waveEnemyCount: state.waveEnemyCount,
    lastWaveBonus: state.lastWaveBonus,
    enemyCount: state.enemies.length,
    diveCount: state.enemies.filter((enemy) => enemy.status === 'diving').length,
    statusLine: state.statusLine,
    player: {
      x: round(state.player.x),
      y: round(state.player.y),
      respawnMs: round(state.player.respawnMs),
    },
    playerShots: state.playerShots.map((shot) => ({
      x: round(shot.x),
      y: round(shot.y),
      mode: shot.mode,
    })),
    enemyShots: state.enemyShots.map((shot) => ({
      x: round(shot.x),
      y: round(shot.y),
    })),
    enemies: state.enemies.map((enemy) => ({
      id: enemy.id,
      slotRow: enemy.slotRow,
      slotCol: enemy.slotCol,
      x: round(enemy.x),
      y: round(enemy.y),
      status: enemy.status,
      points: enemy.points,
      color: enemy.color,
    })),
    recentEvents: [...state.recentEvents],
  };
}

export function createGame(options = {}) {
  const seed = options.seed ?? 20260509;
  let state = createFreshState(seed, options.bestScore ?? 0);

  function start() {
    if (state.mode === 'running') {
      return;
    }

    const sessionBest = Math.max(state.bestScore, state.score);
    state = createFreshState(seed, sessionBest);
    state.mode = 'running';
    spawnWave(state);
  }

  function reset() {
    const sessionBest = Math.max(state.bestScore, state.score);
    state = createFreshState(seed, sessionBest);
  }

  function togglePause() {
    if (state.mode === 'running') {
      state.mode = 'paused';
      state.statusLine = 'Paused. Press P to resume.';
      return;
    }

    if (state.mode === 'paused') {
      state.mode = 'running';
      state.statusLine = 'Back in formation.';
    }
  }

  function toggleWeapon() {
    if (state.mode === 'gameover' || state.mode === 'victory') {
      return;
    }

    state.weaponMode = state.weaponMode === 'single' ? 'dual' : 'single';
    state.statusLine =
      state.weaponMode === 'dual'
        ? 'Dive-bomb option primed. Each burst drains the charge meter.'
        : 'Single cannon reselected for precision shots.';
    pushEvent(state, `Weapon toggle: ${state.weaponMode} mode.`);
  }

  function input(direction) {
    if (state.mode !== 'running') {
      return;
    }

    if (direction === 'left') {
      state.player.x = clamp(state.player.x - PLAYER_MOVE_STEP, 70, WORLD_WIDTH - 70);
      return;
    }

    if (direction === 'right') {
      state.player.x = clamp(state.player.x + PLAYER_MOVE_STEP, 70, WORLD_WIDTH - 70);
    }
  }

  function fire() {
    if (state.mode === 'title') {
      start();
      return;
    }

    if (state.mode !== 'running') {
      return;
    }

    if (state.player.respawnMs > 0 || state.nextWaveMs > 0 || state.fireCooldownMs > 0) {
      return;
    }

    if (state.weaponMode === 'dual' && state.dualMeter >= DUAL_COST) {
      createPlayerShot(state, state.player.x - 18, 'dual');
      createPlayerShot(state, state.player.x + 18, 'dual');
      state.dualMeter = clamp(state.dualMeter - DUAL_COST, 0, MAX_DUAL_METER);
      state.dualBursts += 1;
      state.shotsFired += 2;
      state.fireCooldownMs = DUAL_COOLDOWN_MS;
      state.statusLine = 'Dual burst launched.';
      if (state.dualBursts === 1 || state.dualBursts % 3 === 0) {
        pushEvent(state, `Dual burst ${state.dualBursts} launched.`);
      }
      return;
    }

    createPlayerShot(state, state.player.x, 'single');
    state.shotsFired += 1;
    state.fireCooldownMs = SINGLE_COOLDOWN_MS;
    if (state.weaponMode === 'dual') {
      state.statusLine = 'Dual charge low. Single shot fired instead.';
    }
  }

  function advance(ms) {
    let remaining = Math.max(0, ms);
    while (remaining > 0) {
      const step = Math.min(FIXED_STEP_MS, remaining);
      if (state.mode === 'running') {
        advanceRunningState(state, step);
      }
      remaining -= step;
    }
  }

  return {
    getState() {
      return cloneState(state);
    },
    start,
    reset,
    togglePause,
    toggleWeapon,
    input,
    fire,
    advance,
  };
}

export function renderGameToText(snapshot) {
  const payload = {
    mode: snapshot.mode,
    score: snapshot.score,
    bestScore: snapshot.bestScore,
    waveNumber: snapshot.waveNumber,
    waveClears: snapshot.waveClears,
    lives: snapshot.lives,
    weaponMode: snapshot.weaponMode,
    dualMeter: snapshot.dualMeter,
    dualBursts: snapshot.dualBursts,
    enemyCount: snapshot.enemyCount,
    diveCount: snapshot.diveCount,
    shotsFired: snapshot.shotsFired,
    hits: snapshot.hits,
    accuracy: snapshot.accuracy,
    combo: snapshot.combo,
    lastWaveBonus: snapshot.lastWaveBonus,
    statusLine: snapshot.statusLine,
    player: snapshot.player,
    enemies: snapshot.enemies.slice(0, 8),
    recentEvents: snapshot.recentEvents,
  };

  return JSON.stringify(payload, null, 2);
}
