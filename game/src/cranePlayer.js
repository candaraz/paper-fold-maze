// The red paper crane: grid movement with buffered turns, so a turn
// pressed early still happens at the next gap, and movement answers
// within one frame — facing turns instantly, the body hops after it.

import { DIRECTIONS } from "./mazeGenerator.js";

export function createCrane(start) {
  return {
    cellX: start.x,
    cellY: start.y,
    drawX: start.x,
    drawY: start.y,
    facing: DIRECTIONS[1],
    buffered: null,
    hopFrom: null,
    hopTo: null,
    hopT: 1,
    bumpT: 0,
    squash: 0,
    trail: [{ x: start.x, y: start.y }],
  };
}

export function directionByName(name) {
  return DIRECTIONS.find((dir) => dir.name === name) || DIRECTIONS[1];
}

export function craneIsHopping(crane) {
  return crane.hopT < 1;
}

export function beginHop(crane, dir) {
  crane.hopFrom = { x: crane.cellX, y: crane.cellY };
  crane.cellX += dir.dx;
  crane.cellY += dir.dy;
  crane.hopTo = { x: crane.cellX, y: crane.cellY };
  crane.hopT = 0;
  crane.facing = dir;
  crane.squash = 1;
  crane.trail.push({ x: crane.cellX, y: crane.cellY });
  if (crane.trail.length > 240) crane.trail.shift();
}

export function advanceCrane(crane, dt) {
  const hopSeconds = 0.11;
  if (crane.hopT < 1) {
    crane.hopT = Math.min(1, crane.hopT + dt / hopSeconds);
    const t = crane.hopT;
    const eased = 1 - Math.pow(1 - t, 3);
    crane.drawX = crane.hopFrom.x + (crane.hopTo.x - crane.hopFrom.x) * eased;
    crane.drawY = crane.hopFrom.y + (crane.hopTo.y - crane.hopFrom.y) * eased;
  } else {
    crane.drawX = crane.cellX;
    crane.drawY = crane.cellY;
  }
  crane.bumpT = Math.max(0, crane.bumpT - dt * 4);
  crane.squash = Math.max(0, crane.squash - dt * 5);
}
