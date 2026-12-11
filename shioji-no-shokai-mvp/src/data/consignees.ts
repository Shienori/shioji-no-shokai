// 各港の荷受人（荷を受け取る人）。1港に1人。役職と口調だけの軽い設定で、名前は未定。
import type { PortId } from "../domain/types";

export interface Consignee {
  portId: PortId;
  /** 名前は未定（null）。決まったら入れる。 */
  name: string | null;
  role: string;
  tone: string;
  /** 荷を受け取ったときの一言の例。 */
  sampleLine: string;
  /** 到着報告で使う、荷を問わない受け取りの一言（仮）。 */
  arrivalLine: string;
}

export const consignees: Consignee[] = [
  { portId: "port_selene", name: null, role: "網元の娘", tone: "明るくて遠慮がない", sampleLine: "来た来た！今年の鎌、待ってたんだよ", arrivalLine: "来た来た！ありがと、助かったよ" },
  { portId: "port_rigel", name: null, role: "鍛冶場の親方", tone: "無口でぶっきらぼう", sampleLine: "…炭か。助かる", arrivalLine: "…確かに受け取った" },
  { portId: "port_mira", name: null, role: "市場の世話役のおばさん", tone: "世話好きで噂好き", sampleLine: "あらまあ、いい板じゃない。樽屋が喜ぶわ", arrivalLine: "あらまあ、ご苦労さま。みんな喜ぶわ" },
  { portId: "port_aldera", name: null, role: "料理屋の若旦那", tone: "丁寧で少し気取っている", sampleLine: "香りが違いますね。さすがミラの品です", arrivalLine: "確かに受け取りました。良い仕事ですね" },
  { portId: "port_karaka", name: null, role: "木こり頭の老人", tone: "のんびりした話し方", sampleLine: "ほう、新しい斧か。こりゃあ木も喜ぶのう", arrivalLine: "ほう、ご苦労じゃったのう" },
];

export function getConsigneeByPortId(portId: PortId): Consignee {
  const consignee = consignees.find((item) => item.portId === portId);
  if (!consignee) throw new Error(`Unknown consignee port: ${portId}`);
  return consignee;
}
