import assert from 'node:assert/strict';
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const originalNow = Date.now;
const storage = new Map();
let writes = 0;
let server;
const now = 1792599200000;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => { writes++; storage.set(key, String(value)); },
  removeItem: key => storage.delete(key),
} });
Date.now = () => now;

try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { tutorialWheatContract: contract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { loadPlannedAcceptance } = await import('../helpers/plannedAcceptance.mjs');
  const { planReview } = await loadPlannedAcceptance(server);
  const seed = structuredClone(store.getState().gameState);
  assert.equal(seed.ships[0].cruisingSpeedKnots, 6);
  assert.equal(seed.ships[0].maxSpeedKnots, 7);
  // 正しい船・速力で作った確定計画（画面で確認済みの計画に相当）
  const validReview = planReview(seed, contract.id, { now });

  function reset(change = () => {}) {
    const state = structuredClone(seed);
    change(state.ships[0]);
    store.setState({ gameState: state });
    storage.clear();
    writes = 0;
    return state;
  }

  function rejected(speed, change = () => {}) {
    const state = reset(change);
    const before = structuredClone(state);
    // 不正な船仕様は例外で止まる場合がある。いずれの場合も状態は変わらず保存もしない
    let result;
    try { result = store.getState().acceptContract(contract.id, state.ships[0].id, speed, { ...validReview, selectedSpeedKnots: speed }); } catch {}
    assert.notEqual(result?.kind, 'accepted');
    assert.equal(store.getState().gameState, state);
    assert.deepEqual(store.getState().gameState, before);
    assert.equal(writes, 0);
    assert.equal(storage.size, 0);
  }

  // 節約5ノットは現行仕様で選択可能なため、範囲外の例として4ノットを使う
  for (const speed of [0, -1, 4, 6.5, 8, NaN, Infinity, -Infinity, null, undefined, '7', Number.MAX_SAFE_INTEGER + 1]) rejected(speed);
  for (const cruisingSpeedKnots of [0, -1, 6.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    rejected(7, ship => { ship.cruisingSpeedKnots = cruisingSpeedKnots; });
  }
  for (const maxSpeedKnots of [0, -1, 5, 7.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    rejected(6, ship => { ship.maxSpeedKnots = maxSpeedKnots; });
  }
  console.log('PASS invalid settings and specifications preserve state and never save');

  for (const speed of [5, 6, 7]) {
    const state = reset();
    const fuelBefore = structuredClone(state.ships[0].fuel);
    const review = planReview(state, contract.id, { now, speed });
    assert.equal(store.getState().acceptContract(contract.id, state.ships[0].id, speed, review)?.kind, 'accepted');
    const accepted = store.getState().gameState;
    assert.ok(voyageOf(accepted));
    assert.ok(contractOf(accepted));
    assert.ok(writes > 0);
    assert.equal(accepted.ships[0].cruisingSpeedKnots, 6);
    assert.deepEqual(accepted.ships[0].fuel, fuelBefore);
    assert.equal(voyageOf(accepted).plannedNavigation.settings.selectedSpeedKnots, speed);
  }
  console.log('PASS economical, standard and full speed are accepted with the planned speed');
} finally {
  try { if (server) await server.close(); }
  finally {
    Date.now = originalNow;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
}
