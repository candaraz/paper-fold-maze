// Maze renderer: folded-paper origami material. Walls are flat-topped paper
// ribbons with a center crease, triangular fold facets, a bright paper edge
// on one side and a soft shadow on the other — never rounded pipes. Square
// ends, folded corner patches and tab tips sell the crease; strong wall/floor
// value separation keeps the maze readable at contact-sheet size.
import { cellKey } from './mazeGenerator.js';
import { exploredPercent, isExplored } from './exploreMap.js';
import { birdsRemaining, gateIsUnlocked } from './paperBirds.js';
import { formatClock } from './runTimer.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const MAZE_BOX = { x: 16, y: 108, w: 896, h: 680 };
const PANEL_X = 928;
const INK = '#23203a';
const NAVY = '#1b2748';
const VIOLET = '#7c2ff2';
const VIOLET_DARK = '#5b21b6';
const GOLD = '#e9a813';

export function mazeLayout(level) {
  const pitch = Math.min(MAZE_BOX.w / level.cols, MAZE_BOX.h / level.rows);
  const w = pitch * level.cols;
  const h = pitch * level.rows;
  return {
    pitch,
    ox: MAZE_BOX.x + (MAZE_BOX.w - w) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.h - h) / 2,
    w, h,
  };
}

export function cellCenter(layout, c, r) {
  return [layout.ox + (c + 0.5) * layout.pitch, layout.oy + (r + 0.5) * layout.pitch];
}

function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp((n >> 16) + amt);
  const g = clamp(((n >> 8) & 255) + amt);
  const b = clamp((n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Every wall segment on the grid lines, panels excluded (drawn separately).
function wallSegments(level) {
  const segs = [];
  const panelEdges = new Set(level.panels.map((p) =>
    [cellKey(p.a[0], p.a[1]), cellKey(p.b[0], p.b[1])].sort().join('|')));
  for (let c = 0; c <= level.cols; c++) {
    for (let r = 0; r < level.rows; r++) {
      if (!level.walls.vWall[c][r]) continue;
      if (c > 0 && c < level.cols && panelEdges.has([cellKey(c - 1, r), cellKey(c, r)].sort().join('|'))) continue;
      segs.push({ vert: true, c, r });
    }
  }
  for (let c = 0; c < level.cols; c++) {
    for (let r = 0; r <= level.rows; r++) {
      if (!level.walls.hWall[c][r]) continue;
      if (r > 0 && r < level.rows && panelEdges.has([cellKey(c, r - 1), cellKey(c, r)].sort().join('|'))) continue;
      segs.push({ vert: false, c, r });
    }
  }
  return segs;
}

function segRect(layout, seg, thick, dx = 0, dy = 0, extend = 0) {
  const { pitch, ox, oy } = layout;
  if (seg.vert) {
    const x = ox + seg.c * pitch;
    const y = oy + seg.r * pitch;
    return [x - thick / 2 + dx, y - extend + dy, thick, pitch + extend * 2];
  }
  const x = ox + seg.c * pitch;
  const y = oy + seg.r * pitch;
  return [x - extend + dx, y - thick / 2 + dy, pitch + extend * 2, thick];
}

function drawPaperFloor(ctx, level, layout) {
  const { pitch, ox, oy } = layout;
  const pal = level.palette;
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? pal.floorA : pal.floorB;
      ctx.fillRect(ox + c * pitch, oy + r * pitch, pitch + 1, pitch + 1);
      // paper grain: deterministic fiber speckles
      ctx.fillStyle = 'rgba(146,110,52,0.10)';
      for (let i = 0; i < 5; i++) {
        const gx = ox + (c + hash2(c * 7 + i, r * 13)) * pitch;
        const gy = oy + (r + hash2(c * 11, r * 7 + i)) * pitch;
        ctx.fillRect(gx, gy, 2.2, 1.1);
      }
    }
  }
  // sheet edge: the whole maze is one sheet of paper
  ctx.strokeStyle = 'rgba(120,88,40,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox - 3, oy - 3, layout.w + 6, layout.h + 6);
}

function drawOrigamiWalls(ctx, level, layout) {
  const { pitch } = layout;
  const pal = level.palette;
  const thick = Math.max(9, pitch * 0.25);
  const segs = wallSegments(level);
  const ext = thick / 2;
  // soft drop shadow, down-right
  ctx.fillStyle = 'rgba(96,64,24,0.28)';
  for (const s of segs) ctx.fillRect(...segRect(layout, s, thick, 3.5, 4.5, ext));
  // folded underside face, offset down-right
  ctx.fillStyle = pal.wallDark;
  for (const s of segs) ctx.fillRect(...segRect(layout, s, thick, 2.5, 3, ext));
  // flat top face with warm per-segment tone variation
  for (const s of segs) {
    const tone = (hash2(s.c * 3 + (s.vert ? 1 : 0), s.r * 5) - 0.5) * 17;
    ctx.fillStyle = shade(pal.wall, tone);
    ctx.fillRect(...segRect(layout, s, thick, 0, 0, ext));
  }
  // triangular fold facets on the top face, alternating diagonal
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (const s of segs) {
    const [x, y, w, h] = segRect(layout, s, thick, 0, 0, ext);
    const flip = hash2(s.c + 31, s.r + (s.vert ? 7 : 3)) > 0.5;
    ctx.beginPath();
    if (s.vert) {
      if (flip) { ctx.moveTo(x, y); ctx.lineTo(x + w, y + h * 0.55); ctx.lineTo(x, y + h); }
      else { ctx.moveTo(x + w, y); ctx.lineTo(x, y + h * 0.45); ctx.lineTo(x + w, y + h); }
    } else if (flip) { ctx.moveTo(x, y); ctx.lineTo(x + w * 0.55, y + h); ctx.lineTo(x + w, y); }
    else { ctx.moveTo(x, y + h); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w, y + h); }
    ctx.closePath();
    ctx.fill();
  }
  // center crease: bright ridge line with a dark fold line beside it
  for (const s of segs) {
    const [x, y, w, h] = segRect(layout, s, thick, 0, 0, ext);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    if (s.vert) { ctx.moveTo(x + w / 2 - 1, y + 2); ctx.lineTo(x + w / 2 - 1, y + h - 2); }
    else { ctx.moveTo(x + 2, y + h / 2 - 1); ctx.lineTo(x + w - 2, y + h / 2 - 1); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10,8,40,0.30)';
    ctx.beginPath();
    if (s.vert) { ctx.moveTo(x + w / 2 + 1.6, y + 2); ctx.lineTo(x + w / 2 + 1.6, y + h - 2); }
    else { ctx.moveTo(x + 2, y + h / 2 + 1.6); ctx.lineTo(x + w - 2, y + h / 2 + 1.6); }
    ctx.stroke();
    // bright paper edge on the top-left side
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    if (s.vert) { ctx.moveTo(x + 0.8, y); ctx.lineTo(x + 0.8, y + h); }
    else { ctx.moveTo(x, y + 0.8); ctx.lineTo(x + w, y + 0.8); }
    ctx.stroke();
  }
  drawFoldedCornersAndTabs(ctx, level, layout, thick);
}

function drawFoldedCornersAndTabs(ctx, level, layout, thick) {
  const { pitch, ox, oy } = layout;
  const pal = level.palette;
  // degree of each grid point: 2+ segments = folded corner patch,
  // exactly 1 = dead-end tab tip
  for (let gy = 0; gy <= level.rows; gy++) {
    for (let gx = 0; gx <= level.cols; gx++) {
      const dirs = [];
      if (gy > 0 && level.walls.vWall[gx][gy - 1]) dirs.push([0, -1]);
      if (gy < level.rows && level.walls.vWall[gx][gy]) dirs.push([0, 1]);
      if (gx > 0 && level.walls.hWall[gx - 1][gy]) dirs.push([-1, 0]);
      if (gx < level.cols && level.walls.hWall[gx][gy]) dirs.push([1, 0]);
      if (!dirs.length) continue;
      const x = ox + gx * pitch;
      const y = oy + gy * pitch;
      const half = thick / 2;
      const straightThrough = dirs.length === 2 &&
        dirs[0][0] === -dirs[1][0] && dirs[0][1] === -dirs[1][1];
      if (dirs.length >= 2 && !straightThrough) {
        ctx.fillStyle = shade(pal.wall, 7);
        ctx.fillRect(x - half, y - half, thick, thick);
        ctx.strokeStyle = 'rgba(10,8,40,0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x - half, y - half); ctx.lineTo(x + half, y + half);
        ctx.moveTo(x + half, y - half); ctx.lineTo(x - half, y + half);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.strokeRect(x - half + 0.7, y - half + 0.7, thick - 1.4, thick - 1.4);
      } else {
        // folded tab: triangle tip pointing along the single segment
        const [dx, dy] = dirs[0];
        ctx.fillStyle = pal.wallLight;
        ctx.beginPath();
        ctx.moveTo(x - dy * half, y - dx * half);
        ctx.lineTo(x + dy * half, y + dx * half);
        ctx.lineTo(x + dx * half * 1.15, y + dy * half * 1.15);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,8,40,0.3)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }
}

// ---- fold panels: violet, dotted crease, swap badge; open = folded flap
// plus a lit passage with chevrons so the new route reads at small size ----
function panelGeometry(layout, panel) {
  const [ax, ay] = cellCenter(layout, panel.a[0], panel.a[1]);
  const [bx, by] = cellCenter(layout, panel.b[0], panel.b[1]);
  return { mx: (ax + bx) / 2, my: (ay + by) / 2, vert: panel.a[1] === panel.b[1], ax, ay, bx, by };
}

function drawSwapBadge(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = VIOLET_DARK;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, r * 0.17);
  ctx.lineCap = 'round';
  const w = r * 0.58, gap = r * 0.34;
  // two opposing arrows
  ctx.beginPath();
  ctx.moveTo(x - w, y - gap); ctx.lineTo(x + w, y - gap);
  ctx.moveTo(x + w * 0.45, y - gap - r * 0.3); ctx.lineTo(x + w, y - gap); ctx.lineTo(x + w * 0.45, y - gap + r * 0.3);
  ctx.moveTo(x + w, y + gap); ctx.lineTo(x - w, y + gap);
  ctx.moveTo(x - w * 0.45, y + gap - r * 0.3); ctx.lineTo(x - w, y + gap); ctx.lineTo(x - w * 0.45, y + gap + r * 0.3);
  ctx.stroke();
}

function drawFoldPanels(ctx, level, layout, foldState, nowMs) {
  const { pitch } = layout;
  const thick = Math.max(10, pitch * 0.27);
  for (const panel of level.panels) {
    const g = panelGeometry(layout, panel);
    const recent = foldState.lastPanel === panel && nowMs - foldState.lastFlipAt < 2600;
    if (recent) {
      const t = (nowMs - foldState.lastFlipAt) / 2600;
      const glow = ctx.createRadialGradient(g.mx, g.my, 4, g.mx, g.my, pitch * 1.5);
      glow.addColorStop(0, `rgba(167,110,255,${0.5 * (1 - t)})`);
      glow.addColorStop(1, 'rgba(167,110,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(g.mx - pitch * 1.5, g.my - pitch * 1.5, pitch * 3, pitch * 3);
      ctx.beginPath();
      ctx.arc(g.mx, g.my, pitch * (0.35 + t * 0.75), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(124,47,242,${0.85 * (1 - t)})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    if (!panel.open) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs / 420 + panel.index * 1.7);
      ctx.save();
      ctx.shadowColor = `rgba(124,47,242,${0.45 + pulse * 0.4})`;
      ctx.shadowBlur = 10 + pulse * 9;
      const grad = g.vert
        ? ctx.createLinearGradient(g.mx - thick / 2, 0, g.mx + thick / 2, 0)
        : ctx.createLinearGradient(0, g.my - thick / 2, 0, g.my + thick / 2);
      grad.addColorStop(0, '#9a55ff');
      grad.addColorStop(0.5, VIOLET);
      grad.addColorStop(1, VIOLET_DARK);
      ctx.fillStyle = grad;
      if (g.vert) ctx.fillRect(g.mx - thick / 2, g.my - pitch / 2, thick, pitch);
      else ctx.fillRect(g.mx - pitch / 2, g.my - thick / 2, pitch, thick);
      ctx.restore();
      // white dotted crease across the panel
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.setLineDash([1, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (g.vert) { ctx.moveTo(g.mx, g.my - pitch / 2 + 4); ctx.lineTo(g.mx, g.my + pitch / 2 - 4); }
      else { ctx.moveTo(g.mx - pitch / 2 + 4, g.my); ctx.lineTo(g.mx + pitch / 2 - 4, g.my); }
      ctx.stroke();
      ctx.setLineDash([]);
      drawSwapBadge(ctx, g.mx, g.my, pitch * 0.22);
    } else {
      // open: lit passage, chevrons through it, flap folded to one side
      ctx.fillStyle = 'rgba(196,160,255,0.4)';
      if (g.vert) ctx.fillRect(g.mx - thick * 0.85, g.my - pitch / 2, thick * 1.7, pitch);
      else ctx.fillRect(g.mx - pitch / 2, g.my - thick * 0.85, pitch, thick * 1.7);
      ctx.fillStyle = VIOLET;
      ctx.beginPath();
      if (g.vert) {
        ctx.moveTo(g.mx - thick / 2, g.my - pitch / 2);
        ctx.lineTo(g.mx - thick / 2, g.my + pitch / 2);
        ctx.lineTo(g.mx - thick * 1.5, g.my);
      } else {
        ctx.moveTo(g.mx - pitch / 2, g.my - thick / 2);
        ctx.lineTo(g.mx + pitch / 2, g.my - thick / 2);
        ctx.lineTo(g.mx, g.my - thick * 1.5);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      // chevrons pointing through the passage, both ways
      ctx.strokeStyle = VIOLET_DARK;
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        const cxp = g.vert ? g.mx + s * pitch * 0.3 : g.mx;
        const cyp = g.vert ? g.my : g.my + s * pitch * 0.3;
        const a = pitch * 0.13;
        ctx.beginPath();
        if (g.vert) {
          ctx.moveTo(cxp - s * a, cyp - a); ctx.lineTo(cxp + s * a, cyp); ctx.lineTo(cxp - s * a, cyp + a);
        } else {
          ctx.moveTo(cxp - a, cyp - s * a); ctx.lineTo(cxp, cyp + s * a); ctx.lineTo(cxp + a, cyp - s * a);
        }
        ctx.stroke();
      }
      drawSwapBadge(ctx, g.vert ? g.mx : g.mx + pitch * 0.36, g.vert ? g.my + pitch * 0.36 : g.my, pitch * 0.155);
    }
  }
}

// ---- gold gate ----
function drawGoldGate(ctx, level, layout, birds, nowMs) {
  const { pitch } = layout;
  const [x, y] = cellCenter(layout, level.gate.c, level.gate.r);
  const unlocked = gateIsUnlocked(birds);
  const u = pitch / 58;
  if (unlocked) {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, pitch * 1.25);
    glow.addColorStop(0, `rgba(255,205,60,${0.55 + 0.18 * Math.sin(nowMs / 300)})`);
    glow.addColorStop(1, 'rgba(255,205,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - pitch * 1.25, y - pitch * 1.25, pitch * 2.5, pitch * 2.5);
  }
  ctx.fillStyle = 'rgba(96,64,24,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + pitch * 0.42, pitch * 0.42, pitch * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // pillars and double lintel
  ctx.fillStyle = GOLD;
  ctx.strokeStyle = '#9a6a06';
  ctx.lineWidth = 1.6;
  const pillar = (px) => {
    ctx.beginPath();
    ctx.rect(px - 5 * u, y - pitch * 0.34, 10 * u, pitch * 0.78);
    ctx.fill(); ctx.stroke();
  };
  pillar(x - pitch * 0.3);
  pillar(x + pitch * 0.3);
  ctx.beginPath();
  ctx.rect(x - pitch * 0.46, y - pitch * 0.48, pitch * 0.92, 11 * u);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.rect(x - pitch * 0.38, y - pitch * 0.3, pitch * 0.76, 8 * u);
  ctx.fill(); ctx.stroke();
  if (unlocked) {
    // doors swung open
    ctx.fillStyle = '#f6c945';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + s * pitch * 0.3, y - pitch * 0.2);
      ctx.lineTo(x + s * pitch * 0.47, y - pitch * 0.08);
      ctx.lineTo(x + s * pitch * 0.47, y + pitch * 0.34);
      ctx.lineTo(x + s * pitch * 0.3, y + pitch * 0.44);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.arc(x, y + pitch * 0.02, pitch * 0.21, 0, Math.PI * 2);
    ctx.fillStyle = '#2a2140';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.font = `800 ${Math.round(pitch * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(birdsRemaining(birds)), x, y + pitch * 0.03);
  }
  ctx.fillStyle = '#8a5f04';
  ctx.font = `800 ${Math.round(pitch * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', x, y + pitch * 0.58);
}

// ---- origami birds and crane ----
function drawPaperBird(ctx, x, y, pitch, nowMs, seed) {
  const bob = Math.sin(nowMs / 380 + seed * 2.1) * pitch * 0.045;
  const s = pitch / 58;
  ctx.fillStyle = 'rgba(96,64,24,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + pitch * 0.3, pitch * 0.3, pitch * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(s, s);
  // body diamond
  ctx.fillStyle = '#1fb6c9';
  ctx.strokeStyle = '#0d7d8f';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-24, 8); ctx.lineTo(0, -12); ctx.lineTo(24, 8); ctx.lineTo(0, 18);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // wing facet
  ctx.fillStyle = '#7fe3f0';
  ctx.beginPath();
  ctx.moveTo(-24, 8); ctx.lineTo(0, -12); ctx.lineTo(2, 14);
  ctx.closePath(); ctx.fill();
  // head and beak
  ctx.fillStyle = '#35c8dc';
  ctx.beginPath();
  ctx.moveTo(10, -4); ctx.lineTo(24, -16); ctx.lineTo(20, 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(24, -16); ctx.lineTo(33, -11); ctx.lineTo(21, -8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawCrane(ctx, crane, layout, nowMs) {
  const { pitch } = layout;
  const x = layout.ox + (crane.x + 0.5) * pitch;
  const y = layout.oy + (crane.y + 0.5) * pitch;
  const s = pitch / 58;
  const bob = Math.sin(nowMs / 300) * 2 * s;
  let shakeX = 0, shakeY = 0;
  const bumpAge = nowMs - crane.bumpAt;
  if (bumpAge < 260) {
    const k = Math.sin((bumpAge / 260) * Math.PI) * 5 * s;
    shakeX = crane.bumpDir[0] * k;
    shakeY = crane.bumpDir[1] * k;
  }
  ctx.fillStyle = 'rgba(96,64,24,0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + pitch * 0.4, pitch * 0.4, pitch * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x + shakeX, y + bob + shakeY);
  ctx.scale(crane.facing * s, s);
  ctx.lineJoin = 'round';
  // tail
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.moveTo(-8, 6); ctx.lineTo(-34, -14); ctx.lineTo(-26, 10);
  ctx.closePath(); ctx.fill();
  // body
  ctx.fillStyle = '#e0261c';
  ctx.strokeStyle = '#8f130d';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-26, 12); ctx.lineTo(2, -8); ctx.lineTo(26, 10); ctx.lineTo(0, 20);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // raised wing with fold facet
  ctx.fillStyle = '#f0442e';
  ctx.beginPath();
  ctx.moveTo(-16, 8); ctx.lineTo(-4, -30); ctx.lineTo(12, 4);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(-4, -30); ctx.lineTo(12, 4); ctx.lineTo(0, 6);
  ctx.closePath(); ctx.fill();
  // neck, head, beak
  ctx.fillStyle = '#e0261c';
  ctx.beginPath();
  ctx.moveTo(14, 2); ctx.lineTo(30, -20); ctx.lineTo(36, -6); ctx.lineTo(24, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(32, -18); ctx.lineTo(46, -12); ctx.lineTo(33, -8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(31, -14, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(32, -14, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- explored tint, trail, HUD, side panel, overlays ----
function drawExploredAndTrail(ctx, state, layout) {
  const { level, map } = state;
  const { pitch, ox, oy } = layout;
  ctx.fillStyle = level.palette.explored + 'b3';
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      if (isExplored(map, c, r)) ctx.fillRect(ox + c * pitch + 2, oy + r * pitch + 2, pitch - 4, pitch - 4);
    }
  }
  if (map.trail.length > 1) {
    ctx.strokeStyle = 'rgba(232,116,23,0.85)';
    ctx.lineWidth = Math.max(3, pitch * 0.07);
    ctx.setLineDash([0.1, pitch * 0.24]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    map.trail.forEach(([c, r], i) => {
      const [x, y] = cellCenter(layout, c, r);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function hudStat(ctx, x, label, value, valueColor = '#ffffff') {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#aebadd';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(label, x, 30);
  ctx.fillStyle = valueColor;
  ctx.font = '800 38px system-ui, sans-serif';
  ctx.fillText(value, x, 72);
}

function drawHud(ctx, state) {
  const { level, timer, counters, foldState, birds } = state;
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, VIEW_W, 96);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 96, VIEW_W, 4);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('PAPER FOLD', 22, 44);
  ctx.fillStyle = '#c9d4f2';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(`Level ${state.levelIndex + 1} — ${level.name}`, 22, 74);
  const urgent = timer.remaining <= 20 && state.phase === 'playing';
  hudStat(ctx, 372, 'TIME', formatClock(timer.remaining), urgent ? '#ff7a6b' : '#ffffff');
  ctx.fillStyle = '#aebadd';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('of ' + formatClock(timer.limit), 470, 72);
  hudStat(ctx, 548, 'STEPS', String(counters.steps));
  hudStat(ctx, 668, 'PAPER BIRDS', `${level.birds.length - birdsRemaining(birds)}/${level.birds.length}`);
  hudStat(ctx, 838, 'FLIPS LEFT', String(foldState.flipsLeft), foldState.flipsLeft === 0 ? '#ff7a6b' : '#c99aff');
  ctx.fillStyle = '#aebadd';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`used ${foldState.flipsUsed} · need ${level.requiredFlips}`, 838, 90);
  ctx.textAlign = 'right';
  ctx.fillStyle = gateIsUnlocked(birds) ? '#ffd34d' : '#ffffff';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText(gateIsUnlocked(birds) ? 'Gate open: reach the gold gate!' : 'Gate locked: free the birds', 1258, 40);
  ctx.fillStyle = '#c9d4f2';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Arrows/WASD move · SPACE flips · R restart', 1258, 68);
}

function drawMinimap(ctx, state) {
  const { level, map, crane, birds } = state;
  const x = PANEL_X, y = 142, w = 336, h = 252;
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText('MAP', x, 130);
  ctx.fillStyle = '#6b5a3e';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(`fills as you explore — ${exploredPercent(map)}% explored`, x + 58, 130);
  roundRectPath(ctx, x, y, w, h, 12);
  ctx.fillStyle = '#232038';
  ctx.fill();
  const cw = w / level.cols, ch = h / level.rows;
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      if (!isExplored(map, c, r)) continue;
      ctx.fillStyle = (c + r) % 2 === 0 ? '#8f86c9' : '#7a71b8';
      ctx.fillRect(x + c * cw + 0.5, y + r * ch + 0.5, cw - 1, ch - 1);
    }
  }
  ctx.fillStyle = VIOLET;
  for (const p of level.panels) {
    const px = x + ((p.a[0] + p.b[0]) / 2 + 0.5) * cw;
    const py = y + ((p.a[1] + p.b[1]) / 2 + 0.5) * ch;
    ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#35c8dc';
  for (const b of birds) {
    if (b.taken || !isExplored(map, b.c, b.r)) continue;
    ctx.beginPath(); ctx.arc(x + (b.c + 0.5) * cw, y + (b.r + 0.5) * ch, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  // gate star always marked: the exit is worth finding
  const gx = x + (level.gate.c + 0.5) * cw, gy = y + (level.gate.r + 0.5) * ch;
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 === 0 ? 9 : 4;
    const sx = gx + Math.cos(ang) * rad, sy = gy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0261c';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + (crane.c + 0.5) * cw, y + (crane.r + 0.5) * ch, 6, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineHeight;
}

function drawSidePanel(ctx, state) {
  const { level } = state;
  drawMinimap(ctx, state);
  const x = PANEL_X, y = 412, w = 336, h = 376;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.fillStyle = '#fdf6e3';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,88,40,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = 'left';
  let cy = y + 36;
  ctx.fillStyle = INK;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('OBJECTIVE', x + 20, cy);
  cy += 8;
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = '#3d3654';
  cy = wrapText(ctx, `Free all ${level.birds.length} paper birds, then reach the gold gate in time.`, x + 20, cy + 20, w - 40, 23);
  cy += 14;
  ctx.fillStyle = INK;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('FLIP PANELS', x + 20, cy);
  drawSwapBadge(ctx, x + 44, cy + 34, 17);
  ctx.strokeStyle = VIOLET;
  ctx.lineWidth = 7;
  ctx.setLineDash([1, 9]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 20, cy + 34); ctx.lineTo(x + 70, cy + 34);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillStyle = '#3d3654';
  cy = wrapText(ctx,
    `SPACE beside a dotted panel (or click it) folds the wall open or shut. ` +
    `${level.requiredFlips} bird${level.requiredFlips > 1 ? 's are' : ' is'} sealed behind panels: ` +
    `needs ${level.requiredFlips} flip${level.requiredFlips > 1 ? 's' : ''}, budget ${level.flipBudget}. ` +
    `A fold that would strand a bird is refused.`,
    x + 84, cy + 24, w - 104, 21);
  cy += 16;
  ctx.fillStyle = INK;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('THIS LEVEL', x + 20, cy);
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillStyle = '#3d3654';
  cy = wrapText(ctx, level.blurb, x + 20, cy + 24, w - 40, 21);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = '#6b5a3e';
  ctx.fillText('R restart · P pause · M sound · click to walk', x + 20, y + h - 18);
}

function drawToastAndBanner(ctx, state, nowMs) {
  if (state.toast && nowMs < state.toast.until) {
    const remain = state.toast.until - nowMs;
    const alpha = Math.min(1, remain / 350);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 21px system-ui, sans-serif';
    const w = ctx.measureText(state.toast.text).width + 52;
    const x = (MAZE_BOX.x + MAZE_BOX.w / 2) - w / 2;
    roundRectPath(ctx, x, 726, w, 46, 23);
    ctx.fillStyle = NAVY;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.toast.text, x + w / 2, 750);
    ctx.restore();
  }
  if (nowMs < state.bannerUntil && state.phase === 'playing') {
    const alpha = Math.min(1, (state.bannerUntil - nowMs) / 400);
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRectPath(ctx, 240, 322, 560, 116, 18);
    ctx.fillStyle = 'rgba(255,248,231,0.96)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.font = '900 42px system-ui, sans-serif';
    ctx.fillText(`Level ${state.levelIndex + 1}: ${state.level.name}`, 520, 372);
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillStyle = '#5a4a2e';
    ctx.fillText(state.level.blurb, 520, 406);
    ctx.restore();
  }
}

function statBlock(ctx, x, y, label, value) {
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8a7a52';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = INK;
  ctx.font = '900 36px system-ui, sans-serif';
  ctx.fillText(value, x, y + 40);
}

function drawOverlay(ctx, state) {
  if (state.phase === 'playing') return;
  ctx.fillStyle = 'rgba(24,20,48,0.45)';
  ctx.fillRect(0, 100, VIEW_W, VIEW_H - 100);
  const w = 750, h = state.phase === 'paused' ? 240 : 330;
  const x = (VIEW_W - w) / 2, y = 218;
  roundRectPath(ctx, x, y, w, h, 22);
  ctx.fillStyle = '#fff8e7';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  if (state.phase === 'paused') {
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, y + 96);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#5a4a2e';
    ctx.fillText('Press P to keep folding', VIEW_W / 2, y + 150);
    return;
  }
  if (state.phase === 'lost') {
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText('TIME UP', VIEW_W / 2, y + 92);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#5a4a2e';
    ctx.fillText('The paper birds are still waiting…', VIEW_W / 2, y + 140);
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText('Press R to try this level again', VIEW_W / 2, y + 210);
    return;
  }
  const s = state.winStats;
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(state.phase === 'final' ? 'ALL BIRDS FREE!' : `LEVEL ${state.levelIndex + 1} COMPLETE`, VIEW_W / 2, y + 80);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillStyle = '#5a4a2e';
  ctx.fillText(state.phase === 'final'
    ? 'Every paper bird freed, every fold counted.'
    : 'The gold gate opens — the crane slips through.', VIEW_W / 2, y + 118);
  const labels = state.phase === 'final'
    ? [['TOTAL TIME', formatClock(s.timeUsed)], ['TOTAL STEPS', String(s.steps)], ['BIRDS FREED', String(s.birds)], ['FLIPS USED', String(s.flipsUsed)]]
    : [['TIME', formatClock(s.timeUsed)], ['STEPS', String(s.steps)], ['BIRDS FREED', `${s.birds}/${state.level.birds.length}`], ['FLIPS USED', String(s.flipsUsed)]];
  labels.forEach(([label, value], i) => statBlock(ctx, x + 118 + i * 172, y + 168, label, value));
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#8a7a52';
  ctx.fillText(`Map explored ${s.mapPercent}%`, VIEW_W / 2, y + 252);
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(state.phase === 'final' ? 'Press ENTER to play again' : 'Press ENTER for the next level', VIEW_W / 2, y + 298);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let staticLayer = null;
  let staticKey = '';
  function rebuildStatic(state, layout) {
    staticLayer = document.createElement('canvas');
    staticLayer.width = VIEW_W;
    staticLayer.height = VIEW_H;
    const sctx = staticLayer.getContext('2d');
    sctx.fillStyle = '#f3e9d2';
    sctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawPaperFloor(sctx, state.level, layout);
    drawOrigamiWalls(sctx, state.level, layout);
  }
  return {
    draw(state, nowMs) {
      const layout = mazeLayout(state.level);
      const key = state.levelIndex + '|' + state.level.seedUsed;
      if (key !== staticKey) { staticKey = key; rebuildStatic(state, layout); }
      ctx.drawImage(staticLayer, 0, 0);
      drawExploredAndTrail(ctx, state, layout);
      drawFoldPanels(ctx, state.level, layout, state.foldState, nowMs);
      drawGoldGate(ctx, state.level, layout, state.birds, nowMs);
      state.birds.forEach((bird, i) => {
        const [x, y] = cellCenter(layout, bird.c, bird.r);
        if (!bird.taken) drawPaperBird(ctx, x, y, layout.pitch, nowMs, i);
        else if (nowMs - bird.freedAt < 650) {
          const t = (nowMs - bird.freedAt) / 650;
          ctx.save();
          ctx.globalAlpha = 1 - t;
          drawPaperBird(ctx, x + t * 60, y - t * 110, layout.pitch, nowMs, i);
          ctx.restore();
        }
      });
      drawCrane(ctx, state.crane, layout, nowMs);
      drawHud(ctx, state);
      drawSidePanel(ctx, state);
      drawToastAndBanner(ctx, state, nowMs);
      drawOverlay(ctx, state);
    },
  };
}
