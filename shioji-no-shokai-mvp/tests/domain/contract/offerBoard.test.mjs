// 依頼板：各港3件・通常難度2件以上、受注後の補充、定時更新。
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const load = (name) => server.ssrLoadModule(`/src/${name}.ts`);
  const board = await load('domain/contract/offerBoard');
  const { getContractTemplateById, getContractDifficulty, tutorialWheatContract } = await load('data/contracts');
  const { ports } = await load('data/ports');
  const { createInitialGameState } = await load('state/initialState');

  const now = Date.UTC(2026, 11, 11, 3, 20);
  const isNormal = (offer) => getContractDifficulty(getContractTemplateById(offer.templateId)) === 'normal';

  for (let round = 0; round < 20; round += 1) {
    const offers = board.createInitialPortOffers(now);
    assert.deepEqual(Object.keys(offers).sort(), ports.map((port) => port.id).sort());
    for (const [portId, list] of Object.entries(offers)) {
      assert.ok(list.length <= board.OFFERS_PER_PORT, portId);
      assert.ok(list.every((offer) => offer.templateId !== tutorialWheatContract.id));
      assert.equal(new Set(list.map((offer) => offer.templateId)).size, list.length, `${portId} の依頼が重複`);
      assert.ok(list.every((offer) => offer.generatedAt === now));
      const normals = list.filter(isNormal).length;
      assert.ok(normals >= Math.min(board.MIN_NORMAL_CONTRACTS, list.length), `${portId} 通常 ${normals}件`);
    }
  }

  // 受注した依頼は外れ、件数は元に戻る
  const state = createInitialGameState(now);
  const portId = 'port_selene';
  const before = state.portOffers[portId];
  const replenished = board.replenishAcceptedOffer(state, portId, before[0].id, now + 1);
  assert.equal(replenished.length, before.length);
  assert.ok(!replenished.some((offer) => offer.id === before[0].id));
  assert.deepEqual(replenished.slice(0, before.length - 1).map((offer) => offer.id), before.slice(1).map((offer) => offer.id));

  // 定時更新：時刻前は同じ状態、時刻を過ぎたら作り直して次の正時へ
  assert.equal(board.getNextRefreshTime(now), Date.UTC(2026, 11, 11, 4, 0));
  assert.equal(board.getNextRefreshTime(Date.UTC(2026, 11, 11, 4, 0)), Date.UTC(2026, 11, 11, 5, 0));
  assert.equal(board.refreshContractsIfDue(state, state.nextRefreshAt - 1), state);
  const refreshed = board.refreshContractsIfDue(state, state.nextRefreshAt);
  assert.notEqual(refreshed, state);
  assert.equal(refreshed.nextRefreshAt, state.nextRefreshAt + board.CONTRACT_REFRESH_INTERVAL_MS);
  assert.ok(Object.values(refreshed.portOffers).flat().every((offer) => offer.generatedAt === state.nextRefreshAt));

  console.log('Offer board: passed.');
} finally { if (server) await server.close(); }
