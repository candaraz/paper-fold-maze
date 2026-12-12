# Paper Fold — an origami maze

[![Competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Rank](https://make.fun/badge/best-maze-game-20261212-1200/candaraz/paper-fold-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Reward](https://make.fun/badge/best-maze-game-20261212-1200/candaraz/paper-fold-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An origami maze game. You are a red paper crane on a warm white sheet;
the walls are folded paper ribbons, and some wall segments are dotted
**flip panels** you can fold open or shut to rebuild the route itself.
Free every paper bird to unlock the gold gate, beat the clock, and
watch the map fill in as you explore.

- Move: arrow keys, WASD, or click a corridor
- Flip a dotted panel beside you: SPACE, F, or click the panel
- Restart: R · Pause: P · Sound: M

Five levels, each harder for a named reason: learn the flip, longer
rivers, tighter creases, a bigger flock, and the grand origami sheet.
Every flip is connectivity-tested, so a fold that would trap a paper
bird is refused — the maze can never soft-lock.

Static files under `game/`, no build step, plays offline in a desktop
browser. `main.ts` hands the game in by copying `game/` and
`screenshots/` to the output directory and writing `dossier.json`.

Built for the make.fun competition
[Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).
MIT licensed.
