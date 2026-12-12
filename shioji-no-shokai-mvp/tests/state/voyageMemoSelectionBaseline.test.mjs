import assert from 'node:assert/strict';
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const originalNow = Date.now;
const storage = new Map();
let writes = 0;
let now = 1792599200000;
let server;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => { writes++; storage.set(key, String(value)); },
  removeItem: key => storage.delete(key),
} });
Date.now = () => now;

try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { loadPlannedAcceptance } = await import('../helpers/plannedAcceptance.mjs');
  const { acceptWithPlan } = await loadPlannedAcceptance(server);
  const seed = structuredClone(store.getState().gameState);

  function begin() {
    now = 1792599200000;
    storage.clear();
    const state = structuredClone(seed);
    state.ships[0].fuel.capacityTons = 100;
    state.ships[0].fuel.remainingTons = 100;
    store.setState({ gameState: state });
    assert.equal(acceptWithPlan(store, tutorialWheatContract.id, { now, speed: 6 })?.kind, 'accepted');
    const accepted = store.getState().gameState;
    assert.ok(voyageOf(accepted));
    assert.ok(contractOf(accepted));
    return accepted;
  }

  function copyMemo(base, number, overrides = {}) {
    const memo = { ...structuredClone(base), voyageNumber: number, label: `V.${number}`, ...overrides };
    delete memo.cargoLotSnapshot;
    delete memo.fuelConsumedTons;
    return memo;
  }

  let state = begin();
  let base = state.voyageMemos[0];
  const cargo = structuredClone(contractOf(state).cargoLotSnapshot);
  // 進行中の航海メモは「契約・船・受注時刻が一致し、未精算・燃料切れなし」の1件だけ
  state.voyageMemos = [
    copyMemo(base, 1, { acceptedAt: base.acceptedAt - 1 }),
    copyMemo(base, 2),
    copyMemo(base, 3, { shipId: 'other_ship' }),
  ];
  store.setState({ gameState: state });
  now = voyageOf(state).departedRealTime + 1000;
  store.getState().tick();
  state = store.getState().gameState;
  assert.deepEqual(state.voyageMemos[1].cargoLotSnapshot, cargo);
  assert.ok(state.voyageMemos[1].fuelConsumedTons > 0);
  for (const index of [0, 2]) {
    assert.equal(Object.hasOwn(state.voyageMemos[index], 'cargoLotSnapshot'), false);
    assert.equal(Object.hasOwn(state.voyageMemos[index], 'fuelConsumedTons'), false);
  }
  console.log('PASS active memo match requires contract, ship and accepted time for cargo and fuel');

  state = begin();
  base = state.voyageMemos[0];
  state.voyageMemos = [
    copyMemo(base, 1),
    copyMemo(base, 2, { shipId: 'other_ship', acceptedAt: base.acceptedAt - 1 }),
    copyMemo(base, 3, { contractId: 'other_contract' }),
    copyMemo(base, 4, { settlement: { offeredReward: 1, latePenalty: 0, receivedReward: 1, expenses: [], expense: 0, fuelCost: 0, finalPayout: 1, settledAtRealTime: 1 }, arrivalReportRead: true }),
  ];
  const untouched = structuredClone(state.voyageMemos[3]);
  store.setState({ gameState: state });
  // 到着・荷揚げが終わると自動で精算される
  now += 2 * 86400000;
  store.getState().tick();
  state = store.getState().gameState;
  // 現行仕様：精算は契約・船・受注時刻がすべて一致する未精算メモに記録する
  assert.ok(state.voyageMemos[0].settlement);
  assert.equal(state.voyageMemos[1].settlement, null);
  assert.equal(state.voyageMemos[2].settlement, null);
  assert.deepEqual(state.voyageMemos[3], untouched);
  assert.equal(voyageOf(state), null);
  assert.equal(contractOf(state), null);
  console.log('PASS settlement selects the unsettled memo matching contract, ship and accepted time');

  state = begin();
  base = state.voyageMemos[0];
  state.voyageMemos = [copyMemo(base, 1, { shipId: 'other_ship' })];
  store.setState({ gameState: state });
  const before = structuredClone(state);
  const savedBefore = new Map(storage);
  writes = 0;
  (store.getState().tick(),assert.equal(store.getState().saveNotice?.kind,'tickFailed'),store.getState().dismissSaveNotice());
  assert.equal(store.getState().gameState, state);
  assert.deepEqual(store.getState().gameState, before);
  assert.deepEqual(storage, savedBefore);
  assert.equal(writes, 0);
  console.log('PASS absent active fuel memo aborts without publishing or saving partial state');
} finally {
  try { if (server) await server.close(); }
  finally {
    Date.now = originalNow;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
}
