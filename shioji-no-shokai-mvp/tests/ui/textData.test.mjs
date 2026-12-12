// 荷主（発荷主・着荷主）と文の CSV：読み込み、入力ミスの検出、文の選び方。
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL("../../", import.meta.url)), server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
  const load = path => server.ssrLoadModule(path);
  const { parseCsv } = await load("/src/data/csv/parseCsv.ts");
  const { parties, parseParties } = await load("/src/data/parties.ts");
  const { texts, parseTexts, pickText, fillText } = await load("/src/data/texts.ts");
  const { ports } = await load("/src/data/ports.ts");
  const { contractTemplates } = await load("/src/data/contracts.ts");
  const { getRouteById } = await load("/src/data/routes.ts");

  // CSV の読み方：見出し・引用符・空行
  assert.deepEqual(parseCsv('a,b\n1,"x, ""y"""\n\n2,z\r\n'), [{ a: "1", b: 'x, "y"' }, { a: "2", b: "z" }]);
  assert.throws(() => parseCsv("a,b\n1"), /列の数/);

  // 荷主：各港に発荷主1・着荷主1
  for (const port of ports) {
    assert.equal(parties.filter(p => p.kind === "shipper" && p.portId === port.id).length, 1, port.id);
    assert.equal(parties.filter(p => p.kind === "consignee" && p.portId === port.id).length, 1, port.id);
  }
  const header = "id,kind,port_id,name,representative,description\n";
  assert.throws(() => parseParties(header + "x,agent,port_selene,名,,説明"), /kind/);
  assert.throws(() => parseParties(header + "x,shipper,port_nowhere,名,,説明"), /知らない港/);
  assert.throws(() => parseParties(header + "x,shipper,port_selene,名,,\nx,consignee,port_selene,名,,"), /重複/);

  // 文：どの依頼にも依頼文、どの港にも期限内・遅れの報告文と一言がある
  for (const t of contractTemplates) assert.ok(t.purpose, t.id);
  for (const port of ports) for (const timing of ["on_time", "late"]) {
    assert.ok(pickText("report", { portId: port.id, timing }, "s"), `${port.id} ${timing} report`);
    assert.ok(pickText("comment", { portId: port.id, timing }, "s"), `${port.id} ${timing} comment`);
  }
  for (const t of contractTemplates) {
    const portId = getRouteById(t.routeId).toPortId;
    assert.ok(pickText("comment", { cargoId: t.cargoId, portId, timing: "on_time" }, "s"), t.id);
  }
  const textHeader = "kind,cargo_id,port_id,timing,speaker_kind,speaker,text\n";
  assert.throws(() => parseTexts(textHeader + "memo,*,*,,,,文"), /kind/);
  assert.throws(() => parseTexts(textHeader + "comment,cargo_gold,*,,buyer,誰か,文"), /知らない貨物/);
  assert.throws(() => parseTexts(textHeader + "comment,*,*,,buyer,,文"), /speaker/);
  assert.throws(() => parseTexts(textHeader + "report,*,*,soon,,,文"), /timing/);

  // report・purpose は最も絞り込んだ行、comment は合う行すべてから選ぶ
  const sample = parseTexts(textHeader + [
    "purpose,*,*,,,,一般", "purpose,cargo_wheat,port_rigel,,,,小麦をリゲルへ",
    "comment,*,*,,consignee,,共通", "comment,cargo_wheat,*,on_time,buyer,買い手,小麦の礼",
  ].join("\n"));
  for (let i = 0; i < 10; i += 1) assert.equal(pickText("purpose", { cargoId: "cargo_wheat", portId: "port_rigel" }, String(i), sample).text, "小麦をリゲルへ");
  assert.equal(pickText("purpose", { cargoId: "cargo_salt", portId: "port_rigel" }, "0", sample).text, "一般");
  const seen = new Set(Array.from({ length: 40 }, (_, i) => pickText("comment", { cargoId: "cargo_wheat", portId: "port_mira", timing: "on_time" }, String(i), sample).text));
  assert.deepEqual([...seen].sort(), ["共通", "小麦の礼"].sort());
  assert.equal(pickText("comment", { cargoId: "cargo_wheat", portId: "port_mira", timing: "late" }, "0", sample).text, "共通");

  assert.equal(fillText("{port}に{ship}、{unknown}", { port: "ミラ港", ship: "潮鳴号" }), "ミラ港に潮鳴号、{unknown}");
  assert.ok(texts.length > 0);
  console.log("Text data: passed.");
} finally { if (server) await server.close(); }
