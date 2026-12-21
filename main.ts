// Dawn Vault entrypoint: build the makefun dossier from this directory
// (game/ + screenshots/) and write it into the output directory.
// The entry root comes from this file's own location, never the cwd,
// because the grader may run it from anywhere.
import { mkdirSync, writeFileSync, readdirSync, statSync, chmodSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const entryRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Caps mirror the bounty limits: dossier text under 1.5 MiB,
// at most 8 screenshots, each under 256 KiB.
const dossier = buildDossier(entryRoot, {
  text_max_bytes: 1572864,
  screenshots: { max: 8, max_bytes: 262144 },
});

mkdirSync(outputDir, { recursive: true });
const dossierPath = join(outputDir, 'dossier.json');
writeFileSync(dossierPath, dossier);

// Make the written output readable by the grader. Only the contents
// of the output directory are chmodded, never the root itself, and
// every call is best-effort so permissions can never fail the run.
function chmodContents(dir: string): void {
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const name of names) {
    const p = join(dir, name);
    try {
      if (statSync(p).isDirectory()) {
        chmodSync(p, 0o755);
        chmodContents(p);
      } else {
        chmodSync(p, 0o644);
      }
    } catch { /* best effort only */ }
  }
}
chmodContents(outputDir);

console.log('dossier written:', dossierPath, Buffer.byteLength(dossier), 'bytes');
