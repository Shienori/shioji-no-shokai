import assert from 'node:assert/strict';
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
} });
const originalNow = Date.now;
const now = 1792599200000;
Date.now = () => now;
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { getCargoLotById } = await server.ssrLoadModule('/src/data/cargoLots.ts');
  const { createCargoLotSnapshot } = await server.ssrLoadModule('/src/domain/cargo/cargoLotUnits.ts');
  const { getContractCargoLot, readCargoLotSnapshot, getLotShipCapacity, cargoFitsLotShip } = await server.ssrLoadModule('/src/domain/cargo/lotContract.ts');
  const { evaluateContractAcceptance } = await server.ssrLoadModule('/src/domain/contract/contractAcceptance.ts');
  const { getHeavyLoadSpeedFactor, progressUnloading } = await server.ssrLoadModule('/src/domain/voyage/voyage.ts');
  const { loadGame } = await server.ssrLoadModule('/src/persistence/save.ts');
  const { loadPlannedAcceptance } = await import('../helpers/plannedAcceptance.mjs');
  const { acceptWithPlan } = await loadPlannedAcceptance(server);
  const seed = structuredClone(store.getState().gameState);
  const ship = seed.ships[0];
  assert.deepEqual(getLotShipCapacity(ship), { maxCargoWeightTons: 10, maxCargoVolumeM3: 12 });
  for (const [cargoId, quantity, expected] of [
    ['cargo_ship_nails', 10, true], ['cargo_ship_nails', 11, false],
    ['cargo_tableware', 6, true], ['cargo_tableware', 7, false],
    ['cargo_beams', 4, true], ['cargo_beams', 5, false],
    ['cargo_wheat', 8, true], ['cargo_wheat', 9, false],
  ]) {
    const template = { ...tutorialWheatContract, cargoId, quantity };
    assert.equal(evaluateContractAcceptance(template, ship, seed, now).canAccept, expected);
    assert.equal(cargoFitsLotShip(createCargoLotSnapshot(getCargoLotById(cargoId), quantity), ship), expected);
  }
  assert.equal(getHeavyLoadSpeedFactor({ cargoId: 'cargo_ship_nails', quantity: 8 }, ship), 1);
  assert.equal(getHeavyLoadSpeedFactor({ cargoId: 'cargo_ship_nails', quantity: 9 }, ship), 0.9);
  assert.equal(getHeavyLoadSpeedFactor({ cargoId: 'cargo_tableware', quantity: 6 }, ship), 1);

  // 受注（確定計画つき）で貨物ロットのスナップショットを保存する
  store.setState({ gameState: structuredClone(seed) });
  assert.equal(acceptWithPlan(store, tutorialWheatContract.id, { now, speed: 7 })?.kind, 'accepted');
  const state = store.getState().gameState;
  const contract = contractOf(state);
  const snapshot = readCargoLotSnapshot(contract);
  assert.equal(snapshot.dataVersion, 'cargo-lot-v1');
  assert.equal(snapshot.quantityLots, tutorialWheatContract.quantity);
  assert.equal(snapshot.totalWeightTons, tutorialWheatContract.quantity * 1);
  assert.equal(voyageOf(state).plannedNavigation.settings.selectedSpeedKnots, 7);
  assert.equal(voyageOf(state).plannedNavigation.settings.loadSpeedFactor, getHeavyLoadSpeedFactor(contract, ship));
  assert.equal(voyageOf(state).loadingCompletedAt - voyageOf(state).loadingStartedAt, snapshot.loadingDurationMs);
  assert.deepEqual(readCargoLotSnapshot(contractOf(loadGame())), snapshot);

  // 受注後にデータが変わっても、保存したロット条件（重量・荷役時間）を使う
  const held = structuredClone(contract);
  held.cargoLotSnapshot.weightTonsPerLot = 0.75;
  held.cargoLotSnapshot.totalWeightTons = 0.75 * held.quantity;
  held.cargoLotSnapshot.loadingTimeMsPerLot = 123000;
  held.cargoLotSnapshot.loadingDurationMs = 123000 * held.quantity;
  held.cargoLotSnapshot.unloadingTimeMsPerLot = 234000;
  held.cargoLotSnapshot.unloadingDurationMs = 234000 * held.quantity;
  assert.equal(getContractCargoLot(held).weightTonsPerLot, 0.75);
  assert.equal(getContractCargoLot(held).loadingDurationMs, 123000 * held.quantity);
  const unloaded = progressUnloading({ ...voyageOf(state), phase: 'unloading', unloadingStartedAt: 1000, arrivedAt: 1000 }, held, 1000 + 234000 * held.quantity);
  assert.equal(unloaded.phase, 'completed');
  assert.equal(unloaded.unloadingCompletedAt, 1000 + 234000 * held.quantity);
  const notYet = progressUnloading({ ...voyageOf(state), phase: 'unloading', unloadingStartedAt: 1000, arrivedAt: 1000 }, held, 1000 + 234000 * held.quantity - 1);
  assert.equal(notYet.phase, 'unloading');

  // 旧単位の契約（受注済みなのにロット情報が無い）は扱わない。ロットへ自動換算しない
  const legacy = structuredClone(contract);
  delete legacy.cargoLotSnapshot;
  assert.equal(readCargoLotSnapshot(legacy), null);
  assert.throws(() => getContractCargoLot(legacy));
  for (const value of [null, {}, { ...snapshot, dataVersion: 'future' }, { ...snapshot, totalWeightTons: 999 }]) {
    assert.throws(() => readCargoLotSnapshot({ ...contract, cargoLotSnapshot: value }));
  }
  assert.equal(evaluateContractAcceptance({ ...tutorialWheatContract, quantity: 0 }, ship, seed, now).canAccept, false);
  assert.equal(evaluateContractAcceptance(tutorialWheatContract, { ...ship, id: 'unconfigured_ship' }, seed, now).canAccept, false);
  console.log(JSON.stringify({ result: 'passed', checks: ['10t and 12m3 acceptance boundaries', '9t heavy-load threshold independent of volume', 'planned acceptance snapshots cargo lots and speed', 'save/load retains snapshot', 'frozen unit weight and handling times used', 'legacy-unit contracts are rejected, not converted', 'invalid saved snapshots fail closed'] }, null, 2));
} finally {
  if (server) await server.close();
  Date.now = originalNow;
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
  else delete globalThis.localStorage;
}
