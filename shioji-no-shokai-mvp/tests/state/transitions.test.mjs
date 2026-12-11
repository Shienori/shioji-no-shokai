// ストアを通さない状態遷移（受注・時間経過・精算）を直接確かめる。入力の状態は書き換えない。
import assert from 'node:assert/strict';
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { loadPlannedAcceptance } from '../helpers/plannedAcceptance.mjs';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) } });

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const load = (name) => server.ssrLoadModule(`/src/${name}.ts`);
  const { createInitialGameState } = await load('state/initialState');
  const { acceptContractTransition } = await load('state/acceptContract');
  const { settleContractTransition } = await load('state/settleContract');
  const { advanceGameState } = await load('state/clock');
  const { tutorialWheatContract } = await load('data/contracts');
  const { planReview } = await loadPlannedAcceptance(server);

  const start = Date.UTC(2026, 11, 11, 3, 0);
  const initial = createInitialGameState(start);
  const frozen = JSON.stringify(initial);

  // 精算できるものが無ければ拒否
  assert.equal(settleContractTransition(initial).kind, 'rejected');

  // チュートリアルを受注
  const review = planReview(initial, tutorialWheatContract.id, { now: start });
  const request = { offerId: tutorialWheatContract.id, shipId: review.shipId, selectedSpeedKnots: review.selectedSpeedKnots, reviewedPlan: review };
  const accepted = acceptContractTransition(initial, request, start);
  assert.equal(accepted.kind, 'accepted');
  assert.equal(JSON.stringify(initial), frozen, '受注で元の状態が書き換わった');
  assert.equal(contractOf(accepted.next).id, accepted.contractId);
  assert.equal(accepted.next.voyageMemos.length, 1);
  assert.equal(accepted.next.tutorialCompleted, true);

  // 受注中はもう一件受けられない
  assert.equal(acceptContractTransition(accepted.next, request, start).kind, 'rejected');
  // 速力を書き換えた計画は拒否
  assert.equal(acceptContractTransition(initial, { ...request, selectedSpeedKnots: request.selectedSpeedKnots + 100 }, start).kind, 'rejected');

  // 時間を進めると荷卸完了まで進み、精算できる
  let state = accepted.next;
  for (let minute = 1; minute <= 6 * 60 && voyageOf(state).phase !== 'completed'; minute += 1) {
    state = advanceGameState(state, start + minute * 60_000);
  }
  assert.equal(voyageOf(state).phase, 'completed');
  const settled = settleContractTransition(state);
  assert.equal(settled.kind, 'settled');
  assert.equal(settled.next.money, state.money + settled.finalPayout);
  assert.equal(voyageOf(settled.next), null);
  assert.equal(contractOf(settled.next), null);
  assert.equal(settled.next.voyageMemos[0].settlement.finalPayout, settled.finalPayout);
  assert.equal(settleContractTransition(settled.next).kind, 'rejected');

  console.log('State transitions: passed.');
} finally { if (server) await server.close(); }
