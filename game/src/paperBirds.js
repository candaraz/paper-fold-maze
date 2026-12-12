// Paper birds: the flock that unlocks the gold gate. Each bird waits
// in a side pocket, so freeing them all is a routing decision, and the
// gate stays sealed — showing its lock count — until the flock is whole.

export function birdsCollected(maze) {
  return maze.birds.filter((bird) => bird.collected).length;
}

export function exitUnlocked(maze) {
  return birdsCollected(maze) >= maze.birds.length;
}

export function collectBirdAt(maze, cell) {
  const bird = maze.birds.find(
    (candidate) => !candidate.collected && candidate.x === cell.x && candidate.y === cell.y,
  );
  if (!bird) return null;
  bird.collected = true;
  return bird;
}

export function birdsRemaining(maze) {
  return maze.birds.length - birdsCollected(maze);
}
