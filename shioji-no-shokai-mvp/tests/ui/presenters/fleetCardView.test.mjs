// 船団カードに出す値（ui/presenters/fleetCardView.ts）を画面なしで確かめる。
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { voyageOf, contractOf } from '../../helpers/assignment.mjs';

const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
} });
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const { getFleetCardView } = await server.ssrLoadModule('/src/ui/presenters/fleetCardView.ts');
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { loadPlannedAcceptance } = await import('../../helpers/plannedAcceptance.mjs');
  const { acceptWithPlan } = await loadPlannedAcceptance(server);

  // 依頼のない船：いる港と燃料だけ
  const docked = store.getState().gameState.ships[0];
  const idle = getFleetCardView(docked, null, null);
  assert.deepEqual(idle, {
    statusLabel: '待機中', progressPercent: 0, currentLocation: 'セレネ港', routeLabel: '-', etaLabel: '-',
    fuelWarning: false, hasArrived: false, canCancel: false,
  });
  const lowFuel = { ...docked, fuel: { ...docked.fuel, remainingTons: docked.fuel.capacityTons * 0.2 } };
  assert.equal(getFleetCardView(lowFuel, null, null).fuelWarning, true);

  // 受注直後（積込中）：確定計画から航路と到着予想を出し、出発前なので取り消せる
  assert.equal(acceptWithPlan(store, tutorialWheatContract.id)?.kind, 'accepted');
  const state = store.getState().gameState;
  const loading = getFleetCardView(state.ships[0], voyageOf(state), contractOf(state));
  assert.equal(loading.statusLabel, '積込中');
  assert.equal(loading.routeLabel, 'セレネ港 → アルデラ港');
  assert.notEqual(loading.etaLabel, '-');
  assert.equal(loading.canCancel, true);
  assert.equal(loading.hasArrived, false);

  // 確定計画が壊れていれば「確認不可」
  const broken = { ...voyageOf(state), plannedNavigation: null };
  assert.equal(getFleetCardView(state.ships[0], broken, contractOf(state)).statusLabel, '確認不可');
  console.log('fleet card view assertions passed');
} finally {
  if (server) await server.close();
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage); else delete globalThis.localStorage;
}
