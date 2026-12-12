import type { ReputationState, Shipper, ShipperId } from "../domain/types";
import { parties } from "./parties";

// 発荷主（荷を出す側。依頼を出し運賃を払う）。各港に1つ。中身は csv/parties.csv の kind=shipper の行。
// 評判は依頼主ごとに持ち、出発前のキャンセルで下がる（セーブは id で持つので、id は変えない）。
export const shippers: Shipper[] = parties
  .filter((party) => party.kind === "shipper")
  .map((party) => ({ id: party.id, name: party.name, homePortId: party.portId, description: party.description }));

export function findShipperById(id: ShipperId): Shipper | undefined {
  return shippers.find((shipper) => shipper.id === id);
}

/** すべての発荷主の評判をそろえる（無いものは0で足す）。 */
export function ensureShipperReputations(reputations: ReputationState[]): ReputationState[] {
  const missing = shippers
    .filter((shipper) => !reputations.some((item) => item.shipperId === shipper.id))
    .map((shipper) => ({ shipperId: shipper.id, value: 0 }));
  return missing.length === 0 ? reputations : [...reputations, ...missing];
}
