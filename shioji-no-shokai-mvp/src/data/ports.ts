// 港の一覧。中身は csv/ports.csv にあり、港名・説明・名産をそこで直せる。
//   specialties … その港の名産（貨物の id を | で区切る）。依頼は名産の港からしか出せない（contracts.csv の読み込み時に確かめる）。
// 港の位置は海図（map/bayMap.json）が持つ。港を増やすときは海図にも港を置く。
import type { CargoId, Port } from "../domain/types";
import portsCsv from "./csv/ports.csv?raw";
import { parseCsv } from "./csv/parseCsv";
import { cargoLots } from "./cargoLots";

// 母港はセレネ。
export const HOME_PORT_ID = "port_selene";

export interface PortData extends Port {
  /** 名産（貨物の id）。 */
  specialties: CargoId[];
}

export function parsePorts(source: string): PortData[] {
  const rows = parseCsv(source, "ports.csv").map((row, index): PortData => {
    const line = `ports.csv ${index + 2}行目`;
    if (!row.id) throw new Error(`${line}: id が空です`);
    if (!row.name) throw new Error(`${line}: name が空です`);
    const specialties = (row.specialties ?? "").split("|").map((item) => item.trim()).filter(Boolean);
    for (const cargoId of specialties) {
      if (!cargoLots.some((lot) => lot.id === cargoId)) throw new Error(`${line}: specialties に知らない貨物があります（${cargoId}）`);
    }
    return { id: row.id, name: row.name, description: row.description ?? "", specialties };
  });
  const ids = new Set<string>();
  for (const port of rows) {
    if (ids.has(port.id)) throw new Error(`ports.csv: id が重複しています（${port.id}）`);
    ids.add(port.id);
  }
  if (!ids.has(HOME_PORT_ID)) throw new Error(`ports.csv: 母港（${HOME_PORT_ID}）がありません`);
  return rows;
}

export const ports: PortData[] = parsePorts(portsCsv);

export function getPortById(id: string): PortData {
  const port = ports.find((item) => item.id === id);
  if (!port) throw new Error(`Unknown port: ${id}`);
  return port;
}
