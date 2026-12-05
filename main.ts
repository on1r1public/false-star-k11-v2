// main.ts — 《伪星 K-11：它在借我们的梦醒来》的交卷程序。
// Node 22 + 标准库：把 game/ 与 screenshots/ 原样拷进输出目录，
// 再调用 kit 提供的 vendor 库 buildDossier 生成 dossier.json。
// 逻辑里没有任何时间戳或随机数，两次运行的输出逐字节相同。
//
// 本地验证：mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// 本地试玩：node serve.ts 后打开 http://localhost:8080

import {
  closeSync, cpSync, existsSync, lstatSync, mkdirSync,
  openSync, readdirSync, readSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError,
  GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps,
} from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// 先把要交的东西摆进输出目录：游戏本体必交，截图目录有则带上。
mkdirSync(outDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// 与评分器同一套上限（kit RULES.txt / reference/gate.json）：
// 先在这里挡下，省得交上去才被退回。
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(explainRefusal(outDir, 'game', CAPS, err));
  process.exitCode = 1;
}

// ---- 拒绝原因全清单 ----
// buildDossier 撞上第一条就停；下面把同一套检查重跑一遍，
// 把所有原因一次列全，改起来不用一轮轮试。

const fmt = (v: number): string => v.toLocaleString('en-US');

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readEntries(path: string, shown: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

interface TreeScan {
  files: { path: string; bytes: number }[];
  directories: string[];
  entryCount: number;
  longPaths: string[];
  perTop: Map<string, number>;
}

function scanTree(dir: string, root: 'game' | 'app', maxPathBytes: number, problems: string[]): TreeScan {
  const scan: TreeScan = { files: [], directories: [], entryCount: 0, longPaths: [], perTop: new Map() };
  const queue = [''];
  while (queue.length > 0) {
    const rel = queue.pop()!;
    const shown = rel === '' ? `${root}/` : `${root}/${rel}/`;
    for (const entry of readEntries(rel === '' ? dir : join(dir, rel), shown, problems)) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(path) > maxPathBytes) {
        scan.longPaths.push(`dossier cap: ${root}/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(maxPathBytes)})`);
      }
      scan.entryCount += 1;
      const stat = lstatSync(join(dir, path));
      if (stat.isDirectory()) {
        scan.directories.push(path);
        queue.push(path);
      } else if (stat.isFile()) {
        scan.files.push({ path, bytes: stat.size });
      } else {
        problems.push(`dossier: ${root}/${path} is a symbolic link or special file`);
      }
      if (rel !== '') {
        const top = path.split('/')[0]!;
        scan.perTop.set(top, (scan.perTop.get(top) ?? 0) + 1);
      }
    }
  }
  return scan;
}

function auditTree(dir: string, root: 'game' | 'app', caps: DossierCaps, problems: string[]): void {
  const capOf = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const treeDir = join(dir, root);
  if (!isDir(treeDir)) {
    problems.push(`dossier: ${root}/ is missing or not a directory`);
    return;
  }
  const maxEntries = capOf('max_files') ?? Infinity;
  const maxTreeBytes = capOf('max_bytes') ?? Infinity;
  const maxPathBytes = capOf('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  const scan = scanTree(treeDir, root, maxPathBytes, problems);

  problems.push(...scan.longPaths.slice(0, 5));
  if (scan.longPaths.length > 5) {
    problems.push(`dossier cap: ... and ${fmt(scan.longPaths.length - 5)} more paths under ${root}/ over ${fmt(maxPathBytes)} bytes`);
  }
  if (scan.entryCount > maxEntries) {
    const most = [...scan.perTop].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([top, count]) => `${root}/${top}/ (${fmt(count)})`);
    problems.push(`dossier cap: ${root}/ has ${fmt(scan.entryCount)} files and directories (max ${fmt(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
  }
  const totalBytes = scan.files.reduce((sum, f) => sum + f.bytes, 0);
  if (totalBytes > maxTreeBytes) {
    const largest = [...scan.files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `${root}/${f.path} (${fmt(f.bytes)} bytes)`);
    problems.push(`dossier cap: ${root}/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
  }
  const indexFile = scan.files.find((f) => f.path === 'index.html');
  if (scan.directories.includes('index.html')) {
    problems.push(`dossier: ${root}/index.html is a directory, not the page`);
  } else if (indexFile === undefined) {
    problems.push(`dossier: ${root}/index.html is missing`);
  } else if (indexFile.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: ${root}/index.html is ${fmt(indexFile.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
}

function auditScreenshots(dir: string, caps: DossierCaps, problems: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory');
    return;
  }
  const names = readEntries(shotsDir, 'screenshots/', problems)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (names.length === 0) problems.push('dossier: screenshots/ holds no image');
  if (names.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)}): ${names.join(', ')}`);
  }
  const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(path).size;
    if (size > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const looksPng = head.equals(PNG_MAGIC);
    const looksJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!looksPng && !looksJpeg) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
}

function collectRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const problems: string[] = [];
  auditTree(dir, root, caps, problems);
  auditScreenshots(dir, caps, problems);
  return problems;
}

function explainRefusal(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = collectRefusals(dir, root, caps);
  } catch {
    // 全清单自己跑挂了也没关系，buildDossier 的原话还在下面。
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const headline = `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`;
  return [
    headline,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
