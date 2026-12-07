/**
 * Token Launch Radar — entry point.
 *
 * Node 22, standard library only. Reads the sealed DefiLlama snapshot the
 * competition hands in, scores every pre-token protocol with the radar-2
 * model, and writes the ranked board, the dashboard's data, the dashboard
 * itself, the screenshots and the dossier the site grades from.
 *
 * Inputs and outputs follow the harness's convention: --input (or
 * MAKEFUN_INPUT_DIR, or /input) names the snapshot, and MAKEFUN_OUTPUT_DIR
 * (or /output) takes everything this program writes. Nothing is fetched,
 * nothing reads the clock, nothing is random: two runs over the same
 * snapshot write byte-identical output.
 */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEXT_CAP = 65_536;
const SHOT_CAP = 512 * 1024;

function flagValue(argv: string[], name: string): string | null {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1]! : null;
}

function snapshotPath(argv: string[]): string {
  const given = flagValue(argv, '--input') ?? process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const p = resolve(given);
  return p.endsWith('.json') ? p : join(p, 'snapshot.json');
}

function isShot(name: string): boolean {
  return /\.(png|jpe?g)$/i.test(name);
}

function main(): void {
  const out = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  const snapFile = snapshotPath(process.argv.slice(2));
  const snapshot = parseSnapshot(readFileSync(snapFile, 'utf8'));

  const { board, radar } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) throw new Error(`token radar: board fails its own checks: ${issue}`);

  mkdirSync(out, { recursive: true });
  mkdirSync(join(out, 'dashboard'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });

  const boardFile = join(out, 'board.json');
  writeFileSync(boardFile, JSON.stringify({ rows: board }));
  const dataFile = join(out, 'data.js');
  writeFileSync(dataFile, dataScript(radar));

  const dashDir = join(HERE, 'dashboard');
  const dashFiles = readdirSync(dashDir).filter((f) => /\.(html|css|js)$/.test(f));
  for (const f of dashFiles) cpSync(join(dashDir, f), join(out, 'dashboard', f));

  const shotDir = join(HERE, 'screenshots');
  const shots = existsSync(shotDir)
    ? readdirSync(shotDir).filter(isShot).sort()
    : [];
  for (const f of shots) cpSync(join(shotDir, f), join(out, 'screenshots', f));
  if (shots.length === 0) {
    console.error('token radar: screenshots/ holds 0 images: hand in 3, the board, a detail view and a filtered view');
    process.exit(1);
  }

  const dossierFile = join(out, 'dossier.json');
  writeFileSync(
    dossierFile,
    buildDossier(out, {
      text_max_bytes: TEXT_CAP,
      screenshots: { max: 4, max_bytes: SHOT_CAP },
      dashboard: { max_files: 8, max_bytes: TEXT_CAP },
    }),
  );

  console.log(
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)`,
  );
  console.log(
    `token radar: wrote ${boardFile}, ${dataFile}, ${join(out, 'dashboard')} (${dashFiles.length} files), ${join(out, 'screenshots')} (${shots.length} images) and ${dossierFile}`,
  );
}

main();
