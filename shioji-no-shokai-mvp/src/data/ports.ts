import type { Port } from "../domain/types";

// 最初の海の5港。母港はセレネ。
export const HOME_PORT_ID = "port_selene";

export const ports: Port[] = [
  { id: "port_aldera", name: "アルデラ港", description: "料理屋と市の並ぶ大きな港。絵付けの食器と絹の反物を出す。" },
  { id: "port_selene", name: "セレネ港", description: "畑と漁場に囲まれた母港。袋詰め小麦・樽詰めワイン・干し魚を出す。" },
  { id: "port_rigel", name: "リゲル港", description: "鍛冶場の煙が上がる港。農具・斧とのこぎり・船釘と金具を出す。" },
  { id: "port_mira", name: "ミラ港", description: "白い塩田と市場の港。粗塩と香辛料の小箱を出す。" },
  { id: "port_karaka", name: "カラカ港", description: "森を背にした木こりの港。板材・角材・木炭を出す。" },
];

export function getPortById(id: string): Port {
  const port = ports.find((item) => item.id === id);
  if (!port) throw new Error(`Unknown port: ${id}`);
  return port;
}
