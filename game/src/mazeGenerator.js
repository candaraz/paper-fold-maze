// Maze generation: recursive-backtracker "rivers" with light braiding,
// so corridors wind in long readable sweeps and a few loops make route
// choice real. Everything is seeded, so every level is reproducible.

export function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DIRECTIONS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function cellKey(x, y) {
  return x + "," + y;
}

function blankCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true } });
    }
  }
  return cells;
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

function carveBetween(maze, a, b) {
  for (const dir of DIRECTIONS) {
    if (a.x + dir.dx === b.x && a.y + dir.dy === b.y) {
      a.walls[dir.wall] = false;
      b.walls[dir.opposite] = false;
    }
  }
}

function wallBetween(maze, a, b, present) {
  for (const dir of DIRECTIONS) {
    if (a.x + dir.dx === b.x && a.y + dir.dy === b.y) {
      a.walls[dir.wall] = present;
      b.walls[dir.opposite] = present;
    }
  }
}

export function setWallBetween(maze, a, b, present) {
  wallBetween(maze, a, b, present);
}

function carveBacktrackerRivers(maze, random) {
  const visited = new Set();
  const stack = [cellAt(maze, 0, maze.rows - 1)];
  visited.add(cellKey(stack[0].x, stack[0].y));
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRECTIONS) {
      const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
      if (next && !visited.has(cellKey(next.x, next.y))) options.push(next);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(random() * options.length)];
    carveBetween(maze, current, next);
    visited.add(cellKey(next.x, next.y));
    stack.push(next);
  }
}

function openWallCount(cell) {
  let count = 0;
  for (const dir of DIRECTIONS) if (!cell.walls[dir.wall]) count += 1;
  return count;
}

function braidDeadEndsIntoLoops(maze, random, braidFraction) {
  const deadEnds = maze.cells.filter((cell) => openWallCount(cell) === 1);
  for (const cell of deadEnds) {
    if (random() > braidFraction) continue;
    const closed = DIRECTIONS.filter((dir) => {
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      return next && cell.walls[dir.wall];
    });
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(random() * closed.length)];
    carveBetween(maze, cell, cellAt(maze, cell.x + dir.dx, cell.y + dir.dy));
  }
}

export function openNeighbours(maze, cell) {
  const result = [];
  for (const dir of DIRECTIONS) {
    if (cell.walls[dir.wall]) continue;
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    if (next) result.push({ cell: next, dir });
  }
  return result;
}

export function distancesFrom(maze, start) {
  const dist = new Map();
  const queue = [start];
  dist.set(cellKey(start.x, start.y), 0);
  while (queue.length > 0) {
    const current = queue.shift();
    const d = dist.get(cellKey(current.x, current.y));
    for (const { cell } of openNeighbours(maze, current)) {
      const key = cellKey(cell.x, cell.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(cell);
      }
    }
  }
  return dist;
}

export function shortestPath(maze, start, goal) {
  const cameFrom = new Map();
  const queue = [start];
  cameFrom.set(cellKey(start.x, start.y), null);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === goal.x && current.y === goal.y) break;
    for (const { cell } of openNeighbours(maze, current)) {
      const key = cellKey(cell.x, cell.y);
      if (!cameFrom.has(key)) {
        cameFrom.set(key, current);
        queue.push(cell);
      }
    }
  }
  if (!cameFrom.has(cellKey(goal.x, goal.y))) return null;
  const path = [];
  let node = goal;
  while (node) {
    path.push(node);
    node = cameFrom.get(cellKey(node.x, node.y));
  }
  return path.reverse();
}

function farthestCell(maze, dist, exclude) {
  let best = null;
  let bestDist = -1;
  for (const cell of maze.cells) {
    if (exclude.has(cellKey(cell.x, cell.y))) continue;
    const d = dist.get(cellKey(cell.x, cell.y));
    if (d !== undefined && d > bestDist) {
      best = cell;
      bestDist = d;
    }
  }
  return best;
}

function placePaperBirds(maze, random, count, start, exit) {
  const dist = distancesFrom(maze, start);
  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  const birds = [];
  // Birds prefer deep dead ends: detours worth taking, visible in pockets.
  const candidates = maze.cells
    .filter((cell) => !taken.has(cellKey(cell.x, cell.y)))
    .map((cell) => ({
      cell,
      score: (dist.get(cellKey(cell.x, cell.y)) || 0)
        + (openWallCount(cell) === 1 ? 14 : 0)
        + random() * 6,
    }))
    .sort((a, b) => b.score - a.score);
  for (const { cell } of candidates) {
    if (birds.length >= count) break;
    const tooClose = birds.some(
      (bird) => Math.abs(bird.x - cell.x) + Math.abs(bird.y - cell.y) < 5,
    );
    if (tooClose) continue;
    birds.push({ x: cell.x, y: cell.y, collected: false });
    taken.add(cellKey(cell.x, cell.y));
  }
  return birds;
}

function chooseFoldPanels(maze, random, level, start, exit) {
  const distFromStart = distancesFrom(maze, start);
  const panels = [];
  const usedEdges = new Set();
  const edgeKey = (a, b) => [cellKey(a.x, a.y), cellKey(b.x, b.y)].sort().join("|");

  // Teaching panel: a closed wall touching the start cell, so the very
  // first flip is one step away and its benefit is immediate. If the
  // start cell is open on two sides, fold one passage shut instead —
  // after proving the flock and gate stay reachable the other way —
  // so the teaching panel still touches the start.
  let teachingPlaced = false;
  for (const dir of DIRECTIONS) {
    const next = cellAt(maze, start.x + dir.dx, start.y + dir.dy);
    if (next && start.walls[dir.wall]) {
      panels.push({ ax: start.x, ay: start.y, bx: next.x, by: next.y, open: false, teaching: true });
      usedEdges.add(edgeKey(start, next));
      teachingPlaced = true;
      break;
    }
  }
  if (!teachingPlaced) {
    for (const dir of DIRECTIONS) {
      const next = cellAt(maze, start.x + dir.dx, start.y + dir.dy);
      if (!next || start.walls[dir.wall]) continue;
      setWallBetween(maze, start, next, true);
      const dist = distancesFrom(maze, start);
      const stillSolvable = maze.birds.every((bird) => dist.has(cellKey(bird.x, bird.y)))
        && dist.has(cellKey(exit.x, exit.y));
      if (stillSolvable) {
        panels.push({ ax: start.x, ay: start.y, bx: next.x, by: next.y, open: false, teaching: true });
        usedEdges.add(edgeKey(start, next));
        teachingPlaced = true;
        break;
      }
      setWallBetween(maze, start, next, false);
    }
  }

  // Shortcut panels: closed walls whose two sides are far apart by foot,
  // so flipping one visibly rebuilds the route.
  const closedWalls = [];
  for (const cell of maze.cells) {
    for (const dir of [DIRECTIONS[1], DIRECTIONS[2]]) {
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      if (next && cell.walls[dir.wall] && !usedEdges.has(edgeKey(cell, next))) {
        // Two cells side by side on paper but far apart by foot make
        // the best shortcut fold.
        const byFoot = Math.abs(
          (distFromStart.get(cellKey(cell.x, cell.y)) || 0)
          - (distFromStart.get(cellKey(next.x, next.y)) || 0),
        );
        closedWalls.push({ a: cell, b: next, value: byFoot + random() * 4 });
      }
    }
  }
  closedWalls.sort((p, q) => q.value - p.value);
  for (const { a, b } of closedWalls) {
    if (panels.length >= level.panels) break;
    const crowded = panels.some(
      (panel) => Math.abs(panel.ax - a.x) + Math.abs(panel.ay - a.y) < 4,
    );
    if (crowded) continue;
    panels.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, open: false, teaching: false });
    usedEdges.add(edgeKey(a, b));
  }

  // From level 2, one panel starts open on the solution path: closing it
  // behind you is powerful, and the solvability check guards the flock.
  if (level.panels >= 4) {
    const path = shortestPath(maze, start, exit);
    if (path && path.length > 8) {
      const mid = Math.floor(path.length / 2);
      const a = path[mid];
      const b = path[mid + 1];
      if (a && b && !usedEdges.has(edgeKey(a, b))) {
        panels.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, open: true, teaching: false });
      }
    }
  }
  panels.forEach((panel, index) => { panel.id = index; });
  return panels;
}

export function generateFoldedMaze(level) {
  const random = makeSeededRandom(level.seed);
  const maze = {
    cols: level.cols,
    rows: level.rows,
    cells: blankCells(level.cols, level.rows),
  };
  carveBacktrackerRivers(maze, random);
  braidDeadEndsIntoLoops(maze, random, level.braid);

  const start = cellAt(maze, 0, level.rows - 1);
  const distFromStart = distancesFrom(maze, start);
  // The gold gate sits far from the start in the top-right region,
  // inset one row from the border so the whole gate stays in frame.
  let exit = null;
  let exitDist = -1;
  for (const cell of maze.cells) {
    if (cell.y < 1 || cell.y > 3 || cell.x < level.cols - 4) continue;
    const d = distFromStart.get(cellKey(cell.x, cell.y)) || 0;
    if (d > exitDist) {
      exit = cell;
      exitDist = d;
    }
  }
  if (!exit) {
    exit = farthestCell(maze, distFromStart, new Set([cellKey(start.x, start.y)]));
  }

  maze.start = { x: start.x, y: start.y };
  maze.exit = { x: exit.x, y: exit.y };
  maze.birds = placePaperBirds(maze, random, level.birds, start, exit);
  maze.panels = chooseFoldPanels(maze, random, level, start, exit);
  return maze;
}
