// 依頼テンプレート。港の名産を、それを欲しがる港へ運ぶ。
// offeredReward は提示時に運賃式で計算するので 0。deadlineHours はチュートリアルだけが使う（通常依頼の期限は難度から決まる）。
export type ContractDifficulty = "easy" | "normal" | "hard";

import type { ContractTemplate, PortId } from "../domain/types";
import { routesById } from "./routes";

export const tutorialWheatContract: ContractTemplate = {
  id: "contract_tutorial_001",
  shipperId: "shipper_selene_farmers",
  routeId: "route_selene_aldera",
  cargoId: "cargo_wheat",
  quantity: 8,
  offeredReward: 0,
  deadlineHours: 16,
  difficulty: "normal",
  purpose: "料理屋で焼くパンの粉が足りない", // 依頼文は仮
};

export const contractTemplates: ContractTemplate[] = [
  tutorialWheatContract,

  // セレネ港 発
  { id: "contract_selene_001", shipperId: "shipper_selene_farmers", routeId: "route_selene_rigel", cargoId: "cargo_wheat", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "職人たちのパンが足りない" },
  { id: "contract_selene_002", shipperId: "shipper_selene_farmers", routeId: "route_selene_rigel", cargoId: "cargo_wheat", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "職人たちのパンが足りない" },
  { id: "contract_selene_003", shipperId: "shipper_selene_farmers", routeId: "route_selene_rigel", cargoId: "cargo_wheat", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "hard", purpose: "職人たちのパンが足りない" },
  { id: "contract_selene_004", shipperId: "shipper_selene_farmers", routeId: "route_selene_mira", cargoId: "cargo_dried_fish", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "市場に並べたい" },
  { id: "contract_selene_005", shipperId: "shipper_selene_farmers", routeId: "route_selene_mira", cargoId: "cargo_dried_fish", quantity: 10, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "市場に並べたい" },
  { id: "contract_selene_006", shipperId: "shipper_selene_farmers", routeId: "route_selene_aldera", cargoId: "cargo_wine", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "祭りの酒にしたい" },
  { id: "contract_selene_007", shipperId: "shipper_selene_farmers", routeId: "route_selene_aldera", cargoId: "cargo_wine", quantity: 12, offeredReward: 0, deadlineHours: 24, difficulty: "hard", purpose: "祭りの酒にしたい" },

  // リゲル港 発
  { id: "contract_rigel_001", shipperId: "shipper_rigel_forge", routeId: "route_rigel_selene", cargoId: "cargo_farm_tools", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "刈り入れ前に鎌を新しくしたい" },
  { id: "contract_rigel_002", shipperId: "shipper_rigel_forge", routeId: "route_rigel_selene", cargoId: "cargo_farm_tools", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "刈り入れ前に鎌を新しくしたい" },
  { id: "contract_rigel_003", shipperId: "shipper_rigel_forge", routeId: "route_rigel_selene", cargoId: "cargo_farm_tools", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "hard", purpose: "刈り入れ前に鎌を新しくしたい" },
  { id: "contract_rigel_004", shipperId: "shipper_rigel_forge", routeId: "route_rigel_karaka", cargoId: "cargo_axes_saws", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "伐採の道具が傷んできた" },
  { id: "contract_rigel_005", shipperId: "shipper_rigel_forge", routeId: "route_rigel_karaka", cargoId: "cargo_axes_saws", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "伐採の道具が傷んできた" },
  { id: "contract_rigel_006", shipperId: "shipper_rigel_forge", routeId: "route_rigel_mira", cargoId: "cargo_ship_nails", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "漁船の修理に使いたい" }, // 依頼文は仮

  // ミラ港 発
  { id: "contract_mira_001", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_selene", cargoId: "cargo_salt", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "魚を塩漬けにしたい" },
  { id: "contract_mira_002", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_selene", cargoId: "cargo_salt", quantity: 7, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "魚を塩漬けにしたい" },
  { id: "contract_mira_003", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_selene", cargoId: "cargo_salt", quantity: 10, offeredReward: 0, deadlineHours: 24, difficulty: "hard", purpose: "魚を塩漬けにしたい" },
  { id: "contract_mira_004", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_aldera", cargoId: "cargo_spices", quantity: 2, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "料理屋の仕入れ" },
  { id: "contract_mira_005", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_aldera", cargoId: "cargo_spices", quantity: 5, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "料理屋の仕入れ" },
  { id: "contract_mira_006", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_karaka", cargoId: "cargo_salt", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "保存食を作りたい" },

  // アルデラ港 発
  { id: "contract_aldera_001", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_selene", cargoId: "cargo_tableware", quantity: 2, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "新しい店の器をそろえたい" }, // 依頼文は仮
  { id: "contract_aldera_002", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_selene", cargoId: "cargo_tableware", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "新しい店の器をそろえたい" }, // 依頼文は仮
  { id: "contract_aldera_003", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_rigel", cargoId: "cargo_silk", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "祭りの衣装を仕立てたい" }, // 依頼文は仮
  { id: "contract_aldera_004", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_rigel", cargoId: "cargo_silk", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "hard", purpose: "祭りの衣装を仕立てたい" }, // 依頼文は仮
  { id: "contract_aldera_005", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_mira", cargoId: "cargo_tableware", quantity: 5, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "市場の食堂で使う器" }, // 依頼文は仮

  // カラカ港 発
  { id: "contract_karaka_001", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_rigel", cargoId: "cargo_charcoal", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "炉の火を落とせない" },
  { id: "contract_karaka_002", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_rigel", cargoId: "cargo_charcoal", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "炉の火を落とせない" },
  { id: "contract_karaka_003", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_mira", cargoId: "cargo_planks", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "easy", purpose: "塩を詰める樽を作りたい" },
  { id: "contract_karaka_004", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_mira", cargoId: "cargo_planks", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "塩を詰める樽を作りたい" },
  { id: "contract_karaka_005", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_selene", cargoId: "cargo_beams", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "normal", purpose: "納屋を建て直したい" }, // 依頼文は仮
  { id: "contract_karaka_006", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_selene", cargoId: "cargo_beams", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "hard", purpose: "納屋を建て直したい" }, // 依頼文は仮
];

export function getContractTemplateById(id: string): ContractTemplate {
  const template = contractTemplates.find((item) => item.id === id);
  if (!template) throw new Error(`Unknown contract template: ${id}`);
  return template;
}

export function getContractPoolByPort(portId: PortId): ContractTemplate[] {
  return contractTemplates.filter((template) => {
    const route = routesById[template.routeId];
    return route?.fromPortId === portId;
  });
}

export function getContractDifficulty(template: ContractTemplate): ContractDifficulty {
  return template.difficulty ?? "normal";
}
