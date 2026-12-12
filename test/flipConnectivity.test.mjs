// Flip connectivity test for Paper Fold v2 candidate.
// Invariants under test, per level:
//  1. Design: minimum flips to win equals the level's required flips, the
//     budget leaves slack but stays tight, and sealed birds are unreachable
//     with every panel closed (flipping is mandatory, not decorative).
//  2. Guard: across thousands of random flip sequences (including wasteful
//     flips and budget exhaustion), every flip the game accepts leaves all
//     uncollected birds and the gate reachable through some sequence of
//     future folds — no soft-lock is ever created.
//  3. Restart determinism: rebuilding a level yields identical walls,
//     panels, birds, start and gate.
import {
  LEVEL_PLANS, buildLevel, minimumFlipsToWin, reachableCells, cellKey, makeRng, DIRS, edgePassable,
} from '../game/src/mazeGenerator.js';
import { createFoldState, tryFlipFold, closingFoldWouldStrand } from '../game/src/foldPanels.js';
import { createPaperBirds, uncollectedBirds } from '../game/src/paperBirds.js';

// Full state-space solvability from an arbitrary mid-run state, ignoring
// remaining budget (waste can force a restart; the guard's job is to make
// structural soft-locks impossible).
function fullySolvable(level, crane, birds) {
  const birdIndex = new Map(birds.map((b, i) => [cellKey(b.c, b.r), i]));
  const fullBirds = (1 << birds.length) - 1;
  let startBirds = 0;
  birds.forEach((b, i) => { if (b.taken) startBirds |= 1 << i; });
  const startMask = level.panels.reduce((m, p, i) => m | (p.open ? 1 << i : 0), 0);
  const seen = new Set([`${crane.c},${crane.r},${startMask},${startBirds}`]);
  const queue = [{ c: crane.c, r: crane.r, mask: startMask, birds: startBirds }];
  while (queue.length) {
    const cur = queue.pop();
    if (cur.birds === fullBirds && cur.c === level.gate.c && cur.r === level.gate.r) return true;
    const openByMask = (p) => !!(cur.mask & (1 << p.index));
    for (const { dc, dr } of DIRS) {
      const nc = cur.c + dc, nr = cur.r + dr;
      if (nc < 0 || nr < 0 || nc >= level.cols || nr >= level.rows) continue;
      if (!edgePassable(level, cur.c, cur.r, dc, dr, openByMask)) continue;
      let nb = cur.birds;
      if (birdIndex.has(cellKey(nc, nr))) nb |= 1 << birdIndex.get(cellKey(nc, nr));
      const k = `${nc},${nr},${cur.mask},${nb}`;
      if (!seen.has(k)) { seen.add(k); queue.push({ c: nc, r: nr, mask: cur.mask, birds: nb }); }
    }
    for (const panel of level.panels) {
      const adjacent = (panel.a[0] === cur.c && panel.a[1] === cur.r) ||
        (panel.b[0] === cur.c && panel.b[1] === cur.r);
      if (!adjacent) continue;
      const nmask = cur.mask ^ (1 << panel.index);
      if (cur.mask & (1 << panel.index)) {
        const reach = reachableCells(level, cur.c, cur.r,
          (p) => p.index !== panel.index);
        let ok = reach.has(cellKey(level.gate.c, level.gate.r));
        birds.forEach((b, i) => {
          if (!(cur.birds & (1 << i)) && !reach.has(cellKey(b.c, b.r))) ok = false;
        });
        if (!ok) continue;
      }
      const k = `${cur.c},${cur.r},${nmask},${cur.birds}`;
      if (!seen.has(k)) { seen.add(k); queue.push({ c: cur.c, r: cur.r, mask: nmask, birds: cur.birds }); }
    }
  }
  return false;
}

let failures = 0;
function check(condition, message) {
  if (!condition) {
    failures++;
    console.error('FAIL:', message);
  }
}

const totals = { sequences: 0, attempts: 0, accepted: 0, refusedStrand: 0, refusedBudget: 0, invariantChecks: 0, solvabilityChecks: 0 };

for (const plan of LEVEL_PLANS) {
  const level = buildLevel(plan);
  const minFlips = minimumFlipsToWin(level);
  check(minFlips === plan.requiredFlips,
    `${plan.name}: minimum flips ${minFlips} !== required ${plan.requiredFlips}`);
  check(level.flipBudget > plan.requiredFlips && level.flipBudget <= plan.requiredFlips + 2,
    `${plan.name}: budget ${level.flipBudget} not tight slack over required ${plan.requiredFlips}`);
  const closedReach = reachableCells(level, level.start.c, level.start.r, () => false);
  const sealedBirds = level.birds.filter((b) => !closedReach.has(cellKey(b.c, b.r))).length;
  check(sealedBirds >= plan.requiredFlips,
    `${plan.name}: only ${sealedBirds} birds sealed behind panels, required flips ${plan.requiredFlips}`);
  check(closedReach.has(cellKey(level.gate.c, level.gate.r)) || plan.requiredFlips > 0,
    `${plan.name}: gate unreachable with panels closed and no flips required`);

  // restart determinism
  const rebuilt = buildLevel(plan);
  const fingerprint = (l) => JSON.stringify({
    v: l.walls.vWall, h: l.walls.hWall, panels: l.panels.map((p) => [p.a, p.b]),
    birds: l.birds, start: l.start, gate: l.gate, seed: l.seedUsed,
  });
  check(fingerprint(level) === fingerprint(rebuilt), `${plan.name}: rebuild not deterministic`);

  // random flip sequences with a wandering crane and partial bird collection
  const rng = makeRng(plan.seed * 31 + 7);
  const sequences = 800;
  for (let seq = 0; seq < sequences; seq++) {
    level.panels.forEach((p) => { p.open = false; });
    const foldState = createFoldState(level);
    const birds = createPaperBirds(level);
    // randomly pre-collect some birds, as mid-run states would
    birds.forEach((b) => { if (rng() < 0.3) b.taken = true; });
    const crane = { c: Math.floor(rng() * level.cols), r: Math.floor(rng() * level.rows) };
    totals.sequences++;
    const flipsToTry = 14;
    for (let step = 0; step < flipsToTry; step++) {
      if (step > 0 && step % 5 === 0) {
        // refill budget mid-sequence to stress the guard beyond one run
        const fresh = createFoldState(level);
        foldState.flipsLeft = fresh.flipsLeft;
      }
      const panel = level.panels[Math.floor(rng() * level.panels.length)];
      // crane stands beside the panel it flips, as in the game
      const side = rng() < 0.5 ? panel.a : panel.b;
      crane.c = side[0]; crane.r = side[1];
      totals.attempts++;
      const result = tryFlipFold(level, foldState, panel, crane, uncollectedBirds(birds), step * 1000);
      if (!result.ok) {
        if (result.reason === 'would-strand') totals.refusedStrand++;
        else if (result.reason === 'no-flips-left') totals.refusedBudget++;
        continue;
      }
      totals.accepted++;
      // invariant: birds and gate stay reachable through future folds —
      // every panel except a just-closed one counts as openable
      const reach = reachableCells(level, crane.c, crane.r,
        (p) => p.open || p !== panel);
      totals.invariantChecks++;
      check(reach.has(cellKey(level.gate.c, level.gate.r)),
        `${plan.name} seq ${seq} step ${step}: gate stranded after accepted flip`);
      for (const bird of uncollectedBirds(birds)) {
        check(reach.has(cellKey(bird.c, bird.r)),
          `${plan.name} seq ${seq} step ${step}: bird at ${bird.c},${bird.r} stranded after accepted flip`);
      }
    }
    // sampled stronger invariant: full state-space solution still exists
    if (seq % 4 === 0) {
      totals.solvabilityChecks++;
      check(fullySolvable(level, crane, birds),
        `${plan.name} seq ${seq}: no solution exists after random flip sequence`);
    }
  }
  level.panels.forEach((p) => { p.open = false; });
  console.log(`${plan.name}: ${level.cols}x${level.rows} birds=${level.birds.length} sealed=${sealedBirds} ` +
    `panels=${level.panels.length} minFlips=${minFlips} budget=${level.flipBudget} seed=${level.seedUsed}`);
}

console.log(`sequences=${totals.sequences} flipAttempts=${totals.attempts} accepted=${totals.accepted} ` +
  `refusedStrand=${totals.refusedStrand} refusedBudget=${totals.refusedBudget} invariantChecks=${totals.invariantChecks} ` +
  `fullSolvabilityChecks=${totals.solvabilityChecks}`);
console.log(failures === 0 ? 'ALL CONNECTIVITY CHECKS PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
