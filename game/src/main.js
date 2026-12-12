// Paper Fold main: game state, keyboard/mouse input, glide movement and
// level flow. Flip panels are the core decision — birds sealed behind them
// make folds mandatory, the budget makes waste hurt, and the guard in
// foldPanels.js keeps every level solvable.
import { LEVEL_PLANS, buildLevel, DIRS, cellKey, edgePassable, reachableCells } from './mazeGenerator.js';
import { createFoldState, panelsBesideCrane, panelBetween, tryFlipFold, livePanelOpen } from './foldPanels.js';
import { createPaperBirds, collectBirdAt, birdsRemaining, uncollectedBirds, gateIsUnlocked } from './paperBirds.js';
import { createExploreMap, markExplored, exploredPercent } from './exploreMap.js';
import { createRunTimer, tickRunTimer, createRunCounters } from './runTimer.js';
import { createSoundSynth } from './soundSynth.js';
import { createRenderer, mazeLayout, cellCenter, VIEW_W, VIEW_H } from './mazeRenderer.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const renderer = createRenderer(canvas);
const sound = createSoundSynth();

const levelCache = new Map();
function levelAt(index) {
  if (!levelCache.has(index)) levelCache.set(index, buildLevel(LEVEL_PLANS[index]));
  return levelCache.get(index);
}

const state = {
  level: null,
  levelIndex: 0,
  crane: { c: 0, r: 0, x: 0, y: 0, facing: 1, bumpAt: -Infinity, bumpDir: [0, 0] },
  birds: [],
  foldState: null,
  map: null,
  timer: null,
  counters: createRunCounters(),
  phase: 'playing',
  toast: null,
  bannerUntil: 0,
  winStats: null,
  totals: { timeUsed: 0, steps: 0, flipsUsed: 0, birds: 0 },
};

const heldDirs = [];
let bufferedDir = null;
let clickPath = [];
let lastBumpKey = '';
let lastBumpAt = -Infinity;

function showToast(text, nowMs, dur = 2600) {
  state.toast = { text, until: nowMs + dur };
}

function startLevel(index, nowMs) {
  const level = levelAt(index);
  level.panels.forEach((p) => { p.open = false; });
  state.level = level;
  state.levelIndex = index;
  state.crane = {
    c: level.start.c, r: level.start.r, x: level.start.c, y: level.start.r,
    facing: 1, bumpAt: -Infinity, bumpDir: [0, 0],
  };
  state.birds = createPaperBirds(level);
  state.foldState = createFoldState(level);
  state.map = createExploreMap(level.cols, level.rows);
  state.timer = createRunTimer(level.timeLimit);
  state.timer.running = true;
  state.counters = createRunCounters();
  state.phase = 'playing';
  state.winStats = null;
  state.bannerUntil = nowMs + 2300;
  clickPath = [];
  bufferedDir = null;
  markExplored(state.map, level, state.crane.c, state.crane.r);
  showToast(index === 0
    ? 'Free the paper birds — one waits behind a dotted panel!'
    : 'Free the paper birds, then reach the gold gate!', nowMs, 3000);
  // build the next level in the background so advancing never hitches
  if (index + 1 < LEVEL_PLANS.length) setTimeout(() => levelAt(index + 1), 50);
}

function craneIdle() {
  return state.crane.x === state.crane.c && state.crane.y === state.crane.r;
}

function warnIfStuck(nowMs) {
  if (state.foldState.flipsLeft > 0) return;
  const reach = reachableCells(state.level, state.crane.c, state.crane.r, livePanelOpen);
  const stranded = uncollectedBirds(state.birds).some((b) => !reach.has(cellKey(b.c, b.r)));
  if (stranded) showToast('No flips left and a bird is sealed away — press R to restart', nowMs, 4200);
}

function onArriveCell(nowMs) {
  const { crane, level } = state;
  markExplored(state.map, level, crane.c, crane.r);
  const bird = collectBirdAt(state.birds, crane.c, crane.r, nowMs);
  if (bird) {
    if (gateIsUnlocked(state.birds)) {
      sound.gateUnlocked();
      showToast('All birds free — the gold gate is open!', nowMs, 3200);
    } else {
      sound.birdFreed();
      showToast(`Paper bird freed! ${birdsRemaining(state.birds)} still waiting`, nowMs);
    }
  }
  if (crane.c === level.gate.c && crane.r === level.gate.r && gateIsUnlocked(state.birds)) {
    winLevel(nowMs);
  }
}

function winLevel(nowMs) {
  const last = state.levelIndex === LEVEL_PLANS.length - 1;
  state.totals.timeUsed += state.timer.elapsed;
  state.totals.steps += state.counters.steps;
  state.totals.flipsUsed += state.foldState.flipsUsed;
  state.totals.birds += state.level.birds.length;
  state.winStats = last
    ? { ...state.totals, mapPercent: exploredPercent(state.map) }
    : {
        timeUsed: state.timer.elapsed,
        steps: state.counters.steps,
        flipsUsed: state.foldState.flipsUsed,
        birds: state.level.birds.length,
        mapPercent: exploredPercent(state.map),
      };
  state.phase = last ? 'final' : 'won';
  state.timer.running = false;
  sound.win();
}

function attemptStep(dc, dr, nowMs) {
  const { crane, level } = state;
  if (dc !== 0) crane.facing = dc;
  if (edgePassable(level, crane.c, crane.r, dc, dr, livePanelOpen)) {
    crane.c += dc;
    crane.r += dr;
    state.counters.steps++;
    sound.step();
    return true;
  }
  const bumpKey = dc + ',' + dr;
  if (bumpKey !== lastBumpKey || nowMs - lastBumpAt > 450) {
    crane.bumpAt = nowMs;
    crane.bumpDir = [dc, dr];
    state.counters.bumps++;
    sound.bump();
    lastBumpKey = bumpKey;
    lastBumpAt = nowMs;
    if (panelBetween(level, crane.c, crane.r, dc, dr)) {
      showToast('A dotted fold panel — press SPACE to flip it open', nowMs, 2200);
    }
  }
  return false;
}

function attemptFlip(nowMs, specificPanel = null) {
  const { crane, level } = state;
  let panel = specificPanel;
  if (!panel) {
    const beside = panelsBesideCrane(level, crane.c, crane.r);
    panel = beside.find((p) => !p.open) || beside[0] || null;
  }
  if (!panel) {
    showToast('No fold panel beside the crane', nowMs, 1800);
    return;
  }
  const result = tryFlipFold(level, state.foldState, panel, crane, uncollectedBirds(state.birds), nowMs);
  if (!result.ok) {
    sound.flipRefused();
    if (result.reason === 'would-strand') showToast('That fold would strand a bird — refused', nowMs, 3000);
    else if (result.reason === 'no-flips-left') showToast('No flips left — press R to restart the level', nowMs, 3000);
    return;
  }
  if (result.opened) {
    sound.flipOpen();
    markExplored(state.map, level, crane.c, crane.r);
    showToast(`Fold opened a new passage — ${state.foldState.flipsLeft} flips left`, nowMs);
  } else {
    sound.flipClose();
    showToast(`Fold closed behind you — ${state.foldState.flipsLeft} flips left`, nowMs);
  }
  warnIfStuck(nowMs);
}

// Click-to-walk: shortest path through currently open edges.
function findClickPath(targetC, targetR) {
  const { level, crane } = state;
  const prev = new Map([[cellKey(crane.c, crane.r), null]]);
  const queue = [[crane.c, crane.r]];
  while (queue.length) {
    const [c, r] = queue.shift();
    if (c === targetC && r === targetR) break;
    for (const { dc, dr } of DIRS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= level.cols || nr >= level.rows) continue;
      if (prev.has(cellKey(nc, nr))) continue;
      if (!edgePassable(level, c, r, dc, dr, livePanelOpen)) continue;
      prev.set(cellKey(nc, nr), [c, r]);
      queue.push([nc, nr]);
    }
  }
  if (!prev.has(cellKey(targetC, targetR))) return null;
  const path = [];
  let cur = [targetC, targetR];
  while (prev.get(cellKey(cur[0], cur[1]))) {
    const p = prev.get(cellKey(cur[0], cur[1]));
    path.unshift([cur[0] - p[0], cur[1] - p[1]]);
    cur = p;
  }
  return path;
}

const KEY_DIRS = {
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowUp: [0, -1], KeyW: [0, -1],
};

window.addEventListener('keydown', (event) => {
  const nowMs = performance.now();
  sound.unlockAudio();
  if (KEY_DIRS[event.code] || event.code === 'Space') event.preventDefault();
  if (event.repeat) return;
  if (state.phase === 'won' || state.phase === 'final') {
    if (event.code === 'Enter') {
      if (state.phase === 'final') {
        state.totals = { timeUsed: 0, steps: 0, flipsUsed: 0, birds: 0 };
        startLevel(0, nowMs);
      } else startLevel(state.levelIndex + 1, nowMs);
    }
    if (event.code === 'KeyR' && state.phase === 'won') startLevel(state.levelIndex, nowMs);
    return;
  }
  if (state.phase === 'lost') {
    if (event.code === 'KeyR' || event.code === 'Enter') startLevel(state.levelIndex, nowMs);
    return;
  }
  if (event.code === 'KeyP') {
    state.phase = state.phase === 'paused' ? 'playing' : 'paused';
    state.timer.running = state.phase === 'playing';
    return;
  }
  if (state.phase === 'paused') return;
  if (event.code === 'KeyM') {
    showToast(sound.toggleMute() ? 'Sound off' : 'Sound on', nowMs, 1400);
    return;
  }
  if (event.code === 'KeyR') { startLevel(state.levelIndex, nowMs); return; }
  if (event.code === 'Space') { attemptFlip(nowMs); return; }
  const dir = KEY_DIRS[event.code];
  if (dir) {
    clickPath = [];
    if (!heldDirs.some(([dc, dr]) => dc === dir[0] && dr === dir[1])) heldDirs.push(dir);
    bufferedDir = dir;
  }
});

window.addEventListener('keyup', (event) => {
  const dir = KEY_DIRS[event.code];
  if (!dir) return;
  const i = heldDirs.findIndex(([dc, dr]) => dc === dir[0] && dr === dir[1]);
  if (i >= 0) heldDirs.splice(i, 1);
});

canvas.addEventListener('pointerdown', (event) => {
  const nowMs = performance.now();
  sound.unlockAudio();
  if (state.phase !== 'playing') return;
  const rect = canvas.getBoundingClientRect();
  const mx = (event.clientX - rect.left) * (VIEW_W / rect.width);
  const my = (event.clientY - rect.top) * (VIEW_H / rect.height);
  const layout = mazeLayout(state.level);
  // clicking a panel beside the crane flips it
  for (const panel of panelsBesideCrane(state.level, state.crane.c, state.crane.r)) {
    const [ax, ay] = cellCenter(layout, panel.a[0], panel.a[1]);
    const [bx, by] = cellCenter(layout, panel.b[0], panel.b[1]);
    const px = (ax + bx) / 2, py = (ay + by) / 2;
    if (Math.hypot(mx - px, my - py) < layout.pitch * 0.48) {
      attemptFlip(nowMs, panel);
      return;
    }
  }
  const c = Math.floor((mx - layout.ox) / layout.pitch);
  const r = Math.floor((my - layout.oy) / layout.pitch);
  if (c < 0 || r < 0 || c >= state.level.cols || r >= state.level.rows) return;
  if (c === state.crane.c && r === state.crane.r) return;
  const path = findClickPath(c, r);
  if (path && path.length) clickPath = path;
  else {
    const dc = Math.sign(c - state.crane.c);
    const dr = Math.sign(r - state.crane.r);
    if (Math.abs(c - state.crane.c) + Math.abs(r - state.crane.r) === 1) attemptStep(dc, dr, nowMs);
    else showToast('No open route there — a fold panel may block the way', nowMs, 2400);
  }
});

const GLIDE_CELLS_PER_SECOND = 7.5;
let lastFrameMs = performance.now();

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;
  if (state.phase === 'playing') {
    tickRunTimer(state.timer, dt);
    if (state.timer.expired) {
      state.phase = 'lost';
      state.timer.running = false;
      sound.lose();
    }
    const crane = state.crane;
    if (craneIdle()) {
      let dir = bufferedDir || heldDirs[heldDirs.length - 1] || null;
      bufferedDir = null;
      if (!dir && clickPath.length) dir = clickPath.shift();
      if (dir) {
        const moved = attemptStep(dir[0], dir[1], nowMs);
        if (!moved) clickPath = [];
      }
    }
    if (!craneIdle()) {
      const dx = crane.c - crane.x;
      const dy = crane.r - crane.y;
      const dist = Math.hypot(dx, dy);
      const step = GLIDE_CELLS_PER_SECOND * dt;
      if (step >= dist) {
        crane.x = crane.c;
        crane.y = crane.r;
        onArriveCell(nowMs);
      } else {
        crane.x += (dx / dist) * step;
        crane.y += (dy / dist) * step;
      }
    }
  }
  renderer.draw(state, nowMs);
  requestAnimationFrame(frame);
}

startLevel(0, performance.now());
requestAnimationFrame(frame);
