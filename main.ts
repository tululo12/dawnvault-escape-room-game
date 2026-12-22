// AURORA VAULT entrypoint (v5): stage the playable game and its four
// screenshots into the grader output directory, then seal the bundle
// with the make.fun dossier built by the vendored library.
import { cpSync, mkdirSync, writeFileSync, chmodSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Anchor every source path to this file's own directory. The grader may
// launch us from any working directory (including the filesystem root),
// so the launch directory must never decide where the entry lives.
const entryRoot = dirname(fileURLToPath(import.meta.url));

// The grader hands us its output directory as the first argument or via
// MAKEFUN_OUTPUT_DIR; the platform default is /output.
const outDir = process.argv[2] ?? process.env.MAKEFUN_OUTPUT_DIR ?? process.env.OUTPUT_DIR ?? '/output';

function stageTree(name: string): void {
  const from = join(entryRoot, name);
  const to = join(outDir, name);
  cpSync(from, to, { recursive: true, force: true });
}

// Make the staged tree readable without ever touching the output root
// itself. Directories get 0o755 (read + execute, so any reader can
// descend into game/src), files get 0o644, recursively, best-effort.
function relaxTree(dir: string): void {
  try {
    chmodSync(dir, 0o755);
  } catch {
    // A read-only staged directory is fine if it is already traversable.
  }
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    const path = join(dir, name);
    try {
      if (statSync(path).isDirectory()) {
        relaxTree(path);
      } else {
        chmodSync(path, 0o644);
      }
    } catch {
      // Best-effort only: a staged file that refuses chmod still seals.
    }
  }
}

mkdirSync(outDir, { recursive: true });
stageTree('game');
stageTree('screenshots');
relaxTree(join(outDir, 'game'));
relaxTree(join(outDir, 'screenshots'));

// Seal exactly what was staged, under the bounty's published caps:
// four screenshots of at most 256 KiB each and a bounded source text.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);
try {
  chmodSync(dossierPath, 0o644);
} catch {
  // The dossier is already written; its mode is only a courtesy.
}
console.log(`aurora-vault: staged game + screenshots, dossier ${dossier.length} bytes -> ${outDir}`);
