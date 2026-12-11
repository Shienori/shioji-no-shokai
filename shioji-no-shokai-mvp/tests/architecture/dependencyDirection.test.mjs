// src/ のフォルダ間の依存の向きを確かめる。
// ルール（矢印は import してよい向き）:
//   app → ui → state → persistence → domain・data
//   debug は state・persistence・domain・data を使える（ui からは debug の部品を使える）
//   domain と data は互いに参照してよいが、それより上（state・persistence・ui・app・debug）を参照しない
//   ui はストア（state/gameStore.ts）を直接使わない。状態と操作は app/ から props で受け取る
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const srcRoot = fileURLToPath(new URL('../../src/', import.meta.url));
const allowed = {
  data: ['data', 'domain'],
  domain: ['data', 'domain'],
  persistence: ['persistence', 'domain', 'data'],
  state: ['state', 'persistence', 'domain', 'data', 'debug'],
  debug: ['debug', 'state', 'persistence', 'domain', 'data'],
  ui: ['ui', 'state', 'persistence', 'domain', 'data', 'debug'],
  app: ['app', 'ui', 'state', 'persistence', 'domain', 'data', 'debug'],
};

async function listSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  }));
  return nested.flat();
}

const layerOf = (path) => relative(srcRoot, path).split(/[\\/]/)[0];
const violations = [];
for (const file of await listSourceFiles(srcRoot)) {
  const from = layerOf(file);
  if (!(from in allowed)) continue; // vite-env.d.ts など直下のファイル
  const source = await readFile(file, 'utf8');
  for (const [, spec] of source.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) {
    const target = normalize(join(dirname(file), spec));
    if (!target.startsWith(srcRoot)) continue;
    const to = layerOf(target);
    if (!allowed[from].includes(to)) violations.push(`${relative(srcRoot, file)} → ${spec}（${from} から ${to} は不可）`);
    if (from === 'ui' && relative(srcRoot, target).replace(/\\/g, '/').replace(/\.tsx?$/, '') === 'state/gameStore') violations.push(`${relative(srcRoot, file)} → ${spec}（ui からストアは直接使わない）`);
  }
}
assert.deepEqual(violations, [], `依存の向きの違反:\n${violations.join('\n')}`);
