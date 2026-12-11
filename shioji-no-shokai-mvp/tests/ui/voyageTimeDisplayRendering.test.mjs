import assert from 'node:assert/strict';
import { voyageOf, contractOf, withAssignment } from '../helpers/assignment.mjs';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)),
    server: { middlewareMode: true }, appType: 'custom' });
  const load = name => server.ssrLoadModule('/src/' + name + '.ts');
  const { PlannedShipVoyageStatus } = await server.ssrLoadModule('/src/ui/fleet/PlannedShipVoyageStatus.tsx');
  const { createConfirmedPlanVoyage } = await load('domain/voyage/confirmedPlanVoyage');
  const { progressConfirmedPlanLifecycle } = await load('domain/voyage/confirmedPlanLifecycle');
  const { getPlannedShipPresentation } = await load('ui/presenters/plannedShipPresentation');
  const { buildVoyagePlanRoute } = await load('domain/voyage/voyagePlanRoute');
  const {createAcceptedContract,calculateTemplateOfferedReward}=await load('domain/contract/contractSchedule');
  const { getContractCargoLot } = await load('domain/cargo/lotContract');
  const { tutorialWheatContract: template } = await load('data/contracts');
  const { getRouteById } = await load('data/routes');
  const { initialShip } = await load('data/ships');
  const { ports } = await load('data/ports');
  const { GAME_TIME_MULTIPLIER: multiplier } = await load('data/gameConstants');
  const start = Date.UTC(2026, 10, 4, 23, 59, 30);
  const endpoints = getRouteById(template.routeId);
  const contract = createAcceptedContract(template,start,start + 86400000,calculateTemplateOfferedReward(template));
  const stop = ports.find(p => p.id !== endpoints.fromPortId && p.id !== endpoints.toPortId);
  const built = buildVoyagePlanRoute({ departurePortId: endpoints.fromPortId, destinationPortId: endpoints.toPortId },
    { stops: [{ portId: stop.id, refuelTargetPercent: 100 }], legs: [{ waypointHexIds: [] }, { waypointHexIds: [] }] });
  assert.equal(built.ok, true);
  const docked = structuredClone(initialShip);
  docked.fuel.capacityTons = 100;
  docked.fuel.remainingTons = 100;
  const voyage = createConfirmedPlanVoyage({ contract, ship: docked, route: built.route,
    selectedSpeedKnots: docked.cruisingSpeedKnots, operationTime: 0 });
  const initial = { currentGameTime: start, operationTime: 0,
    ships: [{ ...docked, status: 'loading', activeContractId: contract.id }],
    assignments: [{ shipId: voyage.shipId, contract, voyage }],
    voyageMemos: [{ contractId: contract.id, shipId: docked.id, acceptedAt: start, settlement: null }] };
  const calm = (_id, time) => ({ wind: { speedMps: 0, fromDeg: null }, startsAt: time, endsAt: time + 86400000 });
  const at = time => progressConfirmedPlanLifecycle({ ...initial, currentGameTime: time,
    operationTime: (time - start) * multiplier }, time, calm);
  const render = state => {
    const clock = { realTimeMs: state.currentGameTime, operationTimeMs: state.operationTime };
    // 現行仕様：時刻表示は船詳細画面の PlannedShipVoyageStatus のみ（船団カードには出さない）
    return [
      renderToStaticMarkup(createElement(PlannedShipVoyageStatus, { ship: state.ships[0],
        voyage: voyageOf(state), contract: contractOf(state), clock }))];
  };
  const check = (state, kind, label, time = null) => {
    const before = JSON.stringify(state);
    const output = render(state);
    for (const html of output) {
      assert.ok(html.includes(`data-voyage-time-kind="${kind}"`), kind);
      assert.ok(html.includes(label), label);
      if (time !== null) assert.ok(html.includes(`data-voyage-time-ms="${time}"`));
    }
    assert.deepEqual(render(JSON.parse(before)), output);
    assert.equal(JSON.stringify(state), before);
    return output;
  };
  const loading = check(initial, 'time', '到着予想時刻', voyage.forecastEtaRealTime);
  assert.ok(loading.every(html => html.includes('受注時に決めた計画の時刻です')));
  const sailing = at(voyage.departedRealTime + 1000);
  assert.equal(voyageOf(sailing).phase, 'sailing');
  check(sailing, 'time', '到着予想時刻', voyage.forecastEtaRealTime);
  const full = at(voyage.departedRealTime + 86400000);
  assert.equal(voyageOf(full).phase, 'completed');
  const fullModel = getPlannedShipPresentation(full.ships[0], voyageOf(full), contract);
  const arrival = fullModel.actualArrivalRealTime;
  assert.ok(Number.isFinite(arrival));
  const duration = getContractCargoLot(contract).unloadingDurationMs / multiplier;
  assert.ok(duration > 1);
  const justBefore = at(arrival - 1);
  assert.equal(voyageOf(justBefore).phase, 'sailing');
  check(justBefore, 'time', '到着予想時刻');
  const unloading = at(arrival + 1);
  assert.equal(voyageOf(unloading).phase, 'unloading');
  const expectedEnd = unloading.currentGameTime +
    (voyageOf(unloading).unloadingStartedAt + duration * multiplier - unloading.operationTime) / multiplier;
  for (const html of check(unloading, 'time', '荷役終了予定時刻', expectedEnd)) {
    assert.equal(html.includes('>到着予想時刻<'), false);
    assert.ok(html.includes('到着予定（受注時に決定）'));
  }
  const beforeEnd = at(arrival + duration - 1);
  assert.equal(voyageOf(beforeEnd).phase, 'unloading');
  check(beforeEnd, 'time', '荷役終了予定時刻');
  const afterEnd = at(arrival + duration + 1);
  assert.equal(voyageOf(afterEnd).phase, 'completed');
  for (const html of check(afterEnd, 'ready', '自動精算中')) {
    assert.equal(html.includes('>到着予想時刻<'), false);
    assert.equal(html.includes('>荷役終了予定時刻<'), false);
  }
  check(full, 'ready', '自動精算中');
  const call = voyageOf(full).plannedNavigation.checkpoint.portCalls[0];
  const intermediate = at(call.arrivedAtRealTime + 1);
  assert.equal(voyageOf(intermediate).phase, 'sailing');
  check(intermediate, 'time', '到着予想時刻');
  const broken = withAssignment(sailing, { ...voyageOf(sailing), plannedNavigation: null }, contractOf(sailing));
  for (const html of render(broken)) {
    assert.ok(html.includes('確認できません'));
    assert.equal(html.includes('data-voyage-time-kind="time"'), false);
  }
  const mismatch = withAssignment(sailing, voyageOf(sailing), { ...contract, id: 'wrong-time-contract' });
  for (const html of render(mismatch)) assert.equal(html.includes('data-voyage-time-kind="time"'), false);
  assert.equal(voyageOf(initial).forecastEtaRealTime, voyage.forecastEtaRealTime);
  assert.equal(contract.deadlineAt, start + 86400000);
  console.log('Planned voyage time rendering assertions passed; browser interactions and settlement UI not tested.');
} finally {
  if (server) await server.close();
}
