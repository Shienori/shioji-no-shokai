import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Run: node tests/contractDifficultySchedule.test.mjs
const originalRandom = Math.random;
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { createOfferedContract, createAcceptedContract, calculateContractSchedule, calculateTemplateOfferedReward } = await server.ssrLoadModule('/src/domain/contract/contractSchedule.ts');
  const { contractTemplates, tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { getRouteById } = await server.ssrLoadModule('/src/data/routes.ts');
  const { getShortestSailingDistanceNm } = await server.ssrLoadModule('/src/domain/map/routeDistance.ts');
  const { GAME_TIME_MULTIPLIER } = await server.ssrLoadModule('/src/data/gameConstants.ts');
  const generatedAt = 1792599200000;
  const hour = 3600000;
  const roundUp = value => Math.ceil(value / 1800000) * 1800000;
  const ranges = { hard: [1, 1.5], normal: [1.5, 2.5], easy: [2.5, 3] };
  let passed = 0;
  for (const difficulty of ['hard', 'normal', 'easy', undefined]) {
    const template = { ...contractTemplates[1], difficulty };
    const snapshot = structuredClone(template);
    const route = getRouteById(template.routeId);
    const sailingNm = getShortestSailingDistanceNm(route.fromPortId, route.toPortId);
    const [minimum, maximum] = ranges[difficulty ?? 'normal'];
    for (const random of [0, 0.25, 0.5, 0.999999, 1 - Number.EPSILON / 2]) {
      Math.random = () => random;
      const offer = createOfferedContract(template, route, generatedAt);
      assert.ok(offer.timeAllowanceRatio >= minimum);
      assert.ok(difficulty === 'easy' ? offer.timeAllowanceRatio <= maximum : offer.timeAllowanceRatio < maximum);
      if (random === 0) assert.equal(offer.timeAllowanceRatio, minimum);
      assert.equal(offer.deadlineAt, roundUp(generatedAt + (sailingNm / 6 * offer.timeAllowanceRatio + 1) * hour / GAME_TIME_MULTIPLIER));
      assert.equal(offer.generatedAt, generatedAt);
      assert.equal(offer.templateId, template.id);
      const accepted = createAcceptedContract(template, generatedAt + 600000, offer.deadlineAt, offer.offeredReward);
      assert.equal(accepted.deadlineAt, offer.deadlineAt, 'accepting later must not extend the deadline');
      // 報酬はテンプレートの固定値ではなく貨物・距離から算定する
      assert.equal(offer.offeredReward, calculateTemplateOfferedReward(template));
      assert.equal(accepted.reward.offeredReward, offer.offeredReward);
      assert.deepEqual(template, snapshot);
      passed += 1;
    }
  }
  Math.random = () => 0.5;
  const route = getRouteById(tutorialWheatContract.routeId);
  const schedule = calculateContractSchedule(tutorialWheatContract, route, generatedAt);
  assert.equal(schedule.deadlineAt, roundUp(generatedAt + tutorialWheatContract.deadlineHours * hour / GAME_TIME_MULTIPLIER));
  // 標準所要時間＝最短経路の実航行距離（海HEX数×20海里）を6ノットで走る時間
  assert.equal(schedule.voyageDurationMs, getShortestSailingDistanceNm(route.fromPortId, route.toPortId) / 6 * hour / GAME_TIME_MULTIPLIER);
  // チュートリアル依頼も通常依頼と同じ式（ロット貨物量×最短経路距離）で報酬を出す（2026-12-10 決定）。
  // 袋詰め小麦8ロット＝8t・12m³、実際に走る40海里（1マス20海里、2026-12-12）。運賃の桁は 1/10（2026-12-11）。報酬も走る距離で計算（2026-12-11）→ 352G。
  assert.equal(calculateTemplateOfferedReward(tutorialWheatContract), 352);
  passed += 1;
  for (const template of contractTemplates.filter(item => item.id !== tutorialWheatContract.id)) {
    const route = getRouteById(template.routeId);
    const offer = createOfferedContract(template, route, generatedAt);
    const [minimum, maximum] = ranges[template.difficulty ?? 'normal'];
    assert.ok(offer.timeAllowanceRatio >= minimum && offer.timeAllowanceRatio < maximum);
    passed += 1;
  }
  console.log(JSON.stringify({ passed }, null, 2));
} finally {
  Math.random = originalRandom;
  if (server) await server.close();
}
