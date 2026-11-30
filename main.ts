// DECK CLASH — hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/ next to this file: open its
// index.html in a desktop browser and it plays fully offline. This program is
// only the courier. It stages a clean copy of game/ and screenshots/ into the
// output directory, then asks the vendored make.fun library to summarise that
// copy into dossier.json, the file the bounty judge reads.
//
// Where the copy lands: $MAKEFUN_OUTPUT_DIR when set (handy for a local dry
// run), otherwise /output, which is where the grader looks. Try it locally:
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// One safety rule baked in below: the output directory itself is never
// removed. It may be a mounted volume, so we create it if needed and empty
// only what is inside it before copying.

import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const packageDir = fileURLToPath(new URL('.', import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's limits for this bounty, in the shape buildDossier expects. Only
// text_max_bytes changes what the dossier contains; the rest are tripwires so
// a local run fails loudly on the same entries the scorer would turn away
// (too many screenshots, an oversized screenshot, a game tree that is too
// big, too numerous, or addressed by paths that are too long).
const LIMITS: DossierCaps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

/** Create `dir` if absent, then delete everything inside it — never `dir` itself. */
function emptyDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Fill the (already emptied) output directory with the game's payload folders. */
function stagePayload(dir: string): void {
  cpSync(join(packageDir, 'game'), join(dir, 'game'), { recursive: true });
  const shotsFrom = join(packageDir, 'screenshots');
  if (existsSync(shotsFrom)) {
    cpSync(shotsFrom, join(dir, 'screenshots'), { recursive: true });
  } else {
    mkdirSync(join(dir, 'screenshots'), { recursive: true });
  }
}

// ---------------------------------------------------------------------------
// Refusal audit. buildDossier reports only the first problem it trips over;
// when that happens we walk the staged copy ourselves and list every problem
// we can find, so one local run shows the whole list instead of one fix per
// run. Everything below only reads directory listings and file headers.
// ---------------------------------------------------------------------------

/** 1234567 -> "1,234,567", grouped by hand so the output is locale-proof. */
function grouped(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function looksLikeDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function namesIn(path: string, problems: string[], label: string): string[] {
  try {
    return readdirSync(path);
  } catch {
    problems.push(`${label} could not be listed`);
    return [];
  }
}

/** Problems with the staged screenshots: count, size, names and image format. */
function auditScreenshots(dir: string, problems: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  if (!looksLikeDir(shotsDir)) {
    problems.push('screenshots/ is absent or is not a folder — it should hold the PNG or JPEG captures, first by name as the cover');
    return;
  }
  const allowed = Math.min(LIMITS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const byteCap = Math.min(LIMITS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  const names = namesIn(shotsDir, problems, 'screenshots/')
    .filter((name) => !name.startsWith('.') && lstatSync(join(shotsDir, name)).isFile())
    .sort();
  if (names.length === 0) problems.push('screenshots/ holds no image files at all');
  if (names.length > allowed) {
    problems.push(`screenshots/ holds ${grouped(names.length)} files but at most ${grouped(allowed)} are allowed: ${names.join(', ')}`);
  }
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (const name of names) {
    const file = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: names may use letters, digits and . _ - only, 1–128 characters, and may not start with . or -`);
    }
    const size = lstatSync(file).size;
    if (size > byteCap) {
      problems.push(`screenshots/${name} weighs ${grouped(size)} bytes, over the ${grouped(byteCap)}-byte cap`);
    }
    const head = readFileSync(file).subarray(0, 8);
    const isPng = pngMagic.every((byte, i) => head[i] === byte);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`screenshots/${name} starts with neither PNG nor JPEG magic bytes — only those two formats belong in screenshots/`);
    }
  }
}

/** Problems with the staged game tree: size, population, paths and the index page. */
function auditGameTree(dir: string, problems: string[]): void {
  const treeRoot = join(dir, 'game');
  if (!looksLikeDir(treeRoot)) {
    problems.push('game/ is absent or is not a folder — it should be the static site itself, index.html at its top level');
    return;
  }
  const entryCap = LIMITS.game_max_files ?? Number.POSITIVE_INFINITY;
  const byteCap = LIMITS.game_max_bytes ?? Number.POSITIVE_INFINITY;
  const pathCap = LIMITS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  // Breadth-first stroll through the tree, tallying as we go.
  let entryCount = 0;
  let byteTotal = 0;
  const tooLong: string[] = [];
  const oddballs: string[] = [];
  const heavy: { path: string; bytes: number }[] = [];
  const perTopFolder = new Map<string, number>();
  let indexBytes: number | null = null;
  let indexIsFolder = false;

  const queue: string[] = [''];
  while (queue.length > 0) {
    const rel = queue.shift()!;
    const here = rel === '' ? treeRoot : join(treeRoot, rel);
    for (const name of namesIn(here, problems, rel === '' ? 'game/' : `game/${rel}/`)) {
      const path = rel === '' ? name : `${rel}/${name}`;
      entryCount += 1;
      if (Buffer.byteLength(path, 'utf8') > pathCap) tooLong.push(path);
      if (rel !== '') {
        const top = path.split('/')[0]!;
        perTopFolder.set(top, (perTopFolder.get(top) ?? 0) + 1);
      }
      const stat = lstatSync(join(treeRoot, path));
      if (stat.isDirectory()) {
        queue.push(path);
        if (path === 'index.html') indexIsFolder = true;
      } else if (stat.isFile()) {
        byteTotal += stat.size;
        heavy.push({ path, bytes: stat.size });
        if (path === 'index.html') indexBytes = stat.size;
      } else {
        oddballs.push(path);
      }
    }
  }

  for (const path of tooLong.slice(0, 5)) {
    problems.push(`game/${path} has a path of ${grouped(Buffer.byteLength(path, 'utf8'))} bytes, over the ${grouped(pathCap)}-byte cap`);
  }
  if (tooLong.length > 5) {
    problems.push(`…plus ${grouped(tooLong.length - 5)} further paths under game/ over ${grouped(pathCap)} bytes`);
  }
  if (entryCount > entryCap) {
    const busiest = [...perTopFolder.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${grouped(count)})`);
    problems.push(`game/ holds ${grouped(entryCount)} entries, over the ${grouped(entryCap)} cap${busiest.length > 0 ? `; busiest folders: ${busiest.join(', ')}` : ''}`);
  }
  if (byteTotal > byteCap) {
    const largest = heavy
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `game/${f.path} (${grouped(f.bytes)} bytes)`);
    problems.push(`game/ files add up to ${grouped(byteTotal)} bytes, over the ${grouped(byteCap)}-byte cap; largest: ${largest.join(', ')}`);
  }
  for (const path of oddballs) {
    problems.push(`game/${path} is a link or special file — game/ may hold plain files and folders only`);
  }
  if (indexIsFolder) problems.push('game/index.html is a folder where the page itself should be');
  else if (indexBytes === null) problems.push('game/index.html is missing — it is the page the browser opens, at the top of game/');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html is ${grouped(indexBytes)} bytes, over the ${grouped(INDEX_HTML_MAX_BYTES)}-byte page cap`);
  }
}

/** The stderr text for a refused hand-in: our full audit, then the library's own first complaint. */
function refusalText(dir: string, firstComplaint: Error): string {
  const problems: string[] = [];
  try {
    auditScreenshots(dir, problems);
    auditGameTree(dir, problems);
  } catch {
    // The tree shifted under us mid-audit; the library's complaint still stands on its own.
  }
  if (problems.length === 0) return `deck-clash hand-in: dossier.json NOT written — ${firstComplaint.message}`;
  return [
    `deck-clash hand-in: dossier.json NOT written — the audit found ${problems.length} problem${problems.length === 1 ? '' : 's'}:`,
    ...problems.map((line) => `  - ${line}`),
    `(the library itself stopped at the first of these: ${firstComplaint.message})`,
  ].join('\n');
}

function run(): void {
  emptyDir(targetDir);
  stagePayload(targetDir);
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(targetDir, LIMITS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(refusalText(targetDir, err));
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  writeFileSync(join(targetDir, 'dossier.json'), dossier);
  console.log(`deck-clash hand-in: game/, screenshots/ and dossier.json (${grouped(dossier.byteLength)} bytes) are in ${targetDir}`);
}

run();
