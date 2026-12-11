// ホームに出す値（ui/presenters/homeView.ts）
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
  const { getHomeShipView } = await server.ssrLoadModule('/src/ui/presenters/homeView.ts');
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { loadPlannedAcceptance } = await import('../../helpers/plannedAcceptance.mjs');
  const { acceptWithPlan } = await loadPlannedAcceptance(server);

  // 依頼のない船：いる港で待機中。依頼板はその港で開く
  const idleShip = store.getState().gameState.ships[0];
  const idle = getHomeShipView(idleShip, null, null, Date.now());
  assert.equal(idle.headline, 'セレネ港で待機中');
  assert.equal(idle.contract, null);
  assert.equal(idle.boardPortId, 'port_selene');
  assert.equal(idle.sailing, false);

  // 受注直後：積み込み中で、行き先・到着予定・報酬・航路を出す
  assert.equal(acceptWithPlan(store, tutorialWheatContract.id)?.kind, 'accepted');
  const state = store.getState().gameState;
  const loading = getHomeShipView(state.ships[0], voyageOf(state), contractOf(state), state.currentGameTime);
  assert.equal(loading.headline, 'セレネ港で積み込み中（このあとアルデラ港へ）');
  assert.equal(loading.contract.rewardLabel, '270 G');
  assert.match(loading.card.etaLabel, /ごろ（あと/);
  assert.ok(loading.map.routeHexIds.length > 1, '航路が出ていない');
  console.log('home view assertions passed');
} finally {
  if (server) await server.close();
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage); else delete globalThis.localStorage;
}
