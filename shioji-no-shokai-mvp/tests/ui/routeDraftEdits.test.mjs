// 航路エディタの編集操作（ui/voyagePlan/routeDraftEdits.ts）を画面なしで確かめる。
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const edits = await server.ssrLoadModule('/src/ui/voyagePlan/routeDraftEdits.ts');
  const { buildVoyagePlanRoute } = await server.ssrLoadModule('/src/domain/voyage/voyagePlanRoute.ts');
  const { hexMap, getPortHexId } = await server.ssrLoadModule('/src/data/map/hexMap.ts');
  const { getMapCenter } = await server.ssrLoadModule('/src/ui/map/mapGeometry.ts');

  const endpoints = { departurePortId: 'port_selene', destinationPortId: 'port_aldera' };
  const initial = edits.createInitialRouteDraft();
  assert.deepEqual(initial, { stops: [], legs: [{ waypointHexIds: [] }] });
  assert.equal(edits.isRouteDraftEdited(initial), false);
  const shortest = buildVoyagePlanRoute(endpoints, initial);
  assert.ok(shortest.ok);
  const routeIds = shortest.route.sections[0].hexIds;

  // 海のHEXをタップ：航路に通過地点を足す。もう一度タップすると案内だけ出す
  const sea = hexMap.find(hex => hex.kind === 'sea' && !routeIds.includes(hex.id)
    && buildVoyagePlanRoute(endpoints, { stops: [], legs: [{ waypointHexIds: [hex.id] }] }).ok);
  assert.ok(sea, '航路に足せる海のHEXがある');
  const tapped = edits.applyHexTap(initial, 0, routeIds, sea.id, endpoints);
  assert.equal(tapped.kind, 'commit');
  assert.deepEqual(tapped.draft.legs[0].waypointHexIds, [sea.id]);
  assert.equal(edits.isRouteDraftEdited(tapped.draft), true);
  assert.equal(edits.countWaypoints(tapped.draft), 1);
  assert.deepEqual(initial.legs[0].waypointHexIds, [], '元の下書きは変えない');
  assert.equal(edits.applyHexTap(tapped.draft, 0, routeIds, sea.id, endpoints).kind, 'message');

  // 出発港・最終目的港はタップしても寄港にならない
  for (const portId of [endpoints.departurePortId, endpoints.destinationPortId]) {
    const result = edits.applyHexTap(initial, 0, routeIds, getPortHexId(portId), endpoints);
    assert.deepEqual(result, { kind: 'message', message: '出発港と最終目的港は固定です。' });
  }

  // ほかの港をタップ：区間を2つに分けて途中寄港にする。同じ港をもう一度タップすると選ぶだけ
  const stopTap = edits.applyHexTap(tapped.draft, 0, routeIds, getPortHexId('port_rigel'), endpoints);
  assert.equal(stopTap.kind, 'commit');
  assert.equal(stopTap.selectStopIfValid, 0);
  assert.deepEqual(stopTap.draft.stops, [{ portId: 'port_rigel', refuelTargetPercent: 100 }]);
  assert.equal(stopTap.draft.legs.length, 2);
  assert.equal(edits.countWaypoints(stopTap.draft), 1);
  assert.deepEqual(edits.applyHexTap(stopTap.draft, 0, routeIds, getPortHexId('port_rigel'), endpoints), { kind: 'selectStop', index: 0 });

  // 補油目標・寄港の削除（前後の通過地点はつながる）
  const half = edits.setStopRefuelTarget(stopTap.draft, 0, 50);
  assert.equal(half.stops[0].refuelTargetPercent, 50);
  assert.equal(stopTap.draft.stops[0].refuelTargetPercent, 100);
  const merged = edits.removeStop(half, 0);
  assert.deepEqual(merged, { stops: [], legs: [{ waypointHexIds: [sea.id] }] });

  // 通過地点の置き換え・削除
  const other = hexMap.find(hex => hex.kind === 'sea' && hex.id !== sea.id);
  assert.deepEqual(edits.replaceWaypoint(tapped.draft, 0, 0, other.id).legs[0].waypointHexIds, [other.id]);
  assert.deepEqual(edits.removeWaypoint(tapped.draft, 0, 0), initial);

  // ドラッグ先：海のHEXの中心ならそのHEX、地図から遠く離れた点なら null
  assert.equal(edits.findSeaHexAtPoint(getMapCenter(sea)), sea.id);
  assert.equal(edits.findSeaHexAtPoint({ x: 1e6, y: 1e6 }), null);
  // 航路上でいちばん近い位置
  assert.equal(edits.findNearestRouteIndex(routeIds, routeIds[1]), 1);

  console.log('route draft edit assertions passed');
} finally {
  if (server) await server.close();
}
