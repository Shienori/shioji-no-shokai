import assert from "node:assert/strict";
import { voyageOf, contractOf } from '../helpers/assignment.mjs';
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const storage = new Map();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key), clear: () => storage.clear(),
}});
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL("../../", import.meta.url)), server: { middlewareMode: true }, appType: "custom" });
  const load = path => server.ssrLoadModule(path);
  const { shippers, findShipperById, ensureShipperReputations } = await load("/src/data/shippers.ts");
  const { ports } = await load("/src/data/ports.ts");
  const { consignees, getConsigneeByPortId } = await load("/src/data/consignees.ts");
  const { getCargoLotById } = await load("/src/data/cargoLots.ts");
  const { createCargoLotSnapshot } = await load("/src/domain/cargo/cargoLotUnits.ts");
  const { cargoFitsLotShip } = await load("/src/domain/cargo/lotContract.ts");
  const { loadPlannedAcceptance } = await import("../helpers/plannedAcceptance.mjs");
  const { acceptWithPlan } = await loadPlannedAcceptance(server);
  const { contractTemplates, getContractTemplateById, getContractDifficulty } = await load("/src/data/contracts.ts");
  const { getRouteById } = await load("/src/data/routes.ts");
  const { initialShip } = await load("/src/data/ships.ts");
  const { useGameStore: store } = await load("/src/state/gameStore.ts");

  // 港・発荷主・着荷主は港ごとに1つずつ
  assert.equal(ports.length, 5);
  assert.equal(shippers.length, 5);
  assert.equal(consignees.length, 5);
  for (const port of ports) {
    assert.equal(shippers.filter(s => s.homePortId === port.id).length, 1, port.id);
    assert.equal(getConsigneeByPortId(port.id)?.portId, port.id);
    assert.ok(getConsigneeByPortId(port.id).name.length > 0, port.id);
  }
  assert.equal(findShipperById("unknown"), undefined);

  // すべての依頼は潮鳴号に積め、発荷主の港から出て、依頼の内容を持つ
  for (const t of contractTemplates) {
    const route = getRouteById(t.routeId);
    assert.ok(route, t.id);
    assert.notEqual(route.fromPortId, route.toPortId, t.id);
    assert.ok(getCargoLotById(t.cargoId), t.id);
    assert.ok(cargoFitsLotShip(createCargoLotSnapshot(getCargoLotById(t.cargoId), t.quantity), initialShip), t.id);
    assert.equal(findShipperById(t.shipperId)?.homePortId, route.fromPortId, t.id);
    assert.ok(t.purpose && t.purpose.length > 0, t.id);
  }
  // どの港にも3件以上（うち通常2件以上）の通常依頼がある
  for (const port of ports) {
    const pool = contractTemplates.filter(t => t.id !== "contract_tutorial_001" && getRouteById(t.routeId).fromPortId === port.id);
    assert.ok(pool.length >= 3, port.id);
    assert.ok(pool.filter(t => getContractDifficulty(t) === "normal").length >= 2, port.id);
    assert.ok(contractTemplates.some(t => getRouteById(t.routeId).toPortId === port.id), `${port.id} inbound`);
  }

  // 評判は発荷主ごと
  const reps = ensureShipperReputations([]);
  assert.deepEqual(reps.map(r => r.shipperId).sort(), shippers.map(s => s.id).sort());
  assert.ok(reps.every(r => r.value === 0));
  const full = shippers.map(s => ({ shipperId: s.id, value: 1 }));
  assert.equal(ensureShipperReputations(full), full);

  // カラカ港で依頼を受ける
  store.getState().resetGame();
  const state = store.getState().gameState, offers = state.portOffers.port_karaka;
  assert.equal(offers.length, 3);
  assert.equal(new Set(offers.map(o => o.templateId)).size, 3);
  assert.ok(offers.filter(o => getContractDifficulty(getContractTemplateById(o.templateId)) === "normal").length >= 2);
  store.setState({ gameState: { ...state, selectedPortId: "port_karaka", ships: state.ships.map(s => ({ ...s, currentPortId: "port_karaka", currentHexId: "hex_port_karaka" })) }});
  const offer = offers[0], retained = offers.slice(1);
  assert.equal(acceptWithPlan(store, offer.id)?.kind, "accepted");
  const accepted = store.getState().gameState;
  assert.equal(contractOf(accepted)?.shipperId, "shipper_karaka_woodcutters");
  assert.equal(contractOf(accepted)?.deadlineAt, offer.deadlineAt);
  assert.equal(voyageOf(accepted).contractId, contractOf(accepted).id);
  assert.equal(accepted.portOffers.port_karaka.length, 3);
  for (const item of retained) assert.deepEqual(accepted.portOffers.port_karaka.find(o => o.id === item.id), item);
  console.log(JSON.stringify({ result: "success", verified: ["5 ports", "shippers", "consignees", "templates fit", "purposes", "reputations", "karaka acceptance"] }));
} finally {
  if (server) await server.close();
  if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
  else delete globalThis.localStorage;
}
