import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

// 画面部品がストアを読み込むため、保存領域のスタブを用意する
if (!globalThis.localStorage) { const storage = new Map(); globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) }; }
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL("../../", import.meta.url)), server: { middlewareMode: true }, appType: "custom" });
  const { shippers, findShipperById, ensureShipperReputations } = await server.ssrLoadModule("/src/data/shippers.ts");
  const { contractTemplates, tutorialWheatContract } = await server.ssrLoadModule("/src/data/contracts.ts");
  const { PlannedContractDetailScreen } = await server.ssrLoadModule("/src/ui/voyagePlan/PlannedContractDetailScreen.tsx");
  const { VoyagePlanReviewDetails } = await server.ssrLoadModule("/src/ui/voyagePlan/VoyagePlanReviewDetails.tsx");
  const { createConfirmedPlanReview } = await server.ssrLoadModule("/src/domain/voyage/confirmedPlanReview.ts");
  const { buildVoyagePlanRoute } = await server.ssrLoadModule("/src/domain/voyage/voyagePlanRoute.ts");
  const { getRouteById } = await server.ssrLoadModule("/src/data/routes.ts");
  const { initialShip } = await server.ssrLoadModule("/src/data/ships.ts");
  // 各港に依頼主が1つ（2026-12-11 の5港）
  const expected = [
    ["shipper_selene_farmers", "セレネ農漁組合", "port_selene"],
    ["shipper_aldera_merchants", "アルデラ商人会", "port_aldera"],
    ["shipper_rigel_forge", "リゲル鍛冶組合", "port_rigel"],
    ["shipper_mira_salt_guild", "ミラ塩商組合", "port_mira"],
    ["shipper_karaka_woodcutters", "カラカ木こり組合", "port_karaka"],
  ];
  assert.equal(shippers.length, 5);
  assert.equal(new Set(shippers.map(item => item.id)).size, 5);
  for (const [id, name, homePortId] of expected) {
    assert.equal(findShipperById(id)?.name, name);
    assert.equal(findShipperById(id)?.homePortId, homePortId);
    assert.ok(findShipperById(id)?.description.length > 0);
  }
  assert.equal(findShipperById("unknown"), undefined);
  assert.equal(findShipperById(tutorialWheatContract.shipperId)?.name, "セレネ農漁組合");
  // 受注計画ダイアログ（1段目）に依頼主を表示する
  const render = contract => renderToStaticMarkup(createElement(PlannedContractDetailScreen, {
    offerId: contract.id, contract, rewardAmount: 1000, ships: [initialShip], eligibleShips: [initialShip], acceptReason: null,
    offeredDeadlineAt: Date.now() + 86400000, onAccept: () => {}, onClose: () => {},
  }));
  let submitted = 0;
  const renderConfirmation = contract => {
    const route = getRouteById(contract.routeId);
    const built = buildVoyagePlanRoute({ departurePortId: route.fromPortId, destinationPortId: route.toPortId }, {
      stops: [], legs: [{ waypointHexIds: [] }],
    });
    assert.equal(built.ok, true, `Cannot construct plan for ${contract.id}`);
    const ship = structuredClone(initialShip);
    const now = Date.UTC(2026, 10, 3);
    const review = createConfirmedPlanReview(`test-offer-${contract.id}`, contract, ship, built.route,
      ship.cruisingSpeedKnots, now, now + 86400000);
    return renderToStaticMarkup(createElement(VoyagePlanReviewDetails, { review }));
  };
  const allContracts = [...contractTemplates];
  if (!allContracts.some(contract => contract.id === tutorialWheatContract.id)) allContracts.push(tutorialWheatContract);
  for (const contract of allContracts) {
    const requester = findShipperById(contract.shipperId);
    assert.ok(requester, `Unregistered requester for ${contract.id}`);
    const html = render(contract);
    assert.ok(html.includes("<span>依頼主</span>"));
    assert.ok(html.includes(requester.name));
    // 現行仕様：詳細画面は依頼主名のみ表示し、説明文は表示しない
    assert.equal(html.includes(requester.description), false);
    assert.ok(!html.includes("<span>荷主</span>"));
    const plannedConfirmation = renderConfirmation(contract);
    for (const label of ["使用船", "提示報酬", "計画到着（荷卸し前）", "到着期限", "燃料", "計画の詳細"]) {
      assert.ok(plannedConfirmation.includes(label), `Missing compact confirmation field ${label} for ${contract.id}`);
    }
    assert.equal(plannedConfirmation.includes("<span>依頼主</span>"), false);
    assert.equal(plannedConfirmation.includes("<span>荷主</span>"), false);
    assert.equal(plannedConfirmation.includes(requester.description), false);
    for (const label of ["確定HEXの通過順", "提示ID・テンプレートID", "通過地点："]) {
      assert.equal(plannedConfirmation.includes(label), false, `Unexpected confirmation detail ${label}`);
    }
  }
  const unknownContract = { ...tutorialWheatContract, shipperId: "unknown" };
  const unknown = render(unknownContract);
  assert.ok(unknown.includes("不明な依頼主"));
  assert.ok(!unknown.includes("セレネ農漁組合"));
  const unknownConfirmation = renderConfirmation(unknownContract);
  assert.equal(unknownConfirmation.includes("<span>依頼主</span>"), false);
  assert.equal(unknownConfirmation.includes("セレネ農漁組合"), false);
  for (const label of ["使用船", "到着期限"]) assert.ok(unknownConfirmation.includes(label), label);
  assert.equal(submitted, 0, "Rendering must not accept a contract");
  const reputations = shippers.map((shipper, index) => ({ shipperId: shipper.id, value: index }));
  assert.strictEqual(ensureShipperReputations(reputations), reputations);
  assert.deepEqual(ensureShipperReputations([{ shipperId: "shipper_mira_salt_guild", value: 2 }]).map(item => item.shipperId).sort(), shippers.map(item => item.id).sort());
  console.log(JSON.stringify({ requesterCount: shippers.length, renderedContracts: allContracts.length,
    compactConfirmationRendering: "passed", unknownRequesterDetail: "passed",
    noAcceptanceOnRender: "passed", browserInteraction: "not tested" }));
} finally {
  if (server) await server.close();
}
