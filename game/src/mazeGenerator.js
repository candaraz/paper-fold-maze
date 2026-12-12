// Maze generation for Paper Fold: seeded backtracker rivers, light braiding,
// and bird placement where some birds are sealed behind fold panels so that
// flipping is a required decision, verified by a minimum-flips solver.

export function makeRng(seed) {
  let s = seed >>> 0;
  return function nextRandom() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { dc: 1, dr: 0 },
  { dc: -1, dr: 0 },
  { dc: 0, dr: 1 },
  { dc: 0, dr: -1 },
];

export function cellKey(c, r) {
  return c + ',' + r;
}

// Walls live on grid lines: vWall[c][r] is the vertical segment on the left
// of cell (c, r) for c in 0..cols; hWall[c][r] is the horizontal segment
// above cell (c, r) for r in 0..rows.
function blankWalls(cols, rows) {
  const vWall = Array.from({ length: cols + 1 }, () => new Array(rows).fill(true));
  const hWall = Array.from({ length: cols }, () => new Array(rows + 1).fill(true));
  return { vWall, hWall };
}

function carveBetween(walls, c, r, dc, dr) {
  if (dc === 1) walls.vWall[c + 1][r] = false;
  else if (dc === -1) walls.vWall[c][r] = false;
  else if (dr === 1) walls.hWall[c][r + 1] = false;
  else walls.hWall[c][r] = false;
}

function wallBetween(walls, c, r, dc, dr) {
  if (dc === 1) return walls.vWall[c + 1][r];
  if (dc === -1) return walls.vWall[c][r];
  if (dr === 1) return walls.hWall[c][r + 1];
  return walls.hWall[c][r];
}

function setWallBetween(walls, c, r, dc, dr, value) {
  if (dc === 1) walls.vWall[c + 1][r] = value;
  else if (dc === -1) walls.vWall[c][r] = value;
  else if (dr === 1) walls.hWall[c][r + 1] = value;
  else walls.hWall[c][r] = value;
}

export function generateMazeRivers(cols, rows, rng, braidChance) {
  const walls = blankWalls(cols, rows);
  const visited = new Set([cellKey(0, rows - 1)]);
  const stack = [[0, rows - 1]];
  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const options = DIRS.filter(({ dc, dr }) => {
      const nc = c + dc, nr = r + dr;
      return nc >= 0 && nr >= 0 && nc < cols && nr < rows && !visited.has(cellKey(nc, nr));
    });
    if (!options.length) { stack.pop(); continue; }
    const { dc, dr } = options[Math.floor(rng() * options.length)];
    carveBetween(walls, c, r, dc, dr);
    visited.add(cellKey(c + dc, r + dr));
    stack.push([c + dc, r + dr]);
  }
  // Braiding: open a few dead ends into loops so route choice matters.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const open = DIRS.filter(({ dc, dr }) => !wallBetween(walls, c, r, dc, dr)).length;
      if (open !== 1 || rng() > braidChance) continue;
      const closed = DIRS.filter(({ dc, dr }) => {
        const nc = c + dc, nr = r + dr;
        return nc >= 0 && nr >= 0 && nc < cols && nr < rows && wallBetween(walls, c, r, dc, dr);
      });
      if (closed.length) {
        const { dc, dr } = closed[Math.floor(rng() * closed.length)];
        carveBetween(walls, c, r, dc, dr);
      }
    }
  }
  return walls;
}

export function reachableCells(level, fromC, fromR, panelOpen) {
  const seen = new Set([cellKey(fromC, fromR)]);
  const queue = [[fromC, fromR]];
  while (queue.length) {
    const [c, r] = queue.shift();
    for (const { dc, dr } of DIRS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= level.cols || nr >= level.rows) continue;
      if (seen.has(cellKey(nc, nr))) continue;
      if (!edgePassable(level, c, r, dc, dr, panelOpen)) continue;
      seen.add(cellKey(nc, nr));
      queue.push([nc, nr]);
    }
  }
  return seen;
}

export function panelOnEdge(level, c, r, dc, dr) {
  return level.panels.find((p) =>
    (p.a[0] === c && p.a[1] === r && p.b[0] === c + dc && p.b[1] === r + dr) ||
    (p.b[0] === c && p.b[1] === r && p.a[0] === c + dc && p.a[1] === r + dr)) || null;
}

export function edgePassable(level, c, r, dc, dr, panelOpen) {
  const panel = panelOnEdge(level, c, r, dc, dr);
  if (panel) return panelOpen(panel);
  return !wallBetween(level.walls, c, r, dc, dr);
}

// Minimum flips needed to free every bird and reach the gate, searching
// position x panel states x collected birds. Returns Infinity when unsolvable.
export function minimumFlipsToWin(level) {
  const birdAt = new Map(level.birds.map((b, i) => [cellKey(b.c, b.r), i]));
  const fullBirds = (1 << level.birds.length) - 1;
  const startBirds = birdAt.has(cellKey(level.start.c, level.start.r))
    ? 1 << birdAt.get(cellKey(level.start.c, level.start.r)) : 0;
  const openByMask = (mask) => (panel) => !!(mask & (1 << panel.index));
  const seen = new Map();
  const heap = [{ c: level.start.c, r: level.start.r, mask: 0, birds: startBirds, flips: 0, cost: 0 }];
  seen.set(`${level.start.c},${level.start.r},0,${startBirds}`, 0);
  const heapPush = (n) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].cost <= heap[i].cost) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const heapPop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let smallest = i;
        if (l < heap.length && heap[l].cost < heap[smallest].cost) smallest = l;
        if (r < heap.length && heap[r].cost < heap[smallest].cost) smallest = r;
        if (smallest === i) break;
        [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
        i = smallest;
      }
    }
    return top;
  };
  while (heap.length) {
    const cur = heapPop();
    if (cur.birds === fullBirds && cur.c === level.gate.c && cur.r === level.gate.r) return cur.flips;
    const push = (n) => {
      const k = `${n.c},${n.r},${n.mask},${n.birds}`;
      if (seen.has(k) && seen.get(k) <= n.cost) return;
      seen.set(k, n.cost);
      heapPush(n);
    };
    for (const { dc, dr } of DIRS) {
      const nc = cur.c + dc, nr = cur.r + dr;
      if (nc < 0 || nr < 0 || nc >= level.cols || nr >= level.rows) continue;
      if (!edgePassable(level, cur.c, cur.r, dc, dr, openByMask(cur.mask))) continue;
      let birds = cur.birds;
      if (birdAt.has(cellKey(nc, nr))) birds |= 1 << birdAt.get(cellKey(nc, nr));
      push({ c: nc, r: nr, mask: cur.mask, birds, flips: cur.flips, cost: cur.cost + 1 });
    }
    for (const panel of level.panels) {
      const adjacent = (panel.a[0] === cur.c && panel.a[1] === cur.r) ||
        (panel.b[0] === cur.c && panel.b[1] === cur.r);
      if (!adjacent) continue;
      const nmask = cur.mask ^ (1 << panel.index);
      // The game's guard refuses only a fold that strands a bird or the gate
      // beyond every future fold: reachability is judged with all other
      // panels treated as openable, so sealed birds can be freed in sequence.
      // Opening a panel can never strand anything, so only closings check.
      if (cur.mask & (1 << panel.index)) {
        const reach = reachableCells(level, cur.c, cur.r,
          (p) => p.index !== panel.index || !!(nmask & (1 << p.index)));
        let ok = reach.has(cellKey(level.gate.c, level.gate.r));
        level.birds.forEach((b, i) => {
          if (!(cur.birds & (1 << i)) && !reach.has(cellKey(b.c, b.r))) ok = false;
        });
        if (!ok) continue;
      }
      push({ c: cur.c, r: cur.r, mask: nmask, birds: cur.birds, flips: cur.flips + 1, cost: cur.cost + 40 });
    }
  }
  return Infinity;
}

function distancesFrom(level, sc, sr) {
  const dist = new Map([[cellKey(sc, sr), 0]]);
  const queue = [[sc, sr]];
  while (queue.length) {
    const [c, r] = queue.shift();
    for (const { dc, dr } of DIRS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= level.cols || nr >= level.rows) continue;
      if (dist.has(cellKey(nc, nr))) continue;
      if (wallBetween(level.walls, c, r, dc, dr)) continue;
      dist.set(cellKey(nc, nr), dist.get(cellKey(c, r)) + 1);
      queue.push([nc, nr]);
    }
  }
  return dist;
}

// Seal a small region around a bird: wall off every open boundary edge except
// one, which becomes a fold panel. The bird is then reachable only by flipping.
function sealBirdBehindPanel(level, bird, rng, maxRegion) {
  const forbidden = new Set([
    cellKey(level.start.c, level.start.r),
    cellKey(level.gate.c, level.gate.r),
  ]);
  const region = new Set([cellKey(bird.c, bird.r)]);
  const frontier = [[bird.c, bird.r]];
  while (frontier.length && region.size < maxRegion) {
    const [c, r] = frontier.shift();
    // Fisher-Yates with the seeded rng: identical in every JS engine,
    // unlike a random-comparator sort whose call order is engine-defined.
    const shuffled = [...DIRS];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (const { dc, dr } of shuffled) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= level.cols || nr >= level.rows) continue;
      if (region.has(cellKey(nc, nr)) || forbidden.has(cellKey(nc, nr))) continue;
      if (wallBetween(level.walls, c, r, dc, dr)) continue;
      if (panelOnEdge(level, c, r, dc, dr)) continue;
      region.add(cellKey(nc, nr));
      frontier.push([nc, nr]);
      if (region.size >= maxRegion) break;
    }
  }
  const boundary = [];
  for (const k of region) {
    const [c, r] = k.split(',').map(Number);
    for (const { dc, dr } of DIRS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= level.cols || nr >= level.rows) continue;
      if (region.has(cellKey(nc, nr))) continue;
      if (wallBetween(level.walls, c, r, dc, dr)) continue;
      if (panelOnEdge(level, c, r, dc, dr)) return false;
      boundary.push({ c, r, dc, dr });
    }
  }
  if (!boundary.length || boundary.length > 5) return false;
  const chosen = boundary[Math.floor(rng() * boundary.length)];
  for (const e of boundary) {
    if (e !== chosen) setWallBetween(level.walls, e.c, e.r, e.dc, e.dr, true);
  }
  setWallBetween(level.walls, chosen.c, chosen.r, chosen.dc, chosen.dr, true);
  level.panels.push({
    index: level.panels.length,
    a: [chosen.c, chosen.r],
    b: [chosen.c + chosen.dc, chosen.r + chosen.dr],
    open: false,
    required: true,
  });
  return true;
}

// A decoy panel turns an ordinary wall into a foldable shortcut. It must not
// reduce the number of flips the level truly requires.
function addDecoyPanel(level, rng, requiredFlips) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const c = 1 + Math.floor(rng() * (level.cols - 2));
    const r = 1 + Math.floor(rng() * (level.rows - 2));
    const { dc, dr } = DIRS[Math.floor(rng() * DIRS.length)];
    if (!wallBetween(level.walls, c, r, dc, dr)) continue;
    if (panelOnEdge(level, c, r, dc, dr)) continue;
    const panel = {
      index: level.panels.length,
      a: [c, r],
      b: [c + dc, r + dr],
      open: false,
      required: false,
    };
    level.panels.push(panel);
    if (minimumFlipsToWin(level) === requiredFlips) return true;
    level.panels.pop();
  }
  return false;
}

export const LEVEL_PLANS = [
  { name: 'First Fold', cols: 15, rows: 11, birds: 2, requiredFlips: 1, flipBudget: 3, decoys: 2, braid: 0.35, timeLimit: 150, seed: 1201,
    palette: { wall: '#46539e', wallDark: '#2e3870', wallLight: '#6d7cc4', floorA: '#f7efdb', floorB: '#f1e5c8', explored: '#fbe9ae' },
    blurb: 'Learn the fold: one bird waits behind a dotted panel.' },
  { name: 'Longer Rivers', cols: 17, rows: 12, birds: 3, requiredFlips: 1, flipBudget: 3, decoys: 2, braid: 0.3, timeLimit: 180, seed: 2407,
    palette: { wall: '#1f6f6b', wallDark: '#144c49', wallLight: '#3f9a94', floorA: '#f6efdc', floorB: '#eee2c6', explored: '#fbe9ae' },
    blurb: 'Longer winding rivers, three birds to gather.' },
  { name: 'Tight Creases', cols: 17, rows: 13, birds: 3, requiredFlips: 2, flipBudget: 3, decoys: 2, braid: 0.18, timeLimit: 210, seed: 3611,
    palette: { wall: '#8e2f4f', wallDark: '#611f36', wallLight: '#b85a7d', floorA: '#f8efdd', floorB: '#f2e4c9', explored: '#fbe9ae' },
    blurb: 'Two birds are sealed away: every fold counts.' },
  { name: 'Deep Forest Fold', cols: 19, rows: 13, birds: 4, requiredFlips: 2, flipBudget: 3, decoys: 3, braid: 0.22, timeLimit: 240, seed: 4813,
    palette: { wall: '#2e5d3a', wallDark: '#1d4027', wallLight: '#4f8a5f', floorA: '#f5eed9', floorB: '#ecdfc2', explored: '#fbe9ae' },
    blurb: 'A forest of folded walls; choose your folds well.' },
  { name: 'The Gold Gate', cols: 19, rows: 14, birds: 4, requiredFlips: 3, flipBudget: 4, decoys: 3, braid: 0.15, timeLimit: 270, seed: 6029,
    palette: { wall: '#3c4a6b', wallDark: '#27324c', wallLight: '#5d6f96', floorA: '#f7efdb', floorB: '#f0e3c4', explored: '#fbe9ae' },
    blurb: 'Three sealed birds stand between you and the gate.' },
];

export function tryBuildLevel(plan, seed) {
  const rng = makeRng(seed);
  const walls = generateMazeRivers(plan.cols, plan.rows, rng, plan.braid);
  const level = {
    ...plan,
    walls,
    panels: [],
    start: { c: 0, r: plan.rows - 1 },
    gate: { c: plan.cols - 1, r: 0 },
    birds: [],
  };
  const dist = distancesFrom(level, level.start.c, level.start.r);
  const candidates = [];
  for (let r = 0; r < plan.rows; r++) {
    for (let c = 0; c < plan.cols; c++) {
      if ((c === level.start.c && r === level.start.r) || (c === level.gate.c && r === level.gate.r)) continue;
      const d = dist.get(cellKey(c, r)) ?? 0;
      if (d >= 6) candidates.push({ c, r, d: d + rng() * 6 });
    }
  }
  candidates.sort((a, b) => b.d - a.d);
  for (const cand of candidates) {
    if (level.birds.length >= plan.birds) break;
    if (level.birds.some((b) => Math.abs(b.c - cand.c) + Math.abs(b.r - cand.r) < 5)) continue;
    level.birds.push({ c: cand.c, r: cand.r, taken: false });
  }
  if (level.birds.length < plan.birds) return null;
  // Seal the farthest birds first so required flips guard real journeys.
  const sealOrder = [...level.birds].sort((a, b) =>
    (dist.get(cellKey(b.c, b.r)) ?? 0) - (dist.get(cellKey(a.c, a.r)) ?? 0));
  let sealed = 0;
  for (const bird of sealOrder) {
    if (sealed >= plan.requiredFlips) break;
    if (sealBirdBehindPanel(level, bird, rng, 5 + Math.floor(rng() * 4))) sealed++;
  }
  if (sealed < plan.requiredFlips) return null;
  if (minimumFlipsToWin(level) !== plan.requiredFlips) return null;
  for (let i = 0; i < plan.decoys; i++) addDecoyPanel(level, rng, plan.requiredFlips);
  if (minimumFlipsToWin(level) !== plan.requiredFlips) return null;
  level.seedUsed = seed;
  return level;
}

// Deterministic per level: search seeds until the design invariants hold
// (birds sealed behind panels, exact required flips, budget leaves slack).
export function buildLevel(plan) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const level = tryBuildLevel(plan, plan.seed + attempt * 7919);
    if (level) return level;
  }
  throw new Error('could not build level ' + plan.name);
}

export function buildAllLevels() {
  return LEVEL_PLANS.map((plan) => buildLevel(plan));
}
