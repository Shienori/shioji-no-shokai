// CSV で直せるデータ（港・貨物・依頼・復興段階）と、復興局の依頼の出方。
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL("../../", import.meta.url)), server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
  const load = path => server.ssrLoadModule(path);
  const { ports, parsePorts } = await load("/src/data/ports.ts");
  const { cargoLots, parseCargoLots } = await load("/src/data/cargoLots.ts");
  const { contractTemplates, parseContracts, getContractConsignee, tutorialWheatContract } = await load("/src/data/contracts.ts");
  const { recoveryStages, parseRecoveryStages, getRecoveryStage } = await load("/src/data/recovery.ts");
  const { parties } = await load("/src/data/parties.ts");
  const { pickText } = await load("/src/data/texts.ts");
  const { isOfferableAtRecovery, pickPortOffers } = await load("/src/domain/contract/offerBoard.ts");
  const { getRouteById } = await load("/src/data/routes.ts");

  // 港・貨物：CSV から読め、名産はすべて知っている貨物
  assert.equal(ports.length, 5);
  assert.equal(cargoLots.length, 13);
  for (const port of ports) assert.ok(port.specialties.length > 0, port.id);
  for (const lot of cargoLots) assert.ok(lot.description.length > 0, `${lot.id} の説明`);
  assert.throws(() => parsePorts("id,name,description,specialties\nport_selene,セレネ港,,cargo_gold"), /知らない貨物/);
  assert.throws(() => parsePorts("id,name,description,specialties\nport_x,X港,,"), /母港/);
  const cargoHeader = "id,name,category,packaging,weight_tons,volume_m3,unit_price,loading_seconds,unloading_seconds,reward_multiplier\n";
  assert.throws(() => parseCargoLots(cargoHeader + "cargo_x,X,cheap,箱,1,1,1,1,1,1"), /category/);
  assert.throws(() => parseCargoLots(cargoHeader + "cargo_x,X,normal,箱,0,1,1,1,1,1"), /weight_tons/);
  assert.equal(parseCargoLots(cargoHeader + "cargo_x,X,normal,箱,1,2,0,30,40,1")[0].unloadingTimeMsPerLot, 40000);

  // 依頼：チュートリアルは CSV の行、どの依頼も出発港の名産を運ぶ
  assert.equal(tutorialWheatContract.id, "contract_tutorial_001");
  assert.equal(tutorialWheatContract.quantity, 8);
  assert.equal(tutorialWheatContract.deadlineHours, 16);
  for (const t of contractTemplates) {
    const route = getRouteById(t.routeId);
    assert.ok(ports.find(p => p.id === route.fromPortId).specialties.includes(t.cargoId), t.id);
    assert.equal(getContractConsignee(t).portId, route.toPortId, t.id);
  }
  const contractHeader = "id,shipper_id,route_id,cargo_id,quantity,difficulty,deadline_hours,consignee_id,recovery_stages,recovery_points,note\n";
  const tutorialRow = "contract_tutorial_001,shipper_selene_farmers,route_selene_aldera,cargo_wheat,8,normal,16,,,,\n";
  assert.throws(() => parseContracts(contractHeader + "x,shipper_selene_farmers,route_selene_aldera,cargo_wheat,8,normal,24,,,,"), /チュートリアル/);
  assert.throws(() => parseContracts(contractHeader + tutorialRow + "x,shipper_selene_farmers,route_selene_aldera,cargo_salt,4,normal,24,,,,"), /名産/);
  assert.throws(() => parseContracts(contractHeader + tutorialRow + "x,shipper_rigel_forge,route_selene_aldera,cargo_wheat,4,normal,24,,,,"), /出発港/);
  assert.throws(() => parseContracts(contractHeader + tutorialRow + "x,shipper_selene_farmers,route_selene_aldera,cargo_wheat,4,normal,24,bureau_mira,,,"), /届け先/);
  assert.throws(() => parseContracts(contractHeader + tutorialRow + "x,shipper_selene_farmers,route_selene_aldera,cargo_wheat,4,normal,24,,a|b,,"), /recovery_stages/);

  // 復興段階：点が区切りを超えると段階が上がる
  assert.ok(recoveryStages.length > 0);
  assert.equal(getRecoveryStage("port_mira", 0).stage, 0);
  const mira = recoveryStages.filter(s => s.portId === "port_mira").sort((a, b) => a.stage - b.stage);
  assert.equal(getRecoveryStage("port_mira", mira[1].minPoints).stage, 1);
  assert.equal(getRecoveryStage("port_mira", mira.at(-1).minPoints + 100).stage, mira.at(-1).stage);
  assert.throws(() => parseRecoveryStages("port_id,stage,name,min_points\nport_mira,1,途中,3"), /段階0/);
  assert.throws(() => parseRecoveryStages("port_id,stage,name,min_points\nport_mira,0,a,0\nport_mira,1,b,5\nport_mira,2,c,2"), /min_points/);

  // 復興局：各港に支局があり、その港へ届ける依頼は段階を決めて出る
  for (const port of ports) {
    assert.equal(parties.filter(p => p.kind === "bureau" && p.portId === port.id).length, 1, port.id);
    assert.ok(contractTemplates.some(t => getContractConsignee(t).kind === "bureau" && getRouteById(t.routeId).toPortId === port.id), port.id);
  }
  const bureauContract = contractTemplates.find(t => t.id === "contract_bureau_mira_001");
  assert.deepEqual(bureauContract.recoveryStages, [0]);
  assert.equal(getContractConsignee(bureauContract).name, "復興局ミラ支局");
  assert.equal(bureauContract.purpose, "市場の屋台を組み直したい");
  assert.ok(isOfferableAtRecovery(bureauContract, {}));
  assert.ok(!isOfferableAtRecovery(bureauContract, { port_mira: mira.at(-1).minPoints }));
  assert.ok(isOfferableAtRecovery(contractTemplates.find(t => t.id === "contract_karaka_003"), { port_mira: 999 }), "段階を決めていない依頼はいつでも出る");
  // 届け先がにぎわうと、その港への復興局の依頼は板に出ない
  const rich = Object.fromEntries(ports.map(p => [p.id, 999]));
  for (const port of ports) for (let i = 0; i < 20; i += 1) {
    for (const offer of pickPortOffers(port.id, 0, [], 3, 2, rich)) {
      assert.notEqual(getContractConsignee(contractTemplates.find(t => t.id === offer.templateId)).kind, "bureau", offer.templateId);
    }
  }

  // 一言：復興局の依頼には復興局向けの一言だけ、普段の依頼には復興局の一言が出ない
  for (let i = 0; i < 30; i += 1) {
    const bureauLine = pickText("comment", { cargoId: "cargo_wheat", portId: "port_aldera", partyId: "bureau_aldera", partyKind: "bureau", timing: "on_time" }, String(i));
    assert.ok(bureauLine.party !== "", bureauLine.text);
    const normalLine = pickText("comment", { cargoId: "cargo_wheat", portId: "port_aldera", partyId: "consignee_aldera", partyKind: "consignee", timing: "on_time" }, String(i));
    assert.equal(normalLine.party, "", normalLine.text);
  }
  console.log("Editable data and recovery contracts: passed.");
} finally { if (server) await server.close(); }
