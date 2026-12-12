// 到着報告：航海メモ（自動精算済み）から内容を作り、船長の報告・関係者の一言・受取額を表示する。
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
  const { getConsigneeByPortId, consigneeSpeakerLabel } = await load("/src/data/consignees.ts");
  const { parseTexts, pickText } = await load("/src/data/texts.ts");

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
  assert.equal(onTime.captainLine, "アルデラ港に時間通りに入港し、積荷をアルデラ料理屋組合に引き渡しました。");
  assert.ok(onTime.comment.line.length > 0);
  assert.ok(onTime.comment.speaker.length > 0);
  // 復興局の依頼なら、引き渡し先と一言は復興局になる
  for (let i = 0; i < 10; i += 1) {
    const bureau = createArrivalReportContent(state, { ...memo, voyageNumber: i + 1, consigneeId: "bureau_aldera" });
    assert.equal(bureau.captainLine, "アルデラ港に時間通りに入港し、積荷を復興局アルデラ支局に引き渡しました。");
    assert.ok(!bureau.comment.speaker.includes("料理屋組合"), bureau.comment.speaker);
  }
  // 同じ記録なら開き直しても同じ一言
  assert.deepEqual(createArrivalReportContent(state, memo).comment, onTime.comment);
  const html = renderToStaticMarkup(createElement(ArrivalReportPage, { report: onTime, onClose: () => {} }));
  assert.ok(html.includes("潮鳴号、アルデラ港に到着"));
  assert.ok(html.includes("船長より"));
  assert.ok(html.includes(`「${onTime.comment.line}」`));
  assert.ok(html.includes(`— ${onTime.comment.speaker}`));
  assert.ok(html.includes("393 G"));
  assert.ok(html.includes("確認した"));
  assert.equal(html.includes("遅延による減額"), false);

  const late = createArrivalReportContent(state, { ...memo, settlement: { ...settlement, latePenalty: 78, receivedReward: 315, finalPayout: 315 } });
  assert.equal(late.arrivedOnTime, false);
  assert.equal(late.captainLine, "アルデラ港に遅れて入港し、積荷をアルデラ料理屋組合に引き渡しました。");
  const lateHtml = renderToStaticMarkup(createElement(ArrivalReportPage, { report: late, onClose: () => {} }));
  assert.ok(lateHtml.includes("遅延による減額（20%）"));
  assert.ok(lateHtml.includes("-78 G"));

  // 届け先を持たない古い記録でも表示できる
  const legacy = createArrivalReportContent(state, { ...memo, destinationPortId: undefined });
  assert.equal(legacy.comment, null);
  assert.match(legacy.captainLine, /^目的港に時間通りに入港し/);

  // 着荷主の一言（話し手が空欄）は、届け先の着荷主の団体名と役職で名乗る
  const onlyConsignee = parseTexts("kind,cargo_id,port_id,timing,speaker_kind,speaker,text\ncomment,*,port_aldera,on_time,consignee,,受け取りました。");
  const picked = pickText("comment", { cargoId: "cargo_wheat", portId: "port_aldera", timing: "on_time" }, "x", onlyConsignee);
  assert.equal(picked.text, "受け取りました。");
  assert.equal(consigneeSpeakerLabel(getConsigneeByPortId("port_aldera")), "アルデラ料理屋組合 組合長");
  // 貨物ごとの一言（積荷の記録がある場合）は、その貨物・港・期限内外に合う行から選ぶ
  for (let n = 1; n <= 20; n += 1) {
    const withCargo = createArrivalReportContent(state, { ...memo, voyageNumber: n, cargoLotSnapshot: { cargoId: "cargo_charcoal" }, destinationPortId: "port_rigel" });
    assert.ok(withCargo.comment.line.length > 0);
  }

  console.log("Arrival report: passed.");
} finally { if (server) await server.close(); }
