// Fold panels: the dotted violet wall segments the crane can flip.
// A flip toggles one panel between wall and passage and spends flip budget.
// The solvability guard refuses a closing fold that would strand an
// uncollected bird or the gate beyond every future fold, so the player can
// waste budget but can never soft-lock a level.
import { cellKey, edgePassable, reachableCells } from './mazeGenerator.js';

export function createFoldState(level) {
  return { flipsLeft: level.flipBudget, flipsUsed: 0, lastFlipAt: -Infinity, lastPanel: null };
}

export function panelBetween(level, c, r, dc, dr) {
  return level.panels.find((p) =>
    (p.a[0] === c && p.a[1] === r && p.b[0] === c + dc && p.b[1] === r + dr) ||
    (p.b[0] === c && p.b[1] === r && p.a[0] === c + dc && p.a[1] === r + dr)) || null;
}

export function panelsBesideCrane(level, c, r) {
  return level.panels.filter((p) =>
    (p.a[0] === c && p.a[1] === r) || (p.b[0] === c && p.b[1] === r));
}

// Would closing this panel strand a bird or the gate for good? Reachability
// is judged with every other panel treated as openable: only a fold that no
// sequence of future flips can undo is refused.
export function closingFoldWouldStrand(level, panel, crane, uncollectedBirds) {
  if (!panel.open) return false;
  const reach = reachableCells(level, crane.c, crane.r,
    (p) => p.index !== panel.index ? true : false);
  if (!reach.has(cellKey(level.gate.c, level.gate.r))) return true;
  return uncollectedBirds.some((b) => !reach.has(cellKey(b.c, b.r)));
}

export function tryFlipFold(level, foldState, panel, crane, uncollectedBirds, nowMs) {
  if (!panel) return { ok: false, reason: 'no-panel' };
  if (foldState.flipsLeft <= 0) return { ok: false, reason: 'no-flips-left' };
  if (closingFoldWouldStrand(level, panel, crane, uncollectedBirds)) {
    return { ok: false, reason: 'would-strand' };
  }
  panel.open = !panel.open;
  foldState.flipsLeft--;
  foldState.flipsUsed++;
  foldState.lastFlipAt = nowMs;
  foldState.lastPanel = panel;
  return { ok: true, opened: panel.open };
}

// Passability view used by movement and pathfinding: panels by live state.
export function livePanelOpen(panel) {
  return panel.open;
}

export function craneCanStep(level, c, r, dc, dr) {
  return edgePassable(level, c, r, dc, dr, livePanelOpen);
}
