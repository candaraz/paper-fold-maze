// Paper birds: freeing every bird unlocks the gold gate. Some birds wait in
// regions sealed behind fold panels, so the gate cannot open until the
// player has committed flips to reach them.
export function createPaperBirds(level) {
  return level.birds.map((b) => ({ c: b.c, r: b.r, taken: false, freedAt: -Infinity }));
}

export function collectBirdAt(birds, c, r, nowMs) {
  const bird = birds.find((b) => !b.taken && b.c === c && b.r === r);
  if (!bird) return null;
  bird.taken = true;
  bird.freedAt = nowMs;
  return bird;
}

export function birdsRemaining(birds) {
  return birds.filter((b) => !b.taken).length;
}

export function uncollectedBirds(birds) {
  return birds.filter((b) => !b.taken);
}

export function gateIsUnlocked(birds) {
  return birdsRemaining(birds) === 0;
}
