// Explore map: the minimap fills in as the crane explores. A cell counts as
// explored when the crane stands in it or can see into it through an open
// edge, so flipping a panel open also reveals what waits beyond it.
import { DIRS, cellKey, edgePassable } from './mazeGenerator.js';
import { livePanelOpen } from './foldPanels.js';

export function createExploreMap(cols, rows) {
  return { cols, rows, seen: new Set(), trail: [] };
}

export function markExplored(map, level, c, r) {
  map.seen.add(cellKey(c, r));
  for (const { dc, dr } of DIRS) {
    const nc = c + dc, nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= map.cols || nr >= map.rows) continue;
    if (edgePassable(level, c, r, dc, dr, livePanelOpen)) map.seen.add(cellKey(nc, nr));
  }
  const last = map.trail[map.trail.length - 1];
  if (!last || last[0] !== c || last[1] !== r) map.trail.push([c, r]);
}

export function exploredPercent(map) {
  return Math.round((map.seen.size / (map.cols * map.rows)) * 100);
}

export function isExplored(map, c, r) {
  return map.seen.has(cellKey(c, r));
}
