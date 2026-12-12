// Paper Fold hand-in program: copies the playable game and its
// screenshots into the output directory, then writes the dossier the
// judge reads, using the kit library exactly as shipped.

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function handInPaperFold(): void {
  mkdirSync(outputDir, { recursive: true });
  for (const folder of ["game", "screenshots"]) {
    const destination = join(outputDir, folder);
    rmSync(destination, { recursive: true, force: true });
    cpSync(join(repoRoot, folder), destination, { recursive: true });
  }
  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outputDir, "dossier.json"), dossier);
}

handInPaperFold();

// The two grader runs must write identical bytes: copying the same
// folders and rebuilding the dossier from them is deterministic.
