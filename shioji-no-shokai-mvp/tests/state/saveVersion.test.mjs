// セーブ v12（1マス20海里）：船ごとの仕事（assignments）で保存し、v11 以前の保存データは読まずに新規開始する。
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) } });

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const load = (name) => server.ssrLoadModule(`/src/${name}.ts`);
  const { SAVE_KEY, SAVE_VERSION } = await load('data/gameConstants');
  const { loadGame, saveGame } = await load('persistence/save');
  const { createInitialGameState } = await load('state/initialState');
  const assignment = await load('domain/voyage/assignment');

  assert.equal(SAVE_VERSION, 12);
  // v9 のキーにだけデータがあっても読まない（新規開始）
  storage.set('shioji-no-shokai:save:v9', JSON.stringify({ version: 9, savedAtRealTime: 1, gameState: { money: 99999, activeVoyage: null } }));
  assert.equal(loadGame(), null);

  // 新しい形で保存・読込できる
  const initial = createInitialGameState(Date.UTC(2026, 11, 11));
  assert.deepEqual(initial.assignments, []);
  assert.ok(!('activeVoyage' in initial) && !('acceptedContract' in initial));
  saveGame(initial);
  const saved = JSON.parse(storage.get(SAVE_KEY));
  assert.equal(saved.version, 12);
  assert.deepEqual(loadGame().assignments, []);

  // 版数の違うデータが v12 のキーにあれば読込を止める（上書きで消さない）
  storage.set(SAVE_KEY, JSON.stringify({ ...saved, version: 9 }));
  assert.throws(() => loadGame());

  // 仕事の参照・更新
  const voyage = { id: 'v1', shipId: 'ship_a', contractId: 'c1' };
  const contract = { id: 'c1' };
  const busy = assignment.setShipAssignment(initial, 'ship_a', { contract, voyage });
  assert.equal(assignment.getActiveVoyage(busy), voyage);
  assert.equal(assignment.getAcceptedContract(busy), contract);
  assert.equal(assignment.getAssignmentForShip(busy, 'ship_b'), null);
  const moved = assignment.updateShipVoyage(busy, 'ship_a', { ...voyage, phase: 'sailing' });
  assert.equal(assignment.getActiveVoyage(moved).phase, 'sailing');
  assert.deepEqual(assignment.setShipAssignment(moved, 'ship_a', null).assignments, []);
  assert.deepEqual(initial.assignments, []);

  console.log('Save v12 and ship assignments: passed.');
} finally { if (server) await server.close(); }
