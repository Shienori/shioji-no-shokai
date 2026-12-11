import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Run: node tests/unifiedOfferedReward.test.mjs
let server;
try {
  server = await createServer({
    root: fileURLToPath(new URL('../../../', import.meta.url)),
    server: { middlewareMode: true },
    appType: 'custom',
  });
  const { calculateOfferedReward } = await server.ssrLoadModule('/src/domain/contract/offeredReward.ts');
  const { getShortestSailingDistanceNm } = await server.ssrLoadModule('/src/domain/map/routeDistance.ts');
  const { getRouteHexIds } = await server.ssrLoadModule('/src/domain/map/routePath.ts');
  const { HEX_DISTANCE_NM } = await server.ssrLoadModule('/src/domain/map/hexMap.ts');
  const { routes } = await server.ssrLoadModule('/src/data/routes.ts');
  const { cargoLots } = await server.ssrLoadModule('/src/data/cargoLots.ts');
  let passed = 0;
  const reward = (cargoId, quantityLots, baseDistanceNm = 30) =>
    calculateOfferedReward({ cargoId, quantityLots, baseDistanceNm });

  // Explicit 30nm fixture, not an assertion about the current world map.
  // 運賃トン（tとm³の大きい方）×品目係数×(2＋3.5×基準時間＋0.1×距離)。30海里＝5時間で1運賃トンあたり22.5。
  assert.equal(reward('cargo_wheat', 10), 338); // 10t・15m³ → 15運賃トン
  assert.equal(reward('cargo_wheat', 2), 68);
  assert.equal(reward('cargo_salt', 1), 23);
  assert.equal(reward('cargo_ship_nails', 1), 23); // 重さ側 1t
  assert.equal(reward('cargo_planks', 1), 36); // 2m³×0.8
  assert.equal(reward('cargo_beams', 1), 45); // 2.5m³×0.8
  assert.equal(reward('cargo_charcoal', 1), 36);
  assert.equal(reward('cargo_tableware', 1), 50); // 2m³×1.1
  assert.equal(reward('cargo_silk', 1), 40); // 1.5m³×1.2
  assert.equal(reward('cargo_wheat', 10, 60), 645);
  passed += 10;

  const coefficients = {
    cargo_wheat: 1, cargo_wine: 1.1, cargo_dried_fish: 1,
    cargo_farm_tools: 1, cargo_axes_saws: 1, cargo_ship_nails: 1,
    cargo_salt: 1, cargo_spices: 1.2, cargo_tableware: 1.1, cargo_silk: 1.2,
    cargo_planks: 0.8, cargo_beams: 0.8, cargo_charcoal: 0.8,
  };
  assert.equal(cargoLots.length, Object.keys(coefficients).length);
  for (const lot of cargoLots) {
    assert.equal(lot.rewardMultiplier, coefficients[lot.id]);
    const before = structuredClone(lot);
    reward(lot.id, 1);
    assert.deepEqual(lot, before);
    passed += 2;
  }
  for (const quantity of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => reward('cargo_wheat', quantity));
    passed += 1;
  }
  for (const distance of [0, -1, NaN, Infinity]) {
    assert.throws(() => reward('cargo_wheat', 1, distance));
    passed += 1;
  }
  assert.throws(() => reward('unknown_cargo', 1));
  assert.throws(() => reward('cargo_wheat', Number.MAX_SAFE_INTEGER));
  passed += 2;

  for (const route of routes) {
    const ids = getRouteHexIds(route.fromPortId, route.toPortId);
    assert.ok(ids && ids.length >= 2);
    // 報酬にも使う距離は、港のマスを0として海のマスだけを数える（航海計画・燃料と同じ）
    assert.equal(getShortestSailingDistanceNm(route.fromPortId, route.toPortId), (ids.length - 2) * HEX_DISTANCE_NM);
    passed += 1;
  }
  assert.throws(() => getShortestSailingDistanceNm('port_selene', 'port_selene'));
  assert.throws(() => getShortestSailingDistanceNm('unknown_port', 'port_aldera'));
  passed += 2;
  console.log(JSON.stringify({ passed }, null, 2));
} finally {
  if (server) await server.close();
}
