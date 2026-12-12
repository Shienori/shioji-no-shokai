// 各港の着荷主（届いた荷を買い受ける団体）。1港に1つ。中身は csv/parties.csv の kind=consignee の行。
import type { PortId } from "../domain/types";
import { parties, type Party } from "./parties";

export type Consignee = Party;

export const consignees: readonly Consignee[] = parties.filter((party) => party.kind === "consignee");

export function getConsigneeByPortId(portId: PortId): Consignee {
  const consignee = consignees.find((item) => item.portId === portId);
  if (!consignee) throw new Error(`Unknown consignee port: ${portId}`);
  return consignee;
}

/** 「アルデラ料理屋組合 組合長」のような、話し手としての名乗り。 */
export function consigneeSpeakerLabel(consignee: Consignee): string {
  return consignee.representative ? `${consignee.name} ${consignee.representative}` : consignee.name;
}
