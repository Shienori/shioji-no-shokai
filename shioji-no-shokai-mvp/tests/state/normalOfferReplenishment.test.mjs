import assert from 'node:assert/strict';
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Run from the project directory: node tests/normalOfferReplenishment.test.mjs
const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
} });
const originalNow = Date.now;
const originalRandom = Math.random;
const now = 1792599200000;
Date.now = () => now;
let server;
let restoreFixture = () => {};
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { useGameStore: store } = await server.ssrLoadModule('/src/state/gameStore.ts');
  const { contractTemplates, getContractTemplateById, getContractDifficulty, tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { evaluateContractAcceptance } = await server.ssrLoadModule('/src/domain/contract/contractAcceptance.ts');
  const { getPortHexId } = await server.ssrLoadModule('/src/data/map/hexMap.ts');
  const { loadPlannedAcceptance } = await import('../helpers/plannedAcceptance.mjs');
  const { acceptWithPlan } = await loadPlannedAcceptance(server);
  const seed = structuredClone(store.getState().gameState);
  const portId = 'port_aldera';
  const ids = ['contract_aldera_002', 'contract_aldera_003', 'contract_aldera_001', 'contract_aldera_005', 'contract_aldera_004'];
  const [n1, n2, easy, n3, hard] = ids;
  let passed = 0;
  const normalCount = offers => offers.filter(offer => getContractDifficulty(getContractTemplateById(offer.templateId)) === 'normal').length;
  const offer = (templateId, index) => ({ id: `fixture_${index}_${templateId}`, templateId, generatedAt: now - 1000, deadlineAt: now + (index + 1) * 86400000, timeAllowanceRatio: 2, offeredReward: 500 });
  function reset(templateIds) {
    storage.clear();
    const state = structuredClone(seed);
    state.selectedPortId = portId;
    state.assignments = [];
    state.ships[0] = { ...state.ships[0], currentPortId: portId, currentHexId: getPortHexId(portId), status: 'docked', activeContractId: null };
    state.portOffers[portId] = templateIds.map(offer);
    store.setState({ gameState: state, selectedContractId: null, selectedShipId: null });
    return state;
  }
  function acceptAndCheck(templateIds, acceptedId, expectedNormal) {
    const before = reset(templateIds);
    const acceptedOffer = before.portOffers[portId].find(item => item.templateId === acceptedId);
    assert.ok(acceptedOffer, 'fixture must contain the requested offer');
    const acceptance = evaluateContractAcceptance(getContractTemplateById(acceptedId), before.ships[0], before, now, acceptedOffer.id);
    assert.equal(acceptance.canAccept, true, `replenishment fixture must be eligible: ${acceptance.reason}`);
    const remaining = before.portOffers[portId].filter(item => item.id !== acceptedOffer.id);
    const remainingSnapshot = structuredClone(remaining);
    const otherPorts = Object.fromEntries(Object.entries(before.portOffers).filter(([id]) => id !== portId));
    assert.equal(acceptWithPlan(store, acceptedOffer.id)?.kind, 'accepted');
    const after = store.getState().gameState;
    assert.ok(contractOf(after), 'fixture must be accepted');
    assert.equal(contractOf(after).deadlineAt, acceptedOffer.deadlineAt);
    const result = after.portOffers[portId];
    assert.equal(result.length, 3);
    assert.deepEqual(result.slice(0, remaining.length), remainingSnapshot);
    remaining.forEach((item, index) => assert.strictEqual(result[index], item));
    assert.ok(result.slice(remaining.length).every(item => !remaining.some(old => old.templateId === item.templateId)));
    assert.deepEqual(Object.fromEntries(Object.entries(after.portOffers).filter(([id]) => id !== portId)), otherPorts);
    if (expectedNormal === null) assert.ok(normalCount(result) >= 2);
    else assert.equal(normalCount(result), expectedNormal);
    passed += 1;
    return result;
  }

  const oversized = getContractTemplateById(n1);
  assert.equal(getContractDifficulty(oversized), 'normal');
  const originalQuantity = oversized.quantity;
  restoreFixture = () => { oversized.quantity = originalQuantity; };
  // 今の依頼データはすべて積めるので、積載超過の確認だけ数量を一時的に増やす
  oversized.quantity = 40;
  const blocked = reset([n1, n2, easy]);
  const blockedOffer = blocked.portOffers[portId].find(item => item.templateId === n1);
  assert.equal(evaluateContractAcceptance(oversized, blocked.ships[0], blocked, now, blockedOffer.id).canAccept, false);
  let blockedResult;
  try { blockedResult = acceptWithPlan(store, blockedOffer.id); } catch { blockedResult = undefined; }
  assert.notEqual(blockedResult?.kind, 'accepted');
  assert.equal(store.getState().gameState, blocked);
  assert.equal(storage.size, 0);
  passed += 1;
  // Test-local 4-lot payload isolates replenishment from the 10t capacity rule.
  oversized.quantity = 4;

  for (const random of [() => 0, () => 0.999999]) {
    Math.random = random;
    acceptAndCheck([n1, n2, easy], n1, 2);
    acceptAndCheck([n1, n2, hard], n2, 2);
    const flexible = acceptAndCheck([n1, n2, easy], easy, null);
    assert.ok(normalCount(flexible) >= 2);
    acceptAndCheck([n1, easy, hard], n1, 1);
    // 残りがnormal 2件なら補充枠の難易度は問わない（候補プールの増加で乱数結果が変わるため件数固定はしない）
    acceptAndCheck([n1, n2, n1], n1, null);
  }

  const difficulties = contractTemplates.map(template => template.difficulty);
  try {
    // Force a normal shortage while retaining actual routes and templates.
    contractTemplates.forEach(template => { template.difficulty = template.id === n2 ? 'normal' : 'easy'; });
    Math.random = () => 0;
    acceptAndCheck([n1, n2, easy], n1, 1);
    const originals = contractTemplates.slice();
    try {
      contractTemplates.splice(0, contractTemplates.length, ...originals.filter(template => [n1, n2].includes(template.id)));
      const before = reset([n1, n2]);
      const acceptedOffer = before.portOffers[portId].find(item => item.templateId === n1);
      assert.ok(acceptedOffer, 'fixture must contain the requested offer');
      const acceptance = evaluateContractAcceptance(getContractTemplateById(n1), before.ships[0], before, now, acceptedOffer.id);
      assert.equal(acceptance.canAccept, true, `pool-exhaustion fixture must be eligible: ${acceptance.reason}`);
      assert.equal(acceptWithPlan(store, acceptedOffer.id)?.kind, 'accepted');
      assert.ok(contractOf(store.getState().gameState));
      const result = store.getState().gameState.portOffers[portId];
      assert.equal(result.length, 2, 'pool exhaustion may leave fewer than three offers');
      assert.equal(new Set(result.map(item => item.templateId)).size, 2);
      assert.deepEqual(result[0], before.portOffers[portId][1]);
      passed += 1;
    } finally {
      contractTemplates.splice(0, contractTemplates.length, ...originals);
    }
  } finally {
    contractTemplates.forEach((template, index) => { template.difficulty = difficulties[index]; });
  }

  const existingPortIds = ['port_selene', 'port_aldera', 'port_rigel', 'port_mira'];
  for (const random of [() => 0, () => 0.999999]) {
    Math.random = random;
    store.getState().resetGame();
    const initialOffers = store.getState().gameState.portOffers;
    for (const id of existingPortIds) {
      const offers = initialOffers[id];
      assert.equal(offers.length, 3);
      assert.ok(normalCount(offers) >= 2);
      assert.equal(new Set(offers.map(item => item.templateId)).size, 3);
      assert.ok(offers.every(item => item.templateId !== tutorialWheatContract.id));
    }
    passed += 1;
    const state = store.getState().gameState;
    store.setState({ gameState: { ...state, nextRefreshAt: now } });
    store.getState().tick();
    const refreshedOffers = store.getState().gameState.portOffers;
    for (const id of existingPortIds) {
      const offers = refreshedOffers[id];
      assert.equal(offers.length, 3);
      assert.ok(normalCount(offers) >= 2);
      assert.equal(new Set(offers.map(item => item.templateId)).size, 3);
    }
    passed += 1;
  }
  console.log(JSON.stringify({ passed }, null, 2));
} finally {
  restoreFixture();
  if (server) await server.close();
  Date.now = originalNow;
  Math.random = originalRandom;
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
  else delete globalThis.localStorage;
}
