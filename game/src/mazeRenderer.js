// All drawing: folded-paper walls with crisp shadows on warm white
// paper, a vivid red crane, a large gold gate, dotted fold panels,
// and a HUD whose timer, steps and filling map read at small size.

import { exploredPercent } from "./exploreMap.js";
import { birdsCollected, birdsRemaining, exitUnlocked } from "./paperBirds.js";
import { formatRunTime, timeRemaining } from "./runTimer.js";

export const VIEW_W = 1280;
export const VIEW_H = 800;
const HUD_H = 78;
const MAZE_X = 26;
const MAZE_Y = 100;
const MAZE_W = 872;
const MAZE_H = 674;
const RAIL_X = 922;
const RAIL_W = 332;

const INK = "#2b2118";
const PAPER = "#f7efdd";
const PANEL_VIOLET = "#8e3ec9";
const PANEL_DARK = "#5c2387";
const GOLD = "#e8a812";
const GOLD_DARK = "#9c6d05";
const CRANE_RED = "#d92323";

export function mazeGeometry(maze) {
  const cell = Math.floor(Math.min(MAZE_W / maze.cols, MAZE_H / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return {
    cell,
    x: MAZE_X + Math.floor((MAZE_W - w) / 2),
    y: MAZE_Y + Math.floor((MAZE_H - h) / 2),
    w,
    h,
  };
}

function cellCenter(geo, cx, cy) {
  return { x: geo.x + (cx + 0.5) * geo.cell, y: geo.y + (cy + 0.5) * geo.cell };
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPaperSheet(ctx, game) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Large soft tone variation so the sheet never reads flat.
  const blobs = [
    [180, 180, 340, "rgba(232,201,150,0.20)"],
    [1080, 640, 380, "rgba(214,178,128,0.16)"],
    [700, 120, 300, "rgba(255,255,255,0.35)"],
    [120, 700, 300, "rgba(226,196,158,0.18)"],
  ];
  for (const [x, y, r, color] of blobs) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (game.state === "won") {
    ctx.fillStyle = "rgba(255,196,64,0.14)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function hudStat(ctx, x, label, value, valueColor) {
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,244,214,0.75)";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.fillText(label, x, 26);
  ctx.fillStyle = valueColor || "#fff6df";
  ctx.font = "800 38px system-ui, sans-serif";
  ctx.fillText(value, x, 64);
}

function drawHudBar(ctx, game) {
  ctx.fillStyle = "#232c4e";
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, HUD_H, VIEW_W, 4);

  ctx.textAlign = "left";
  ctx.fillStyle = "#fff6df";
  ctx.font = "900 30px system-ui, sans-serif";
  ctx.fillText("PAPER FOLD", 26, 40);
  ctx.fillStyle = "rgba(255,244,214,0.8)";
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillText("Level " + (game.levelIndex + 1) + " — " + game.level.name, 26, 64);

  const lowTime = timeRemaining(game.timer) <= 20 && game.state === "playing";
  hudStat(ctx, 330, "TIME", formatRunTime(game.timer.elapsed), lowTime ? "#ff7a6b" : "#fff6df");
  ctx.fillStyle = "rgba(255,244,214,0.65)";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("of " + formatRunTime(game.timer.timeLimit), 452, 64);

  hudStat(ctx, 540, "STEPS", String(game.timer.steps));
  hudStat(
    ctx, 690, "PAPER BIRDS",
    birdsCollected(game.maze) + "/" + game.maze.birds.length,
    exitUnlocked(game.maze) ? "#ffd94d" : "#fff6df",
  );
  hudStat(ctx, 880, "FLIPS LEFT", String(game.flipsLeft), game.flipsLeft > 0 ? "#e3b3ff" : "#ff7a6b");

  ctx.textAlign = "right";
  ctx.fillStyle = exitUnlocked(game.maze) ? "#ffd94d" : "rgba(255,244,214,0.85)";
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.fillText(
    exitUnlocked(game.maze) ? "GOLD GATE OPEN!" : "Gate locked: free the birds",
    VIEW_W - 26, 36,
  );
  ctx.fillStyle = "rgba(255,244,214,0.7)";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText(game.muted ? "Sound off (M)" : "Arrows/WASD move · SPACE flips · R restart", VIEW_W - 26, 62);
}

function drawMazeFloor(ctx, game, geo) {
  ctx.save();
  ctx.shadowColor = "rgba(80,55,20,0.35)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#fdf8ea";
  roundedRect(ctx, geo.x - 10, geo.y - 10, geo.w + 20, geo.h + 20, 14);
  ctx.fill();
  ctx.restore();

  for (let y = 0; y < game.maze.rows; y += 1) {
    for (let x = 0; x < game.maze.cols; x += 1) {
      const visited = game.map.visited.has(x + "," + y);
      ctx.fillStyle = visited
        ? "#ffe9ae"
        : ((x + y) % 2 === 0 ? "#fbf3df" : "#f4e9d0");
      ctx.fillRect(geo.x + x * geo.cell, geo.y + y * geo.cell, geo.cell, geo.cell);
    }
  }
  // The crane's dotted fold-line trail through explored corridors.
  const trail = game.crane.trail;
  if (trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = "rgba(217,35,35,0.55)";
    ctx.lineWidth = 4;
    ctx.setLineDash([1, 9]);
    ctx.lineCap = "round";
    ctx.beginPath();
    trail.forEach((point, i) => {
      const c = cellCenter(geo, point.x, point.y);
      if (i === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

function wallSegments(game, geo) {
  const segments = [];
  const { maze } = game;
  for (const cell of maze.cells) {
    const x0 = geo.x + cell.x * geo.cell;
    const y0 = geo.y + cell.y * geo.cell;
    const x1 = x0 + geo.cell;
    const y1 = y0 + geo.cell;
    if (cell.walls.n) segments.push([x0, y0, x1, y0]);
    if (cell.walls.w) segments.push([x0, y0, x0, y1]);
    if (cell.x === maze.cols - 1 && cell.walls.e) segments.push([x1, y0, x1, y1]);
    if (cell.y === maze.rows - 1 && cell.walls.s) segments.push([x0, y1, x1, y1]);
  }
  return segments;
}

function strokeSegments(ctx, segments, style, width, offsetX, offsetY, dash) {
  ctx.save();
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of segments) {
    ctx.moveTo(x0 + offsetX, y0 + offsetY);
    ctx.lineTo(x1 + offsetX, y1 + offsetY);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFoldedWalls(ctx, game, geo) {
  const segments = wallSegments(game, geo);
  const cell = geo.cell;
  // Crisp drop shadow, darker side face, mid-tone top face, pale crease.
  strokeSegments(ctx, segments, "rgba(90,60,25,0.30)", cell * 0.34, 4, 5);
  strokeSegments(ctx, segments, game.level.wallSide, cell * 0.32, 1.5, 2.5);
  strokeSegments(ctx, segments, game.level.wallTop, cell * 0.24, -1.5, -2);
  strokeSegments(ctx, segments, "rgba(255,255,255,0.35)", 2, -3.5, -4.5);
}

function panelSegment(geo, panel) {
  const a = cellCenter(geo, panel.ax, panel.ay);
  const b = cellCenter(geo, panel.bx, panel.by);
  return {
    mx: (a.x + b.x) / 2,
    my: (a.y + b.y) / 2,
    vertical: panel.ax !== panel.bx,
  };
}

function drawFlipIcon(ctx, x, y, radius, open) {
  ctx.save();
  ctx.fillStyle = open ? "#ffffff" : PANEL_VIOLET;
  ctx.strokeStyle = PANEL_DARK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = open ? PANEL_DARK : "#ffffff";
  ctx.font = "900 " + Math.round(radius * 1.25) + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("⇄", x, y + 1);
  ctx.restore();
}

function drawFoldPanels(ctx, game, geo) {
  for (const panel of game.maze.panels) {
    const { mx, my, vertical } = panelSegment(geo, panel);
    const half = geo.cell / 2;
    ctx.save();
    if (!panel.open) {
      // A closed fold: violet ribbon with an unmistakable dotted crease.
      ctx.strokeStyle = "rgba(60,20,90,0.35)";
      ctx.lineWidth = geo.cell * 0.40;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (vertical) { ctx.moveTo(mx + 3, my - half + 4); ctx.lineTo(mx + 3, my + half - 4); }
      else { ctx.moveTo(mx - half + 4, my + 3); ctx.lineTo(mx + half - 4, my + 3); }
      ctx.stroke();
      ctx.strokeStyle = PANEL_VIOLET;
      ctx.lineWidth = geo.cell * 0.34;
      ctx.beginPath();
      if (vertical) { ctx.moveTo(mx, my - half); ctx.lineTo(mx, my + half); }
      else { ctx.moveTo(mx - half, my); ctx.lineTo(mx + half, my); }
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      if (vertical) { ctx.moveTo(mx, my - half + 3); ctx.lineTo(mx, my + half - 3); }
      else { ctx.moveTo(mx - half + 3, my); ctx.lineTo(mx + half - 3, my); }
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // An open fold: the panel lies flat as a violet flap on the floor.
      ctx.fillStyle = "rgba(142,62,201,0.30)";
      ctx.strokeStyle = PANEL_VIOLET;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 5]);
      const flapW = vertical ? geo.cell * 0.52 : geo.cell * 0.92;
      const flapH = vertical ? geo.cell * 0.92 : geo.cell * 0.52;
      roundedRect(ctx, mx - flapW / 2, my - flapH / 2, flapW, flapH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    const near = Math.abs(panel.ax - game.crane.cellX) + Math.abs(panel.ay - game.crane.cellY) <= 1
      || Math.abs(panel.bx - game.crane.cellX) + Math.abs(panel.by - game.crane.cellY) <= 1;
    const pulse = near && game.state === "playing" ? 1 + Math.sin(game.time * 6) * 0.12 : 1;
    drawFlipIcon(ctx, mx, my, geo.cell * 0.30 * pulse, panel.open);
  }
}

function drawPaperBird(ctx, x, y, size, bob, bodyColor) {
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = "rgba(90,60,25,0.25)";
  ctx.beginPath();
  ctx.ellipse(2, size * 0.55, size * 0.55, size * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2;
  // Folded wings and body: three crisp origami triangles.
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(-size * 0.75, size * 0.25);
  ctx.lineTo(0, -size * 0.15);
  ctx.lineTo(size * 0.75, size * 0.25);
  ctx.lineTo(0, size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.15);
  ctx.lineTo(-size * 0.15, -size * 0.85);
  ctx.lineTo(size * 0.45, -size * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(size * 0.55, -size * 0.28);
  ctx.lineTo(size * 0.95, -size * 0.12);
  ctx.lineTo(size * 0.5, size * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBirds(ctx, game, geo) {
  game.maze.birds.forEach((bird, i) => {
    if (bird.collected) return;
    const c = cellCenter(geo, bird.x, bird.y);
    const bob = Math.sin(game.time * 3 + i * 1.7) * 3;
    // Golden halo so a bird reads instantly in a side pocket.
    const halo = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, geo.cell * 0.62);
    halo.addColorStop(0, "rgba(255,205,64,0.55)");
    halo.addColorStop(1, "rgba(255,205,64,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(c.x - geo.cell, c.y - geo.cell, geo.cell * 2, geo.cell * 2);
    drawPaperBird(ctx, c.x, c.y, geo.cell * 0.62, bob, "#4fb3d9");
  });
}

function drawGoldGate(ctx, game, geo) {
  const c = cellCenter(geo, game.maze.exit.x, game.maze.exit.y);
  const s = geo.cell;
  const unlocked = exitUnlocked(game.maze);
  ctx.save();
  const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, s * 1.5);
  glow.addColorStop(0, unlocked ? "rgba(255,205,64,0.75)" : "rgba(255,205,64,0.35)");
  glow.addColorStop(1, "rgba(255,205,64,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(c.x - s * 1.6, c.y - s * 1.6, s * 3.2, s * 3.2);

  const pillarW = s * 0.20;
  const pillarH = s * 1.25;
  const spread = s * 0.42;
  ctx.fillStyle = "rgba(90,60,25,0.30)";
  ctx.fillRect(c.x - spread - pillarW / 2 + 4, c.y - pillarH / 2 + 6, pillarW, pillarH);
  ctx.fillRect(c.x + spread - pillarW / 2 + 4, c.y - pillarH / 2 + 6, pillarW, pillarH);
  // Folded gold pillars: dark side, bright top.
  for (const side of [-1, 1]) {
    ctx.fillStyle = GOLD_DARK;
    ctx.fillRect(c.x + side * spread - pillarW / 2, c.y - pillarH / 2, pillarW, pillarH);
    ctx.fillStyle = GOLD;
    ctx.fillRect(c.x + side * spread - pillarW / 2, c.y - pillarH / 2, pillarW * 0.62, pillarH);
  }
  // Double lintel, wider than the cell so the exit is the biggest shape.
  ctx.fillStyle = GOLD_DARK;
  roundedRect(ctx, c.x - s * 0.85, c.y - pillarH / 2 - s * 0.30, s * 1.7, s * 0.26, 5);
  ctx.fill();
  ctx.fillStyle = "#ffc93c";
  roundedRect(ctx, c.x - s * 0.85, c.y - pillarH / 2 - s * 0.34, s * 1.7, s * 0.20, 5);
  ctx.fill();
  ctx.fillStyle = GOLD;
  roundedRect(ctx, c.x - s * 0.62, c.y - pillarH / 2 + s * 0.10, s * 1.24, s * 0.16, 4);
  ctx.fill();

  if (!unlocked) {
    // Sealed gate: a bold lock disc carrying the birds still needed.
    ctx.fillStyle = "#3a2c14";
    ctx.strokeStyle = "#ffd94d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y + s * 0.08, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffd94d";
    ctx.font = "900 " + Math.round(s * 0.42) + "px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(birdsRemaining(game.maze)), c.x, c.y + s * 0.10);
  } else {
    // Open gate: freed birds escaping through the light.
    for (let i = 0; i < 3; i += 1) {
      const phase = (game.time * 0.7 + i / 3) % 1;
      drawPaperBird(
        ctx,
        c.x + (i - 1) * s * 0.35,
        c.y + s * 0.3 - phase * s * 1.1,
        s * 0.30,
        0,
        "#ffffff",
      );
    }
  }
  ctx.fillStyle = GOLD_DARK;
  ctx.font = "900 " + Math.max(13, Math.round(s * 0.34)) + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("EXIT", c.x, c.y + pillarH / 2 + s * 0.42);
  ctx.restore();
}

function drawRedCrane(ctx, game, geo) {
  const crane = game.crane;
  const c = cellCenter(geo, crane.drawX, crane.drawY);
  const s = geo.cell;
  const hopLift = crane.hopT < 1 ? Math.sin(crane.hopT * Math.PI) * s * 0.16 : 0;
  const bump = crane.bumpT > 0 ? Math.sin(crane.bumpT * Math.PI) * s * 0.10 : 0;
  const facingSign = crane.facing.dx < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(c.x + crane.facing.dx * bump, c.y + crane.facing.dy * bump);
  ctx.fillStyle = "rgba(90,60,25,0.30)";
  ctx.beginPath();
  ctx.ellipse(3, s * 0.34, s * 0.42, s * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, -hopLift);
  ctx.scale(facingSign * (1 + crane.squash * 0.10), 1 - crane.squash * 0.12);
  ctx.strokeStyle = "#7d0f0f";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  // Raised wing.
  ctx.fillStyle = "#ff5a4d";
  ctx.beginPath();
  ctx.moveTo(-s * 0.05, -s * 0.05);
  ctx.lineTo(-s * 0.42, -s * 0.72);
  ctx.lineTo(s * 0.28, -s * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Body.
  ctx.fillStyle = CRANE_RED;
  ctx.beginPath();
  ctx.moveTo(-s * 0.58, s * 0.28);
  ctx.lineTo(s * 0.05, -s * 0.22);
  ctx.lineTo(s * 0.62, s * 0.16);
  ctx.lineTo(s * 0.05, s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Tail fold.
  ctx.fillStyle = "#a81616";
  ctx.beginPath();
  ctx.moveTo(-s * 0.58, s * 0.28);
  ctx.lineTo(-s * 0.88, -s * 0.30);
  ctx.lineTo(-s * 0.18, s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Neck and head with a gold beak pointing the way.
  ctx.fillStyle = "#e83a30";
  ctx.beginPath();
  ctx.moveTo(s * 0.30, -s * 0.08);
  ctx.lineTo(s * 0.62, -s * 0.62);
  ctx.lineTo(s * 0.80, -s * 0.48);
  ctx.lineTo(s * 0.52, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(s * 0.76, -s * 0.58);
  ctx.lineTo(s * 1.05, -s * 0.44);
  ctx.lineTo(s * 0.72, -s * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(s * 0.66, -s * 0.52, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFillingMinimap(ctx, game) {
  const x = RAIL_X;
  const y = 128;
  const w = RAIL_W;
  const cellW = w / game.maze.cols;
  const cellH = cellW;
  const h = cellH * game.maze.rows;
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "900 20px system-ui, sans-serif";
  ctx.fillText("MAP", x, y - 10);
  ctx.fillStyle = "#6b543a";
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.fillText("fills as you explore — " + exploredPercent(game.map) + "% explored", x + 58, y - 10);

  ctx.save();
  ctx.shadowColor = "rgba(80,55,20,0.30)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = "#2a2438";
  roundedRect(ctx, x - 6, y - 6, w + 12, h + 12, 10);
  ctx.fill();
  ctx.restore();

  for (let cy = 0; cy < game.maze.rows; cy += 1) {
    for (let cx = 0; cx < game.maze.cols; cx += 1) {
      const key = cx + "," + cy;
      if (game.map.visited.has(key)) ctx.fillStyle = "#ffe9ae";
      else if (game.map.seen.has(key)) ctx.fillStyle = "#7d7396";
      else continue;
      ctx.fillRect(x + cx * cellW + 0.5, y + cy * cellH + 0.5, cellW - 1, cellH - 1);
    }
  }
  // Birds seen, the gold exit star, and the ringed red crane dot.
  for (const bird of game.maze.birds) {
    if (bird.collected || !game.map.seen.has(bird.x + "," + bird.y)) continue;
    ctx.fillStyle = "#7ec8e3";
    ctx.beginPath();
    ctx.arc(x + (bird.x + 0.5) * cellW, y + (bird.y + 0.5) * cellH, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const ex = x + (game.maze.exit.x + 0.5) * cellW;
  const ey = y + (game.maze.exit.y + 0.5) * cellH;
  ctx.fillStyle = "#ffd94d";
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 11 : 5;
    const px = ex + Math.cos(angle) * radius;
    const py = ey + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const px = x + (game.crane.cellX + 0.5) * cellW;
  const py = y + (game.crane.cellY + 0.5) * cellH;
  ctx.fillStyle = CRANE_RED;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(px, py, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  return y + h + 22;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cursorY = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY + lineHeight;
}

function drawSideRail(ctx, game) {
  let y = drawFillingMinimap(ctx, game);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,251,240,0.85)";
  ctx.strokeStyle = "rgba(107,84,58,0.45)";
  ctx.lineWidth = 2;
  roundedRect(ctx, RAIL_X - 6, y, RAIL_W + 12, 800 - y - 18, 12);
  ctx.fill();
  ctx.stroke();

  let ty = y + 34;
  ctx.fillStyle = INK;
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.fillText("OBJECTIVE", RAIL_X + 12, ty);
  ty += 26;
  ctx.font = "600 17px system-ui, sans-serif";
  ctx.fillStyle = "#4a3826";
  ty = wrapText(
    ctx,
    exitUnlocked(game.maze)
      ? "The flock is free — reach the gold gate!"
      : "Free all " + game.maze.birds.length + " paper birds, then reach the gold gate.",
    RAIL_X + 12, ty, RAIL_W - 24, 23,
  );
  ty += 8;
  ctx.fillStyle = INK;
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.fillText("FLIP PANELS", RAIL_X + 12, ty);
  ty += 16;
  // Legend sample: violet ribbon, dotted crease, flip icon.
  ctx.strokeStyle = PANEL_VIOLET;
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(RAIL_X + 22, ty + 12);
  ctx.lineTo(RAIL_X + 92, ty + 12);
  ctx.stroke();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(RAIL_X + 26, ty + 12);
  ctx.lineTo(RAIL_X + 88, ty + 12);
  ctx.stroke();
  ctx.setLineDash([]);
  drawFlipIcon(ctx, RAIL_X + 57, ty + 12, 13, false);
  ctx.fillStyle = "#4a3826";
  ctx.font = "600 16px system-ui, sans-serif";
  ty = wrapText(
    ctx,
    "Press SPACE beside a dotted panel (or click it) to flip the wall — open a shortcut or close the way behind you. A fold that would trap a bird is refused.",
    RAIL_X + 112, ty + 6, RAIL_W - 124, 22,
  );
  ty += 6;
  ctx.fillStyle = INK;
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.fillText("THIS LEVEL", RAIL_X + 12, ty);
  ty += 26;
  ctx.fillStyle = "#4a3826";
  ctx.font = "600 16px system-ui, sans-serif";
  ty = wrapText(ctx, game.level.reason + ".", RAIL_X + 12, ty, RAIL_W - 24, 22);
  ty += 4;
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillStyle = "#6b543a";
  ctx.fillText("R restart · P pause · M sound", RAIL_X + 12, ty + 2);
}

function drawToast(ctx, game, geo) {
  if (!game.toast || game.time > game.toastUntil) return;
  ctx.save();
  ctx.font = "800 21px system-ui, sans-serif";
  const w = ctx.measureText(game.toast).width + 44;
  const x = geo.x + (geo.w - w) / 2;
  const y = geo.y + geo.h - 58;
  ctx.fillStyle = "rgba(35,44,78,0.92)";
  roundedRect(ctx, x, y, w, 42, 21);
  ctx.fill();
  ctx.fillStyle = "#fff6df";
  ctx.textAlign = "center";
  ctx.fillText(game.toast, geo.x + geo.w / 2, y + 29);
  ctx.restore();
}

function drawEndPanel(ctx, game) {
  if (game.state !== "won" && game.state !== "lost" && game.state !== "paused") return;
  ctx.save();
  ctx.fillStyle = "rgba(43,33,24,0.45)";
  ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
  const w = 560;
  const h = 330;
  const x = (VIEW_W - w) / 2 - 90;
  const y = 240;
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = "#fffaf0";
  roundedRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.shadowColor = "rgba(0,0,0,0)";
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5;
  roundedRect(ctx, x, y, w, h, 20);
  ctx.stroke();

  ctx.textAlign = "center";
  if (game.state === "won") {
    drawPaperBird(ctx, x + w / 2, y + 58, 34, 0, "#ffffff");
    ctx.fillStyle = INK;
    ctx.font = "900 44px system-ui, sans-serif";
    ctx.fillText(game.levelIndex >= 4 ? "GRAND ORIGAMI COMPLETE!" : "LEVEL COMPLETE!", x + w / 2, y + 128);
  } else if (game.state === "lost") {
    ctx.fillStyle = INK;
    ctx.font = "900 44px system-ui, sans-serif";
    ctx.fillText("OUT OF TIME", x + w / 2, y + 92);
    ctx.font = "600 20px system-ui, sans-serif";
    ctx.fillStyle = "#6b543a";
    ctx.fillText("The sheet refolds. Try a shorter route — or flip a shortcut.", x + w / 2, y + 128);
  } else {
    ctx.fillStyle = INK;
    ctx.font = "900 44px system-ui, sans-serif";
    ctx.fillText("PAUSED", x + w / 2, y + 110);
  }
  ctx.fillStyle = INK;
  ctx.font = "800 30px system-ui, sans-serif";
  ctx.fillText(
    "TIME " + formatRunTime(game.timer.elapsed) + "   ·   STEPS " + game.timer.steps,
    x + w / 2, y + 188,
  );
  ctx.font = "700 22px system-ui, sans-serif";
  ctx.fillStyle = "#4a3826";
  ctx.fillText(
    "Birds freed " + birdsCollected(game.maze) + "/" + game.maze.birds.length
      + "   ·   Flips used " + game.timer.flipsUsed
      + "   ·   Map " + exploredPercent(game.map) + "%",
    x + w / 2, y + 230,
  );
  ctx.fillStyle = "#232c4e";
  roundedRect(ctx, x + w / 2 - 170, y + 256, 340, 50, 25);
  ctx.fill();
  ctx.fillStyle = "#fff6df";
  ctx.font = "800 21px system-ui, sans-serif";
  const action = game.state === "won"
    ? (game.levelIndex >= 4 ? "Press ENTER to play again" : "Press ENTER for next level")
    : game.state === "lost" ? "Press R to restart the level" : "Press P to resume";
  ctx.fillText(action, x + w / 2, y + 289);
  ctx.restore();
}

function drawLevelBanner(ctx, game) {
  if (!game.bannerUntil || game.time > game.bannerUntil) return;
  const alpha = Math.min(1, (game.bannerUntil - game.time) / 0.5);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,250,240,0.92)";
  const w = 520;
  roundedRect(ctx, 462 - w / 2, 330, w, 104, 18);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  roundedRect(ctx, 462 - w / 2, 330, w, 104, 18);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.fillText("Level " + (game.levelIndex + 1) + ": " + game.level.name, 462, 380);
  ctx.font = "600 19px system-ui, sans-serif";
  ctx.fillStyle = "#6b543a";
  ctx.fillText(game.level.reason, 462, 412);
  ctx.restore();
}

export function drawPaperFoldFrame(ctx, game) {
  const geo = mazeGeometry(game.maze);
  drawPaperSheet(ctx, game);
  drawMazeFloor(ctx, game, geo);
  drawFoldedWalls(ctx, game, geo);
  drawFoldPanels(ctx, game, geo);
  drawBirds(ctx, game, geo);
  drawGoldGate(ctx, game, geo);
  drawRedCrane(ctx, game, geo);
  drawSideRail(ctx, game);
  drawHudBar(ctx, game);
  drawToast(ctx, game, geo);
  drawLevelBanner(ctx, game);
  drawEndPanel(ctx, game);
}
