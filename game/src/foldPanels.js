// Fold panels: the one signature mechanic. A panel is a wall segment
// the crane can flip — closed becomes an open passage, open folds shut
// behind you. Flips are limited, and every flip is connectivity-tested
// first: a fold that would strand a paper bird or seal the gold gate
// is refused, so the maze can never soft-lock.

import { cellAt, distancesFrom, cellKey, setWallBetween } from "./mazeGenerator.js";

export function panelCells(maze, panel) {
  return {
    a: cellAt(maze, panel.ax, panel.ay),
    b: cellAt(maze, panel.bx, panel.by),
  };
}

export function routeStillSolvable(maze, playerCell) {
  // After a flip, the crane must still reach every uncollected bird
  // and the exit. This is the connectivity test run before any fold.
  const dist = distancesFrom(maze, playerCell);
  for (const bird of maze.birds) {
    if (!bird.collected && !dist.has(cellKey(bird.x, bird.y))) return false;
  }
  return dist.has(cellKey(maze.exit.x, maze.exit.y));
}

export function tryFlipPanel(maze, panel, playerCell) {
  const { a, b } = panelCells(maze, panel);
  const wasOpen = panel.open;
  // Apply tentatively, test connectivity, roll back if it strands anyone.
  setWallBetween(maze, a, b, wasOpen);
  panel.open = !wasOpen;
  if (!routeStillSolvable(maze, playerCell)) {
    setWallBetween(maze, a, b, !wasOpen);
    panel.open = wasOpen;
    return { flipped: false, reason: "That fold would trap a paper bird!" };
  }
  return {
    flipped: true,
    reason: panel.open ? "Fold opened a new passage" : "Fold closed behind you",
  };
}

export function panelBeside(maze, cell, dir) {
  const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
  if (!next) return null;
  return maze.panels.find((panel) => (
    (panel.ax === cell.x && panel.ay === cell.y && panel.bx === next.x && panel.by === next.y)
    || (panel.bx === cell.x && panel.by === cell.y && panel.ax === next.x && panel.ay === next.y)
  )) || null;
}

export function nearestPanel(maze, cell) {
  let best = null;
  let bestDist = Infinity;
  for (const panel of maze.panels) {
    const d = Math.min(
      Math.abs(panel.ax - cell.x) + Math.abs(panel.ay - cell.y),
      Math.abs(panel.bx - cell.x) + Math.abs(panel.by - cell.y),
    );
    if (d < bestDist) {
      best = panel;
      bestDist = d;
    }
  }
  return best;
}

export function adjacentPanels(maze, cell) {
  return maze.panels.filter((panel) => (
    (panel.ax === cell.x && panel.ay === cell.y)
    || (panel.bx === cell.x && panel.by === cell.y)
  ));
}
