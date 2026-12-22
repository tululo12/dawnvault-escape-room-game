// CLOCKWORK OBSERVATORY — entry hand-in program (Node standard library only).
// Copies game/ and screenshots/ from beside this file into the output directory
// and writes dossier.json there with the vendored make.fun library.
// The output root itself is never chmodded; only the copied contents are relaxed
// so a grader running as another user can always read what we produced.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(root, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });
}

/* Relax permissions on the copied contents only (directories 0755, files 0644),
   best-effort: a failure here must never sink the hand-in. The output root keeps
   whatever mode the grader gave it. */
function relax(target: string): void {
  try {
    const st = statSync(target);
    if (st.isDirectory()) {
      try { chmodSync(target, 0o755); } catch { /* keep going */ }
      for (const name of readdirSync(target)) relax(join(target, name));
    } else {
      try { chmodSync(target, 0o644); } catch { /* keep going */ }
    }
  } catch { /* missing or unreadable entry: nothing to relax */ }
}
relax(join(out, "game"));
relax(join(out, "screenshots"));

/* Dossier caps mirror the scorer's own limits: at most 4 screenshots of at most
   256 KiB each, a bounded game tree, and bounded source text. */
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, "dossier.json"), dossier);
try { chmodSync(join(out, "dossier.json"), 0o644); } catch { /* best effort */ }
console.log("dossier.json written:", dossier.length, "bytes ->", join(out, "dossier.json"));
