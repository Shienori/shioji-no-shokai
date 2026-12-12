// 荷主の一覧。中身は csv/parties.csv にあり、行を足せば増やせる。
// 荷主は荷の持ち主で、出す側と受け取る側の2種類（画面では発荷主・着荷主と呼ぶ）。
//   kind=shipper   … 発荷主（荷を売って出し、運賃を払う側。その港の大きな産業の組合など）
//   kind=consignee … 着荷主（届け先の港で荷を買い受ける側。その港の商工会・組合など。1港に1つ）
//   kind=bureau    … 復興局の支局。復興の依頼（contracts.csv の consignee_id で指定）で着荷主になる
import type { PortId } from "../domain/types";
import partiesCsv from "./csv/parties.csv?raw";
import { parseCsv } from "./csv/parseCsv";
import { ports } from "./ports";

export type PartyKind = "shipper" | "consignee" | "bureau";

export interface Party {
  id: string;
  kind: PartyKind;
  portId: PortId;
  /** 団体の名前。 */
  name: string;
  /** 団体の中で話す人の役職（例：組合長）。 */
  representative: string;
  description: string;
}

const KINDS: readonly PartyKind[] = ["shipper", "consignee", "bureau"];

export function parseParties(source: string): Party[] {
  const parties = parseCsv(source, "parties.csv").map((row, index): Party => {
    const line = `parties.csv ${index + 2}行目`;
    if (!row.id) throw new Error(`${line}: id が空です`);
    if (!KINDS.includes(row.kind as PartyKind)) throw new Error(`${line}: kind は shipper・consignee・bureau のどれかにしてください（${row.kind}）`);
    if (!ports.some((port) => port.id === row.port_id)) throw new Error(`${line}: 知らない港です（${row.port_id}）`);
    if (!row.name) throw new Error(`${line}: name が空です`);
    return { id: row.id, kind: row.kind as PartyKind, portId: row.port_id, name: row.name, representative: row.representative, description: row.description };
  });
  const ids = new Set<string>();
  for (const party of parties) {
    if (ids.has(party.id)) throw new Error(`parties.csv: id が重複しています（${party.id}）`);
    ids.add(party.id);
  }
  return parties;
}

export const parties: readonly Party[] = parseParties(partiesCsv);

export function findPartyById(id: string): Party | undefined {
  return parties.find((party) => party.id === id);
}
