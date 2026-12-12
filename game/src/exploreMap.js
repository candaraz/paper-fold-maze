// The filling map: territory the crane has walked fills in bright,
// cells it has merely seen stay dim, and the rest is dark paper.
// The explored percentage proves the map fills as you go.

import { cellKey, cellAt, DIRECTIONS } from "./mazeGenerator.js";

export function createExploreMap(maze) {
  return {
    visited: new Set(),
    seen: new Set(),
    total: maze.cols * maze.rows,
  };
}

export function markExplored(map, maze, cell) {
  map.visited.add(cellKey(cell.x, cell.y));
  map.seen.add(cellKey(cell.x, cell.y));
  for (const dir of DIRECTIONS) {
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    if (next) map.seen.add(cellKey(next.x, next.y));
  }
}

export function exploredFraction(map) {
  return map.visited.size / map.total;
}

export function exploredPercent(map) {
  return Math.round(exploredFraction(map) * 100);
}
