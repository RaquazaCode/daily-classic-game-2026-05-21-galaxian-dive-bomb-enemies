import './style.css';
import { FIXED_STEP_MS, WORLD_HEIGHT, WORLD_WIDTH, createGame, renderGameToText } from './game-core.js';
import { advanceWithPilot } from './autopilot.js';

const params = new URLSearchParams(window.location.search);
const manualClock = params.get('manual_clock') === '1';
const scriptedDemo = params.get('scripted_demo') === '1';
const game = createGame({ seed: 20260509 });

const app = document.querySelector('#app');
app.innerHTML = `
  <main class="page-shell">
    <section class="hero-panel">
      <div class="hero-copy">
        <p class="eyebrow">Daily Classic Game · 2026-05-21</p>
        <h1>Galaxian: Dive-Bomb Enemies</h1>
        <p class="lede">
          A deterministic neon squadron shooter where the classic single cannon can be toggled into a costly but
          crowd-clearing dual lane burst.
        </p>
        <div class="pill-row">
          <span class="pill">A / D or Arrows move</span>
          <span class="pill">Space fires</span>
          <span class="pill">X toggles dive-bomb</span>
          <span class="pill">P pause</span>
          <span class="pill">R reset</span>
        </div>
      </div>
      <div class="stage-shell">
        <canvas id="game-canvas" width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}" aria-label="Galaxian dive-bomb option stage"></canvas>
      </div>
    </section>

    <section class="meta-grid">
      <article class="panel">
        <h2>Scoreboard</h2>
        <dl class="stat-grid">
          <div><dt>Mode</dt><dd id="mode-value">title</dd></div>
          <div><dt>Score</dt><dd id="score-value">0</dd></div>
          <div><dt>Best</dt><dd id="best-value">0</dd></div>
          <div><dt>Sector</dt><dd id="wave-value">0 / 4</dd></div>
          <div><dt>Lives</dt><dd id="lives-value">3</dd></div>
          <div><dt>Weapon</dt><dd id="weapon-value">single</dd></div>
          <div><dt>Dual Meter</dt><dd id="dual-value">100%</dd></div>
          <div><dt>Accuracy</dt><dd id="accuracy-value">100%</dd></div>
        </dl>
      </article>

      <article class="panel">
        <h2>Controls</h2>
        <div class="controls-grid">
          <button type="button" data-action="start">Start</button>
          <button type="button" data-action="fire">Fire</button>
          <button type="button" data-action="toggle">Toggle Weapon</button>
          <button type="button" data-action="pause">Pause</button>
          <button type="button" data-action="reset">Reset</button>
          <button type="button" data-action="left">Left</button>
          <button type="button" data-action="right">Right</button>
        </div>
        <p id="status-line" class="panel-note"></p>
      </article>

      <article class="panel">
        <h2>Deterministic Proof</h2>
        <pre id="proof-output"></pre>
      </article>

      <article class="panel panel-wide">
        <h2>Event Feed</h2>
        <ul id="event-feed" class="event-feed"></ul>
      </article>
    </section>
  </main>
`;

const canvas = document.querySelector('#game-canvas');
const ctx = canvas.getContext('2d');
const modeValue = document.querySelector('#mode-value');
const scoreValue = document.querySelector('#score-value');
const bestValue = document.querySelector('#best-value');
const waveValue = document.querySelector('#wave-value');
const livesValue = document.querySelector('#lives-value');
const weaponValue = document.querySelector('#weapon-value');
const dualValue = document.querySelector('#dual-value');
const accuracyValue = document.querySelector('#accuracy-value');
const statusLine = document.querySelector('#status-line');
const proofOutput = document.querySelector('#proof-output');
const eventFeed = document.querySelector('#event-feed');

function drawRoundedRect(x, y, width, height, radius, fillStyle, strokeStyle = null) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawBackground(snapshot) {
  const background = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  background.addColorStop(0, '#040b1f');
  background.addColorStop(0.5, '#0d1740');
  background.addColorStop(1, '#1a1140');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  for (let index = 0; index < 72; index += 1) {
    const x = (index * 137) % WORLD_WIDTH;
    const y = (index * 89 + Math.floor(snapshot.elapsedMs / 4)) % WORLD_HEIGHT;
    ctx.fillStyle = index % 5 === 0 ? 'rgba(255, 233, 162, 0.9)' : 'rgba(255,255,255,0.7)';
    ctx.fillRect(x, y, index % 3 === 0 ? 2 : 1, index % 3 === 0 ? 2 : 1);
  }

  const band = ctx.createLinearGradient(0, WORLD_HEIGHT - 220, 0, WORLD_HEIGHT);
  band.addColorStop(0, 'rgba(255,255,255,0)');
  band.addColorStop(1, 'rgba(83, 26, 101, 0.5)');
  ctx.fillStyle = band;
  ctx.fillRect(0, WORLD_HEIGHT - 220, WORLD_WIDTH, 220);

  ctx.strokeStyle = 'rgba(141, 173, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let lane = 0; lane < 10; lane += 1) {
    const x = 92 + lane * 82;
    ctx.beginPath();
    ctx.moveTo(x, 100);
    ctx.lineTo(x, WORLD_HEIGHT - 60);
    ctx.stroke();
  }
}

function drawEnemy(enemy, snapshot) {
  const hover = enemy.status === 'formation' ? Math.sin((snapshot.elapsedMs / 180) + enemy.slotCol) * 3 : 0;
  const wingLift = enemy.status === 'diving' ? 10 : Math.sin((snapshot.elapsedMs / 140) + enemy.slotRow) * 6;
  const x = enemy.x;
  const y = enemy.y + hover;

  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 20, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = enemy.color;
  ctx.beginPath();
  ctx.ellipse(x, y, 16, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = enemy.status === 'diving' ? '#f9c74f' : '#8ecae6';
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 2);
  ctx.quadraticCurveTo(x - 34, y - 18 - wingLift, x - 8, y - 16);
  ctx.quadraticCurveTo(x - 12, y - 4, x - 18, y - 2);
  ctx.moveTo(x + 18, y - 2);
  ctx.quadraticCurveTo(x + 34, y - 18 - wingLift, x + 8, y - 16);
  ctx.quadraticCurveTo(x + 12, y - 4, x + 18, y - 2);
  ctx.fill();

  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath();
  ctx.arc(x - 5, y - 2, 2, 0, Math.PI * 2);
  ctx.arc(x + 5, y - 2, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff7b00';
  ctx.fillRect(x - 4, y + 10, 3, 10);
  ctx.fillRect(x + 1, y + 10, 3, 10);
}

function drawPlayer(snapshot) {
  const { player } = snapshot;
  const shieldAlpha = player.respawnMs > 0 ? 0.45 + Math.sin(snapshot.elapsedMs / 80) * 0.15 : 0;

  if (shieldAlpha > 0) {
    ctx.strokeStyle = `rgba(111, 209, 255, ${shieldAlpha})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y, 50, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#f1faee';
  ctx.beginPath();
  ctx.moveTo(player.x, player.y - 28);
  ctx.lineTo(player.x + 30, player.y + 18);
  ctx.lineTo(player.x + 12, player.y + 10);
  ctx.lineTo(player.x + 8, player.y + 26);
  ctx.lineTo(player.x - 8, player.y + 26);
  ctx.lineTo(player.x - 12, player.y + 10);
  ctx.lineTo(player.x - 30, player.y + 18);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#48cae4';
  ctx.beginPath();
  ctx.moveTo(player.x, player.y - 22);
  ctx.lineTo(player.x + 12, player.y + 10);
  ctx.lineTo(player.x, player.y + 4);
  ctx.lineTo(player.x - 12, player.y + 10);
  ctx.closePath();
  ctx.fill();

  const cannonColor = snapshot.weaponMode === 'dual' ? '#ffd166' : '#90e0ef';
  ctx.fillStyle = cannonColor;
  ctx.fillRect(player.x - 22, player.y - 6, 7, 18);
  ctx.fillRect(player.x + 15, player.y - 6, 7, 18);
  ctx.fillRect(player.x - 3, player.y - 20, 6, 22);
}

function drawShots(snapshot) {
  snapshot.playerShots.forEach((shot) => {
    ctx.fillStyle = shot.mode === 'dual' ? '#ffd166' : '#90e0ef';
    drawRoundedRect(shot.x - 3, shot.y - 14, 6, 20, 3, ctx.fillStyle);
  });

  snapshot.enemyShots.forEach((shot) => {
    ctx.fillStyle = '#ff4d6d';
    drawRoundedRect(shot.x - 3, shot.y - 8, 6, 16, 3, '#ff4d6d');
  });
}

function drawHud(snapshot) {
  drawRoundedRect(24, 22, 240, 74, 22, 'rgba(9, 16, 38, 0.78)', 'rgba(255,255,255,0.08)');
  ctx.fillStyle = '#f4d35e';
  ctx.font = '700 24px Trebuchet MS';
  ctx.fillText(`Score ${snapshot.score}`, 42, 54);
  ctx.fillStyle = '#dbe8ff';
  ctx.font = '16px Trebuchet MS';
  ctx.fillText(`Best ${snapshot.bestScore}`, 42, 80);
  ctx.fillText(`Sector ${snapshot.waveNumber} / 4`, 148, 80);

  drawRoundedRect(WORLD_WIDTH - 280, 22, 236, 74, 22, 'rgba(9, 16, 38, 0.78)', 'rgba(255,255,255,0.08)');
  ctx.fillStyle = '#dbe8ff';
  ctx.fillText(`Lives ${snapshot.lives}`, WORLD_WIDTH - 252, 54);
  ctx.fillText(`Accuracy ${Math.round(snapshot.accuracy * 100)}%`, WORLD_WIDTH - 252, 80);

  drawRoundedRect(24, WORLD_HEIGHT - 60, WORLD_WIDTH - 48, 28, 16, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = '#273469';
  ctx.fillRect(34, WORLD_HEIGHT - 50, WORLD_WIDTH - 68, 8);
  ctx.fillStyle = snapshot.weaponMode === 'dual' ? '#ffd166' : '#90e0ef';
  ctx.fillRect(34, WORLD_HEIGHT - 50, ((WORLD_WIDTH - 68) * snapshot.dualMeter) / 100, 8);
  ctx.fillStyle = '#dbe8ff';
  ctx.fillText(
    `${snapshot.weaponMode.toUpperCase()} MODE · dual meter ${Math.round(snapshot.dualMeter)}% · combo ${snapshot.combo}`,
    40,
    WORLD_HEIGHT - 68
  );
}

function drawOverlay(snapshot) {
  if (snapshot.mode === 'running') {
    return;
  }

  ctx.fillStyle = 'rgba(4, 8, 18, 0.58)';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  const messages = {
    title: 'Enter to launch. Toggle X once the dual meter is full.',
    paused: 'Paused. Press P to rejoin the squadron.',
    gameover: 'Game over. Enter restarts the sortie.',
    victory: 'Victory. Enter starts a fresh run.',
  };

  drawRoundedRect(170, 250, WORLD_WIDTH - 340, 170, 26, 'rgba(7, 14, 30, 0.92)', 'rgba(255,255,255,0.12)');
  ctx.fillStyle = '#f4d35e';
  ctx.font = '700 36px Trebuchet MS';
  ctx.textAlign = 'center';
  ctx.fillText(snapshot.mode.toUpperCase(), WORLD_WIDTH / 2, 312);
  ctx.fillStyle = '#dbe8ff';
  ctx.font = '20px Trebuchet MS';
  ctx.fillText(messages[snapshot.mode], WORLD_WIDTH / 2, 352);
  ctx.fillText(snapshot.statusLine, WORLD_WIDTH / 2, 386);
  ctx.textAlign = 'start';
}

function render() {
  const snapshot = game.getState();

  drawBackground(snapshot);
  snapshot.enemies.forEach((enemy) => drawEnemy(enemy, snapshot));
  drawShots(snapshot);
  drawPlayer(snapshot);
  drawHud(snapshot);
  drawOverlay(snapshot);

  modeValue.textContent = snapshot.mode;
  scoreValue.textContent = String(snapshot.score);
  bestValue.textContent = String(snapshot.bestScore);
  waveValue.textContent = `${snapshot.waveNumber} / 4`;
  livesValue.textContent = String(snapshot.lives);
  weaponValue.textContent = snapshot.weaponMode;
  dualValue.textContent = `${Math.round(snapshot.dualMeter)}%`;
  accuracyValue.textContent = `${Math.round(snapshot.accuracy * 100)}%`;
  statusLine.textContent = snapshot.statusLine;
  proofOutput.textContent = renderGameToText(snapshot);

  eventFeed.innerHTML = snapshot.recentEvents
    .slice()
    .reverse()
    .map((entry) => `<li>${entry}</li>`)
    .join('');
}

function applyAction(action) {
  if (action === 'start') game.start();
  if (action === 'fire') game.fire();
  if (action === 'toggle') game.toggleWeapon();
  if (action === 'pause') game.togglePause();
  if (action === 'reset') game.reset();
  if (action === 'left') game.input('left');
  if (action === 'right') game.input('right');
  render();
}

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    applyAction(button.getAttribute('data-action'));
  });
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
    event.preventDefault();
    applyAction('left');
    return;
  }
  if (event.code === 'ArrowRight' || event.code === 'KeyD') {
    event.preventDefault();
    applyAction('right');
    return;
  }
  if (event.code === 'Space') {
    event.preventDefault();
    applyAction('fire');
    return;
  }
  if (event.code === 'Enter') {
    event.preventDefault();
    applyAction('start');
    return;
  }
  if (event.code === 'KeyX') {
    event.preventDefault();
    applyAction('toggle');
    return;
  }
  if (event.code === 'KeyP') {
    event.preventDefault();
    applyAction('pause');
    return;
  }
  if (event.code === 'KeyR') {
    event.preventDefault();
    applyAction('reset');
  }
});

window.advanceTime = (ms = FIXED_STEP_MS) => {
  const snapshot = scriptedDemo ? advanceWithPilot(game, ms) : (game.advance(ms), game.getState());
  render();
  return snapshot;
};

window.render_game_to_text = () => renderGameToText(game.getState());

if (!manualClock) {
  let previous = performance.now();
  const frame = (now) => {
    const delta = Math.min(120, now - previous);
    previous = now;
    if (scriptedDemo) {
      advanceWithPilot(game, delta);
    } else {
      game.advance(delta);
    }
    render();
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
} else {
  render();
}
