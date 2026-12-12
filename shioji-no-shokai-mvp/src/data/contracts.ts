// 依頼テンプレート。港の名産を、それを欲しがる港へ運ぶ。
// offeredReward は提示時に運賃式で計算するので 0。deadlineHours はチュートリアルだけが使う（通常依頼の期限は難度から決まる）。
// 依頼の内容（purpose）は csv/texts.csv の purpose 行から、貨物と届け先の港で引く。
export type ContractDifficulty = "easy" | "normal" | "hard";

import type { ContractTemplate, PortId } from "../domain/types";
import { routesById } from "./routes";
import { pickText } from "./texts";

export const tutorialWheatContract: ContractTemplate = withPurpose({
  id: "contract_tutorial_001",
  shipperId: "shipper_selene_farmers",
  routeId: "route_selene_aldera",
  cargoId: "cargo_wheat",
  quantity: 8,
  offeredReward: 0,
  deadlineHours: 16,
  difficulty: "normal",
});

const contractTemplateRows: ContractTemplate[] = [
  // セレネ港 発
  { id: "contract_selene_001", shipperId: "shipper_selene_farmers", routeId: "route_selene_rigel", cargoId: "cargo_wheat", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_selene_002", shipperId: "shipper_selene_farmers", routeId: "route_selene_rigel", cargoId: "cargo_wheat", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_selene_003", shipperId: "shipper_selene_farmers", routeId: "route_selene_rigel", cargoId: "cargo_wheat", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "hard" },
  { id: "contract_selene_004", shipperId: "shipper_selene_farmers", routeId: "route_selene_mira", cargoId: "cargo_dried_fish", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_selene_005", shipperId: "shipper_selene_farmers", routeId: "route_selene_mira", cargoId: "cargo_dried_fish", quantity: 10, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_selene_006", shipperId: "shipper_selene_farmers", routeId: "route_selene_aldera", cargoId: "cargo_wine", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_selene_007", shipperId: "shipper_selene_farmers", routeId: "route_selene_aldera", cargoId: "cargo_wine", quantity: 12, offeredReward: 0, deadlineHours: 24, difficulty: "hard" },

  // リゲル港 発
  { id: "contract_rigel_001", shipperId: "shipper_rigel_forge", routeId: "route_rigel_selene", cargoId: "cargo_farm_tools", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_rigel_002", shipperId: "shipper_rigel_forge", routeId: "route_rigel_selene", cargoId: "cargo_farm_tools", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_rigel_003", shipperId: "shipper_rigel_forge", routeId: "route_rigel_selene", cargoId: "cargo_farm_tools", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "hard" },
  { id: "contract_rigel_004", shipperId: "shipper_rigel_forge", routeId: "route_rigel_karaka", cargoId: "cargo_axes_saws", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_rigel_005", shipperId: "shipper_rigel_forge", routeId: "route_rigel_karaka", cargoId: "cargo_axes_saws", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_rigel_006", shipperId: "shipper_rigel_forge", routeId: "route_rigel_mira", cargoId: "cargo_ship_nails", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal" }, // 依頼文は仮

  // ミラ港 発
  { id: "contract_mira_001", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_selene", cargoId: "cargo_salt", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_mira_002", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_selene", cargoId: "cargo_salt", quantity: 7, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_mira_003", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_selene", cargoId: "cargo_salt", quantity: 10, offeredReward: 0, deadlineHours: 24, difficulty: "hard" },
  { id: "contract_mira_004", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_aldera", cargoId: "cargo_spices", quantity: 2, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_mira_005", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_aldera", cargoId: "cargo_spices", quantity: 5, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_mira_006", shipperId: "shipper_mira_salt_guild", routeId: "route_mira_karaka", cargoId: "cargo_salt", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },

  // アルデラ港 発
  { id: "contract_aldera_001", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_selene", cargoId: "cargo_tableware", quantity: 2, offeredReward: 0, deadlineHours: 24, difficulty: "easy" }, // 依頼文は仮
  { id: "contract_aldera_002", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_selene", cargoId: "cargo_tableware", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "normal" }, // 依頼文は仮
  { id: "contract_aldera_003", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_rigel", cargoId: "cargo_silk", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "normal" }, // 依頼文は仮
  { id: "contract_aldera_004", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_rigel", cargoId: "cargo_silk", quantity: 8, offeredReward: 0, deadlineHours: 24, difficulty: "hard" }, // 依頼文は仮
  { id: "contract_aldera_005", shipperId: "shipper_aldera_merchants", routeId: "route_aldera_mira", cargoId: "cargo_tableware", quantity: 5, offeredReward: 0, deadlineHours: 24, difficulty: "normal" }, // 依頼文は仮

  // カラカ港 発
  { id: "contract_karaka_001", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_rigel", cargoId: "cargo_charcoal", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_karaka_002", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_rigel", cargoId: "cargo_charcoal", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_karaka_003", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_mira", cargoId: "cargo_planks", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "easy" },
  { id: "contract_karaka_004", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_mira", cargoId: "cargo_planks", quantity: 6, offeredReward: 0, deadlineHours: 24, difficulty: "normal" },
  { id: "contract_karaka_005", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_selene", cargoId: "cargo_beams", quantity: 3, offeredReward: 0, deadlineHours: 24, difficulty: "normal" }, // 依頼文は仮
  { id: "contract_karaka_006", shipperId: "shipper_karaka_woodcutters", routeId: "route_karaka_selene", cargoId: "cargo_beams", quantity: 4, offeredReward: 0, deadlineHours: 24, difficulty: "hard" }, // 依頼文は仮
];

/** 依頼文を texts.csv から付ける（同じ依頼なら毎回同じ文）。 */
function withPurpose(template: ContractTemplate): ContractTemplate {
  const route = routesById[template.routeId];
  const purpose = pickText("purpose", { cargoId: template.cargoId, portId: route?.toPortId }, template.id)?.text;
  return purpose ? { ...template, purpose } : template;
}

export const contractTemplates: ContractTemplate[] = [tutorialWheatContract, ...contractTemplateRows.map(withPurpose)];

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
