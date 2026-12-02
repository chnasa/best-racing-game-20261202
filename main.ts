// CORAL COAST GP — entry builder (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output
// directory and writes output/dossier.json with the vendored make.fun
// library. Run it from the repo root:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The caps from this bounty's gate: text budget, at most 4 screenshots of
// 256 KiB each, and the game tree limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const sha = createHash('sha256').update(dossier).digest('hex');
  const shots = readdirSync(join(out, 'screenshots'))
    .filter((f) => !f.startsWith('.'))
    .map((f) => `${f} ${statSync(join(out, 'screenshots', f)).size}B`)
    .join(', ');
  console.log(`dossier.json written: ${Buffer.byteLength(dossier)} bytes, sha256 ${sha}`);
  console.log(`screenshots: ${shots}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
