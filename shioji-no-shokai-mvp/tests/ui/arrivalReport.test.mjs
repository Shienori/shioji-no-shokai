// 到着報告：航海メモ（自動精算済み）から内容を作り、船長の報告・荷受人の一言・受取額を表示する。
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

if (!globalThis.localStorage) { const storage = new Map(); globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) }; }
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL("../../", import.meta.url)), server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
  const load = path => server.ssrLoadModule(path);
  const { createInitialGameState } = await load("/src/state/initialState.ts");
  const { createArrivalReportContent } = await load("/src/ui/arrival/arrivalReportContent.ts");
  const { ArrivalReportPage } = await load("/src/ui/arrival/ArrivalReportPage.tsx");
  const { getConsigneeByPortId } = await load("/src/data/consignees.ts");

  const state = createInitialGameState(Date.UTC(2026, 11, 11, 3, 0));
  const settlement = { offeredReward: 393, latePenalty: 0, receivedReward: 393, expenses: [], expense: 0, fuelCost: 0, finalPayout: 393, settledAtRealTime: 1 };
  const memo = {
    voyageNumber: 1, label: "V.01", contractId: "c1", shipId: state.ships[0].id, shipName: "潮鳴号",
    routeLabel: "セレネ港 → アルデラ港", destinationPortId: "port_aldera", cargoLabel: "小麦 8ロット",
    acceptedAt: 0, acceptedOperationTime: 0, plannedEtaRealTime: 0, actualArrivalRealTime: null, etaDiffMinutes: null,
    settlement, arrivalReportRead: false, fuelConsumedTons: 1.5,
  };

  assert.equal(createArrivalReportContent(state, { ...memo, settlement: null }), null);

  const onTime = createArrivalReportContent(state, memo);
  assert.equal(onTime.portName, "アルデラ港");
  assert.equal(onTime.arrivedOnTime, true);
  assert.equal(onTime.consignee.role, getConsigneeByPortId("port_aldera").role);
  assert.match(onTime.captainLine, /アルデラ港に入港し、小麦 8ロットを料理屋の若旦那に引き渡しました/);
  const html = renderToStaticMarkup(createElement(ArrivalReportPage, { report: onTime, onClose: () => {} }));
  assert.ok(html.includes("潮鳴号、アルデラ港に到着"));
  assert.ok(html.includes("船長より"));
  assert.ok(html.includes(getConsigneeByPortId("port_aldera").arrivalLine));
  assert.ok(html.includes("393 G"));
  assert.ok(html.includes("確認した"));
  assert.equal(html.includes("遅延による減額"), false);

  const late = createArrivalReportContent(state, { ...memo, settlement: { ...settlement, latePenalty: 78, receivedReward: 315, finalPayout: 315 } });
  assert.equal(late.arrivedOnTime, false);
  assert.match(late.captainLine, /期限に遅れてしまいましたが/);
  const lateHtml = renderToStaticMarkup(createElement(ArrivalReportPage, { report: late, onClose: () => {} }));
  assert.ok(lateHtml.includes("遅延による減額（20%）"));
  assert.ok(lateHtml.includes("-78 G"));

  // 届け先を持たない古い記録でも表示できる
  const legacy = createArrivalReportContent(state, { ...memo, destinationPortId: undefined });
  assert.equal(legacy.consignee, null);
  assert.match(legacy.captainLine, /目的港に入港し/);

  console.log("Arrival report: passed.");
} finally { if (server) await server.close(); }
