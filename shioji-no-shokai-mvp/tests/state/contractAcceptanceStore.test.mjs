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
  clear: () => storage.clear(),
} });
const originalNow = Date.now;
const now = 1792599200000;
Date.now = () => now;
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { getContractPoolByPort, tutorialWheatContract, contractTemplates } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { getCargoLotById } = await server.ssrLoadModule('/src/data/cargoLots.ts');
  const { createCargoLotSnapshot } = await server.ssrLoadModule('/src/domain/cargo/cargoLotUnits.ts');
  const { cargoFitsLotShip } = await server.ssrLoadModule('/src/domain/cargo/lotContract.ts');
  const { getRouteById } = await server.ssrLoadModule('/src/data/routes.ts');
  const { buildVoyagePlanRoute } = await server.ssrLoadModule('/src/domain/voyage/voyagePlanRoute.ts');
  const { createConfirmedPlanReview } = await server.ssrLoadModule('/src/domain/voyage/confirmedPlanReview.ts');
  const { loadPlannedAcceptance } = await import('../helpers/plannedAcceptance.mjs');
  const { planReview } = await loadPlannedAcceptance(server);
  const { loadGame } = await server.ssrLoadModule('/src/persistence/save.ts');
  const { evaluateContractAcceptance } = await server.ssrLoadModule('/src/domain/contract/contractAcceptance.ts');
  const seed = structuredClone(store.getState().gameState);
  const ship = seed.ships[0];
  const portId = ship.currentPortId;
  const fits = item => cargoFitsLotShip(createCargoLotSnapshot(getCargoLotById(item.cargoId), item.quantity), ship);
  const template = getContractPoolByPort(portId).find(item => item.id !== tutorialWheatContract.id && fits(item));
  assert.ok(template, 'fixture needs an initial-ship-compatible normal offer');
  // 今の依頼データはすべて潮鳴号に積めるので、積載超過の確認用に一時的なテンプレートを足す
  const oversized = { ...template, id: 'contract_test_oversized', quantity: 40 };
  contractTemplates.push(oversized);
  assert.ok(!fits(oversized), 'fixture needs an offer that exceeds the ship capacity');
  const a = { id: 'offer_test_a', templateId: template.id, generatedAt: now, deadlineAt: now + 86400000, timeAllowanceRatio: 1, offeredReward: 500 };
  const b = { ...a, id: 'offer_test_b', deadlineAt: now + 2 * 86400000 };
  const checks = [];
  function reset(offers = [a, b]) {
    storage.clear();
    const state = structuredClone(seed);
    state.selectedPortId = portId;
    state.assignments = [];
    state.tutorialCompleted = false; state.acceptedContractIds = []; state.voyageMemos = [];
    state.ships[0].status = 'docked'; state.ships[0].activeContractId = null;
    state.portOffers = { ...state.portOffers, [portId]: structuredClone(offers) };
    store.setState({ gameState: state, selectedContractId: null, selectedShipId: null });
    return state;
  }
  // 画面で作った計画（offer a 相当）を持ったまま、状態が変わってから受注を押した場合を再現する
  function staleReview(id) {
    const endpoints = getRouteById(template.routeId);
    const built = buildVoyagePlanRoute({ departurePortId: endpoints.fromPortId, destinationPortId: endpoints.toPortId }, { stops: [], legs: [{ waypointHexIds: [] }] });
    return createConfirmedPlanReview(id, template, ship, built.route, ship.cruisingSpeedKnots, now, a.deadlineAt);
  }
  const accept = id => { const review = planReview(store.getState().gameState, id, { now }); return store.getState().acceptContract(id, ship.id, review.selectedSpeedKnots, review); };
  function reject(id, change = () => {}) {
    const state = reset(); change(state);
    const snapshot = JSON.stringify(state);
    let review;
    try { review = planReview(state, id, { now }); } catch { review = staleReview(id); }
    const result = store.getState().acceptContract(id, ship.id, review.selectedSpeedKnots, review);
    assert.notEqual(result?.kind, 'accepted');
    assert.equal(JSON.stringify(store.getState().gameState), snapshot);
    assert.equal(storage.size, 0, 'rejection must not save');
  }
  reset();
  assert.equal(accept(b.id)?.kind, 'accepted');
  let state = store.getState().gameState;
  assert.equal(contractOf(state).templateId, template.id);
  assert.equal(contractOf(state).deadlineAt, b.deadlineAt);
  assert.ok(state.portOffers[portId].some(offer => offer.id === a.id));
  assert.ok(!state.portOffers[portId].some(offer => offer.id === b.id));
  assert.equal(state.portOffers[portId].length, 3);
  assert.equal(voyageOf(state).contractId, contractOf(state).id);
  assert.equal(state.ships[0].activeContractId, contractOf(state).id);
  assert.equal(state.voyageMemos[0].contractId, contractOf(state).id);
  checks.push('second duplicate accepted with exact deadline; only selected offer consumed; references agree');
  const loaded = loadGame();
  assert.equal(contractOf(loaded).id, contractOf(state).id);
  assert.equal(voyageOf(loaded).contractId, contractOf(loaded).id);
  assert.equal(contractOf(loaded).deadlineAt, b.deadlineAt);
  checks.push('save/load retains accepted identity, deadline and voyage reference');
  const acceptedSnapshot = JSON.stringify(state);
  const second = staleReview(b.id);
  store.getState().acceptContract(b.id, ship.id, second.selectedSpeedKnots, second);
  assert.equal(JSON.stringify(store.getState().gameState), acceptedSnapshot);
  checks.push('double acceptance blocked');
  reject(template.id); checks.push('normal template ID rejected');
  reject('missing_offer'); checks.push('unknown offer rejected without throwing');
  reject(a.id, state => { state.portOffers[portId] = [b]; }); checks.push('stale offer not substituted');
  reject(a.id, state => { state.portOffers[portId][0].deadlineAt = now; }); checks.push('deadline equality rejected');
  reject(a.id, state => { state.portOffers[portId][0].deadlineAt = NaN; }); checks.push('nonfinite deadline rejected');
  reject(a.id, state => {
    const otherPort = Object.keys(state.portOffers).find(id => id !== portId);
    assert.ok(otherPort); state.selectedPortId = otherPort;
  }); checks.push('offer in another port rejected');
  reject(a.id, state => { state.ships[0].status = 'sailing'; }); checks.push('busy ship rejected');
  reject(a.id, state => { state.portOffers[portId][0].templateId = oversized.id; }); checks.push('capacity restriction retained');
  reject(a.id, state => { state.portOffers[portId][0].templateId = 'missing_template'; }); checks.push('invalid template rejected');
  const fixture = reset([{ ...a, deadlineAt: now }, b]);
  assert.equal(evaluateContractAcceptance(template, fixture.ships[0], fixture, now, b.id).canAccept, true);
  assert.equal(accept(b.id)?.kind, 'accepted');
  assert.equal(contractOf(store.getState().gameState).deadlineAt, b.deadlineAt);
  checks.push('expired sibling does not block valid selected duplicate');
  reset([]);
  assert.equal(accept(tutorialWheatContract.id)?.kind, 'accepted');
  state = store.getState().gameState;
  assert.equal(contractOf(state).templateId, tutorialWheatContract.id);
  assert.equal(state.tutorialCompleted, true);
  assert.deepEqual(state.portOffers[portId], []);
  checks.push('fixed tutorial works without a normal offer');
  reject(tutorialWheatContract.id, state => { state.tutorialCompleted = true; });
  reject(tutorialWheatContract.id, state => { state.acceptedContractIds = [tutorialWheatContract.id]; });
  checks.push('completed tutorial and legacy history prevent reacceptance');
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
} finally {
  if (server) await server.close();
  Date.now = originalNow;
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
  else delete globalThis.localStorage;
}
