// Level staircase: every level is harder for one named reason, never
// just bigger. The palette shifts per level while the red crane and
// the gold gate stay constant so the eye always finds them.
export const LEVELS = [
  {
    name: "First Fold",
    reason: "Learn the flip: one dotted panel, two paper birds",
    cols: 15, rows: 11, birds: 2, flips: 3, braid: 0.30,
    panels: 3, timeLimit: 150, seed: 1201,
    wallTop: "#5b6fb4", wallSide: "#33406e", wallEdge: "#232c4e",
  },
  {
    name: "Longer Rivers",
    reason: "Longer winding rivers, three birds to gather",
    cols: 17, rows: 13, birds: 3, flips: 4, braid: 0.26,
    panels: 4, timeLimit: 180, seed: 2207,
    wallTop: "#2e7f7a", wallSide: "#174f4c", wallEdge: "#0e3533",
  },
  {
    name: "Tight Creases",
    reason: "Fewer loops: a wrong fold costs a long walk back",
    cols: 19, rows: 13, birds: 3, flips: 5, braid: 0.14,
    panels: 5, timeLimit: 210, seed: 3313,
    wallTop: "#a03a5c", wallSide: "#66203a", wallEdge: "#47142a",
  },
  {
    name: "A Flock to Free",
    reason: "Four birds scattered in deep dead ends",
    cols: 21, rows: 15, birds: 4, flips: 6, braid: 0.20,
    panels: 6, timeLimit: 240, seed: 4421,
    wallTop: "#b45a32", wallSide: "#74371c", wallEdge: "#522511",
  },
  {
    name: "Grand Origami",
    reason: "The biggest sheet: five birds, seven flips, no waste",
    cols: 23, rows: 15, birds: 5, flips: 7, braid: 0.16,
    panels: 7, timeLimit: 300, seed: 5531,
    wallTop: "#3f7a44", wallSide: "#244d29", wallEdge: "#17351b",
  },
];

export function levelByIndex(index) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}
