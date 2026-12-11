import type { ReputationState, Shipper, ShipperId } from "../domain/types";

// 依頼主（荷を出す側）。各港に1つ。評判は依頼主ごとに持ち、出発前のキャンセルで下がる。
export const shippers: Shipper[] = [
  {
    id: "shipper_selene_farmers",
    name: "セレネ農漁組合",
    homePortId: "port_selene",
    description: "セレネの農家と漁師がつくる組合。小麦・ワイン・干し魚を出荷する。",
  },
  {
    id: "shipper_aldera_merchants",
    name: "アルデラ商人会",
    homePortId: "port_aldera",
    description: "アルデラの工房と商店をまとめる商人団体。食器と絹を各港へ送る。",
  },
  {
    id: "shipper_rigel_forge",
    name: "リゲル鍛冶組合",
    homePortId: "port_rigel",
    description: "リゲルの鍛冶場の組合。農具・斧とのこぎり・船釘と金具を作って送り出す。",
  },
  {
    id: "shipper_mira_salt_guild",
    name: "ミラ塩商組合",
    homePortId: "port_mira",
    description: "ミラの塩田主と交易商の組合。粗塩と、市場に集まる香辛料の輸送を取りまとめる。",
    organizationType: "guild",
    primaryCargoIds: ["cargo_salt"],
    secondaryCargoIds: ["cargo_spices"],
  },
  {
    id: "shipper_karaka_woodcutters",
    name: "カラカ木こり組合",
    homePortId: "port_karaka",
    description: "カラカの木こりと炭焼きの組合。板材・角材・木炭を出す。",
  },
];

export function findShipperById(id: ShipperId): Shipper | undefined {
  return shippers.find((shipper) => shipper.id === id);
}

/** すべての依頼主の評判をそろえる（無いものは0で足す）。 */
export function ensureShipperReputations(reputations: ReputationState[]): ReputationState[] {
  const missing = shippers
    .filter((shipper) => !reputations.some((item) => item.shipperId === shipper.id))
    .map((shipper) => ({ shipperId: shipper.id, value: 0 }));
  return missing.length === 0 ? reputations : [...reputations, ...missing];
}
