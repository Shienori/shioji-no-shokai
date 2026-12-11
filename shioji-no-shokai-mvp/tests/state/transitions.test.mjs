// ストアを通さない状態遷移（受注・時間経過と自動精算・出発前の取り消し・到着報告）を直接確かめる。入力の状態は書き換えない。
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
  const { cancelContractTransition } = await load('state/cancelContract');
  const { markArrivalReportRead, selectUnreadArrivalReport } = await load('state/arrivalReport');
  const { tutorialWheatContract } = await load('data/contracts');
  const { planReview } = await loadPlannedAcceptance(server);

  const start = Date.UTC(2026, 11, 11, 3, 0);
  const initial = createInitialGameState(start);
  const frozen = JSON.stringify(initial);

  // 精算できるものが無ければ拒否
  assert.equal(settleContractTransition(initial, start).kind, 'rejected');
  assert.equal(cancelContractTransition(initial, initial.ships[0].id, start).kind, 'rejected');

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

  // 出発前なら取り消せる：前払いの燃料代は全額戻り、依頼主の評判が下がり、チュートリアルはまた受けられる
  const cancelled = cancelContractTransition(accepted.next, review.shipId, start + 1000);
  assert.equal(cancelled.kind, 'cancelled');
  assert.equal(cancelled.cancellationFee, 0);
  assert.equal(cancelled.next.money, accepted.next.money + cancelled.fuelRefundGold);
  assert.equal(cancelled.next.money, initial.money);
  assert.equal(voyageOf(cancelled.next), null);
  assert.equal(cancelled.next.ships[0].status, 'docked');
  assert.equal(cancelled.next.tutorialCompleted, false);
  const shipperRep = (st) => st.reputations.find((item) => item.shipperId === contractOf(accepted.next).shipperId).value;
  assert.equal(shipperRep(cancelled.next), shipperRep(accepted.next) - 0.25);
  assert.ok(cancelled.next.voyageMemos[0].cancellation);
  assert.equal(selectUnreadArrivalReport(cancelled.next), null);

  // 時間を進めると荷卸完了まで進み、自動で精算される
  let state = accepted.next;
  let beforeSettle = state;
  for (let minute = 1; minute <= 6 * 60 && voyageOf(state) !== null; minute += 1) {
    beforeSettle = state;
    state = advanceGameState(state, start + minute * 60_000);
  }
  assert.equal(voyageOf(state), null);
  assert.equal(contractOf(state), null);
  // 出航後は取り消せない
  assert.equal(voyageOf(beforeSettle).phase === 'loading', false);
  assert.equal(cancelContractTransition(beforeSettle, review.shipId, start).kind, 'rejected');
  const memo = state.voyageMemos[0];
  assert.ok(memo.settlement);
  assert.equal(memo.settlement.finalPayout, 270);
  assert.deepEqual(memo.settlement.expenses, []);
  assert.equal(state.money, beforeSettle.money + memo.settlement.finalPayout);
  assert.equal(settleContractTransition(state, start).kind, 'rejected');
  // 到着報告は一度だけ
  assert.equal(selectUnreadArrivalReport(state)?.voyageNumber, memo.voyageNumber);
  const read = markArrivalReportRead(state, memo.voyageNumber);
  assert.equal(selectUnreadArrivalReport(read), null);

  console.log('State transitions: passed.');
} finally { if (server) await server.close(); }
