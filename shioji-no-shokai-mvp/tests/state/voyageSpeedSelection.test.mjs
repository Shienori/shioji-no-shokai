import assert from 'node:assert/strict';
import { voyageOf } from '../helpers/assignment.mjs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const storage = new Map();
let writes = 0;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => { writes++; storage.set(key, String(value)); },
  removeItem: key => storage.delete(key),
} });
const originalNow = Date.now;
const start = 1792599200000;
let now = start;
Date.now = () => now;
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { loadPlannedAcceptance } = await import('../helpers/plannedAcceptance.mjs');
  const { planReview, acceptWithPlan } = await loadPlannedAcceptance(server);
  const { loadGame } = await server.ssrLoadModule('/src/persistence/save.ts');
  const seed = structuredClone(store.getState().gameState);
  const id = seed.ships[0].id;
  const checks = [];
  function reset() {
    now = start; storage.clear(); writes = 0;
    const state = structuredClone(seed);
    store.setState({ gameState: state });
    return state;
  }
  const usedBySpeed = [];
  for (const speed of [5, 6, 7]) {
    reset();
    assert.equal(acceptWithPlan(store, tutorialWheatContract.id, { now, speed })?.kind, 'accepted');
    let state = store.getState().gameState;
    assert.ok(voyageOf(state));
    const settings = voyageOf(state).plannedNavigation.settings;
    assert.equal(settings.selectedSpeedKnots, speed);
    assert.equal(state.ships[0].cruisingSpeedKnots, 6);
    assert.equal(state.ships[0].maxSpeedKnots, 7);
    assert.equal(state.ships[0].fuel.referenceSpeedKnots, 6);
    const balance = state.ships[0].fuel.remainingTons;
    now = voyageOf(state).departedRealTime + 1000;
    store.getState().tick();
    state = store.getState().gameState;
    const used = balance - state.ships[0].fuel.remainingTons;
    assert.ok(used > 0);
    usedBySpeed.push(used);
    assert.equal(voyageOf(loadGame()).plannedNavigation.settings.selectedSpeedKnots, speed);
    const before = state.ships[0].fuel.remainingTons;
    store.setState({ gameState: loadGame() });
    store.getState().tick();
    assert.equal(store.getState().gameState.ships[0].fuel.remainingTons, before);
  }
  assert.ok(usedBySpeed[1] > usedBySpeed[0]);
  assert.ok(usedBySpeed[2] > usedBySpeed[1]);
  checks.push('5, 6 and 7 knots (節約・標準・全速) reach the planned voyage and fuel use; original ship specification retained; settings survive reload without double debit');
  for (const speed of [0, -1, 1, 4, 6.5, 8, NaN, Infinity, null, '7']) {
    const before = reset();
    const review = { ...planReview(before, tutorialWheatContract.id, { now }), selectedSpeedKnots: speed };
    assert.notEqual(store.getState().acceptContract(tutorialWheatContract.id, id, speed, review)?.kind, 'accepted');
    assert.equal(store.getState().gameState, before);
    assert.equal(writes, 0);
  }
  checks.push('noninteger, nonnumeric and out-of-range engine settings rejected before saving');
  {
    // 確定計画の速力と受注時の速力が違えば受注しない
    const before = reset();
    const review = planReview(before, tutorialWheatContract.id, { now, speed: 6 });
    assert.notEqual(store.getState().acceptContract(tutorialWheatContract.id, id, 7, review)?.kind, 'accepted');
    assert.equal(store.getState().gameState, before);
    assert.equal(writes, 0);
  }
  checks.push('speed differing from the confirmed plan is rejected');
  const fresh = reset();
  const secondReview = planReview(fresh, tutorialWheatContract.id, { now, speed: 6 });
  assert.equal(acceptWithPlan(store, tutorialWheatContract.id, { now, speed: 7 })?.kind, 'accepted');
  const accepted = store.getState().gameState;
  store.getState().acceptContract(tutorialWheatContract.id, id, 6, secondReview);
  assert.equal(store.getState().gameState, accepted);
  assert.equal(voyageOf(accepted).plannedNavigation.settings.selectedSpeedKnots, 7);
  checks.push('second acceptance cannot alter committed voyage setting');
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
} finally {
  if (server) await server.close();
  Date.now = originalNow;
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
  else delete globalThis.localStorage;
}
