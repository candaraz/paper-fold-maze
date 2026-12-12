// Paper Fold: an origami maze where limited flip panels rebuild the
// route. Free every paper bird to unlock the gold gate, beat the clock,
// and watch the map fill as the red crane explores.

import { levelByIndex, LEVELS } from "./levels.js";
import {
  generateFoldedMaze, cellAt, DIRECTIONS,
} from "./mazeGenerator.js";
import { tryFlipPanel, panelBeside, adjacentPanels } from "./foldPanels.js";
import { collectBirdAt, exitUnlocked } from "./paperBirds.js";
import { createExploreMap, markExplored } from "./exploreMap.js";
import { createRunTimer, timeExpired } from "./runTimer.js";
import {
  createCrane, beginHop, advanceCrane, craneIsHopping, directionByName,
} from "./cranePlayer.js";
import {
  createSoundSynth, playStepRustle, playWallBump, playFlipSnap,
  playFlipRefused, playBirdChime, playGateUnlocked, playWinArpeggio,
  playLoseFigure,
} from "./soundSynth.js";
import { drawPaperFoldFrame, mazeGeometry } from "./mazeRenderer.js";

const canvas = document.getElementById("paper-fold-canvas");
const ctx = canvas.getContext("2d");
const synth = createSoundSynth();

const game = {
  levelIndex: 0,
  level: levelByIndex(0),
  maze: null,
  crane: null,
  map: null,
  timer: null,
  flipsLeft: 0,
  freeFlipUsed: false,
  state: "playing",
  time: 0,
  toast: "",
  toastUntil: 0,
  bannerUntil: 0,
  muted: false,
  totalTime: 0,
  totalSteps: 0,
};

function showToast(text, seconds = 2.6) {
  game.toast = text;
  game.toastUntil = game.time + seconds;
}

export function loadLevel(index) {
  game.levelIndex = index;
  game.level = levelByIndex(index);
  game.maze = generateFoldedMaze(game.level);
  game.crane = createCrane(game.maze.start);
  game.map = createExploreMap(game.maze);
  game.timer = createRunTimer(game.level.timeLimit);
  game.timer.running = true;
  game.flipsLeft = game.level.flips;
  game.freeFlipUsed = false;
  game.state = "playing";
  game.bannerUntil = game.time + 2.2;
  markExplored(game.map, game.maze, cellAt(game.maze, game.crane.cellX, game.crane.cellY));
  showToast("Free the paper birds, then reach the gold gate!", 3.2);
}

function craneCell() {
  return cellAt(game.maze, game.crane.cellX, game.crane.cellY);
}

function tryMove(dir) {
  if (game.state !== "playing") return false;
  game.crane.facing = dir;
  const cell = craneCell();
  if (cell.walls[dir.wall]) {
    game.crane.bumpT = 1;
    playWallBump(synth);
    const panel = panelBeside(game.maze, cell, dir);
    if (panel && !panel.open) {
      showToast("A dotted fold panel! Press SPACE to flip it open.");
    }
    return false;
  }
  beginHop(game.crane, dir);
  game.timer.steps += 1;
  playStepRustle(synth);
  return true;
}

function onArrive() {
  const cell = craneCell();
  markExplored(game.map, game.maze, cell);
  const bird = collectBirdAt(game.maze, cell);
  if (bird) {
    playBirdChime(synth);
    if (exitUnlocked(game.maze)) {
      playGateUnlocked(synth);
      showToast("The flock is free — the gold gate is OPEN!", 3.4);
    } else {
      showToast("Paper bird freed! The gate lock counts down.");
    }
  }
  if (cell.x === game.maze.exit.x && cell.y === game.maze.exit.y) {
    if (exitUnlocked(game.maze)) {
      winLevel();
    } else {
      showToast("The gold gate is sealed — free every paper bird first.");
      playFlipRefused(synth);
    }
  }
}

function winLevel() {
  game.state = "won";
  game.timer.running = false;
  game.totalTime += game.timer.elapsed;
  game.totalSteps += game.timer.steps;
  playWinArpeggio(synth);
}

function loseLevel() {
  game.state = "lost";
  game.timer.running = false;
  playLoseFigure(synth);
}

export function flipFacingPanel() {
  if (game.state !== "playing" || craneIsHopping(game.crane)) return false;
  const cell = craneCell();
  let panel = panelBeside(game.maze, cell, game.crane.facing);
  if (!panel) {
    const adjacent = adjacentPanels(game.maze, cell);
    panel = adjacent[0] || null;
  }
  if (!panel) {
    showToast("No fold panel beside you — find a dotted violet wall.");
    return false;
  }
  return flipPanel(panel);
}

export function flipPanel(panel) {
  const isFreeTeachingFlip = panel.teaching && !game.freeFlipUsed && !panel.open;
  if (!isFreeTeachingFlip && game.flipsLeft <= 0) {
    showToast("No flips left! Restart with R if the route is wrong.");
    playFlipRefused(synth);
    return false;
  }
  const result = tryFlipPanel(game.maze, panel, craneCell());
  if (!result.flipped) {
    showToast(result.reason);
    playFlipRefused(synth);
    return false;
  }
  if (isFreeTeachingFlip) {
    game.freeFlipUsed = true;
    showToast("First flip free! The fold rebuilt your route.");
  } else {
    game.flipsLeft -= 1;
    game.timer.flipsUsed += 1;
    showToast(result.reason + " — " + game.flipsLeft + " flips left.");
  }
  playFlipSnap(synth);
  return true;
}

function queueDirection(dir) {
  if (game.state !== "playing") return;
  game.crane.facing = dir;
  if (craneIsHopping(game.crane)) {
    game.crane.buffered = dir;
  } else {
    tryMove(dir);
  }
}

const KEY_DIRECTIONS = {
  ArrowUp: "north", KeyW: "north",
  ArrowRight: "east", KeyD: "east",
  ArrowDown: "south", KeyS: "south",
  ArrowLeft: "west", KeyA: "west",
};

window.addEventListener("keydown", (event) => {
  if (KEY_DIRECTIONS[event.code]) {
    event.preventDefault();
    queueDirection(directionByName(KEY_DIRECTIONS[event.code]));
    return;
  }
  if (event.code === "Space" || event.code === "KeyF") {
    event.preventDefault();
    flipFacingPanel();
  } else if (event.code === "KeyR") {
    loadLevel(game.levelIndex);
  } else if (event.code === "KeyP") {
    if (game.state === "playing") game.state = "paused";
    else if (game.state === "paused") game.state = "playing";
  } else if (event.code === "KeyM") {
    game.muted = !game.muted;
    synth.muted = game.muted;
  } else if (event.code === "Enter") {
    if (game.state === "won") {
      if (game.levelIndex >= LEVELS.length - 1) {
        game.totalTime = 0;
        game.totalSteps = 0;
        loadLevel(0);
      } else {
        loadLevel(game.levelIndex + 1);
      }
    } else if (game.state === "lost") {
      loadLevel(game.levelIndex);
    }
  }
});

canvas.addEventListener("pointerdown", (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  if (game.state !== "playing") return;
  const geo = mazeGeometry(game.maze);
  // Clicking a dotted panel flips it; clicking a corridor walks toward it.
  for (const panel of game.maze.panels) {
    const mx = geo.x + ((panel.ax + panel.bx) / 2 + 0.5) * geo.cell;
    const my = geo.y + ((panel.ay + panel.by) / 2 + 0.5) * geo.cell;
    if (Math.hypot(px - mx, py - my) < geo.cell * 0.55) {
      const beside = adjacentPanels(game.maze, craneCell()).includes(panel);
      if (beside) flipPanel(panel);
      else showToast("Stand beside that dotted panel to flip it.");
      return;
    }
  }
  const cellX = Math.floor((px - geo.x) / geo.cell);
  const cellY = Math.floor((py - geo.y) / geo.cell);
  const dx = cellX - game.crane.cellX;
  const dy = cellY - game.crane.cellY;
  if (Math.abs(dx) + Math.abs(dy) === 1) {
    const dir = DIRECTIONS.find((d) => d.dx === dx && d.dy === dy);
    if (dir) queueDirection(dir);
  } else if (Math.abs(dx) + Math.abs(dy) > 1) {
    const dir = Math.abs(dx) >= Math.abs(dy)
      ? directionByName(dx > 0 ? "east" : "west")
      : directionByName(dy > 0 ? "south" : "north");
    queueDirection(dir);
  }
});

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  game.time += dt;
  if (game.state === "playing") {
    game.timer.elapsed += dt;
    if (timeExpired(game.timer)) loseLevel();
    const wasHopping = craneIsHopping(game.crane);
    advanceCrane(game.crane, dt);
    if (wasHopping && !craneIsHopping(game.crane)) {
      onArrive();
      if (game.state === "playing" && game.crane.buffered) {
        const dir = game.crane.buffered;
        game.crane.buffered = null;
        tryMove(dir);
      }
    }
  } else {
    advanceCrane(game.crane, dt);
  }
  drawPaperFoldFrame(ctx, game);
  requestAnimationFrame(frame);
}

// A small playtest handle: the same move/flip/level actions a player
// has, exposed so automated browser playtests can drive real runs.
window.paperFoldGame = {
  game,
  loadLevel,
  flipFacingPanel,
  move: (name) => queueDirection(directionByName(name)),
  state: () => ({
    level: game.levelIndex,
    state: game.state,
    cellX: game.crane.cellX,
    cellY: game.crane.cellY,
    steps: game.timer.steps,
    elapsed: Math.round(game.timer.elapsed * 10) / 10,
    flipsLeft: game.flipsLeft,
    birds: game.maze.birds.map((b) => ({ x: b.x, y: b.y, collected: b.collected })),
    exit: { ...game.maze.exit },
    panels: game.maze.panels.map((p) => ({ ...p })),
    explored: game.map.visited.size,
  }),
};

loadLevel(0);
requestAnimationFrame(frame);
