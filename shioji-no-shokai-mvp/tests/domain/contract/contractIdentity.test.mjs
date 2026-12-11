import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const server = await createServer({
  root: fileURLToPath(new URL('../../../', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom',
});
try {
  const { createContractInstanceId } = await server.ssrLoadModule('/src/domain/contract/contractIdentity.ts');
  const { createAcceptedContract, createOfferedContract } = await server.ssrLoadModule('/src/domain/contract/contractSchedule.ts');
  const { tutorialWheatContract: template } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { getRouteById } = await server.ssrLoadModule('/src/data/routes.ts');
  const { createConfirmedPlanVoyage } = await server.ssrLoadModule('/src/domain/voyage/confirmedPlanVoyage.ts');
  const { buildVoyagePlanRoute } = await server.ssrLoadModule('/src/domain/voyage/voyagePlanRoute.ts');
  const { initialShip } = await server.ssrLoadModule('/src/data/ships.ts');
  const now = 1792599200000;
  const route = getRouteById(template.routeId);
  const offerA = createOfferedContract(template, route, now);
  const offerB = createOfferedContract(template, route, now);
  assert.notEqual(offerA.id, offerB.id);
  assert.equal(offerA.templateId, template.id);
  const acceptedA = createAcceptedContract(template, now, offerA.deadlineAt, offerA.offeredReward);
  const acceptedB = createAcceptedContract(template, now, offerA.deadlineAt, offerA.offeredReward);
  assert.notEqual(acceptedA.id, acceptedB.id);
  assert.notEqual(acceptedA.id, template.id);
  assert.equal(acceptedA.templateId, template.id);
  assert.equal(acceptedA.deadlineAt, offerA.deadlineAt);
  assert.deepEqual(acceptedA.reward, acceptedB.reward);
  const built = buildVoyagePlanRoute({ departurePortId: route.fromPortId, destinationPortId: route.toPortId }, { stops: [], legs: [{ waypointHexIds: [] }] });
  assert.equal(built.ok, true);
  const plan = contract => createConfirmedPlanVoyage({ contract, ship: initialShip, route: built.route, selectedSpeedKnots: initialShip.cruisingSpeedKnots, operationTime: 0 });
  const voyageA = plan(acceptedA);
  const voyageB = plan(acceptedB);
  assert.notEqual(voyageA.id, voyageB.id);
  assert.equal(voyageA.contractId, acceptedA.id);
  assert.equal(voyageB.contractId, acceptedB.id);
  const restored = JSON.parse(JSON.stringify({ acceptedA, voyageA }));
  assert.equal(restored.acceptedA.id, restored.voyageA.contractId);
  const originalNow = Date.now;
  const originalRandom = Math.random;
  try {
    Date.now = () => now;
    Math.random = () => 0.5;
    const ids = Array.from({ length: 1000 }, () => createContractInstanceId('accepted'));
    assert.equal(new Set(ids).size, ids.length);
  } finally {
    Date.now = originalNow;
    Math.random = originalRandom;
  }
  console.log('PASS: offer IDs, accepted IDs, voyage references, deadline preservation, JSON round-trip, repeated generation');
} finally {
  await server.close();
}
