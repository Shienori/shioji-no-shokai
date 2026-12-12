// 依頼の一覧。中身は csv/contracts.csv にあり、行を足せば依頼が増える。
// offeredReward は提示時に運賃式で計算するので 0。deadline_hours はチュートリアルだけが使う（通常依頼の期限は難度から決まる）。
// 依頼の内容（purpose）は csv/texts.csv の purpose 行から、貨物・届け先の港・着荷主で引く。
export type ContractDifficulty = "easy" | "normal" | "hard";

import type { ContractTemplate, PortId } from "../domain/types";
import contractsCsv from "./csv/contracts.csv?raw";
import { parseCsv } from "./csv/parseCsv";
import { routesById } from "./routes";
import { getPortById } from "./ports";
import { cargoLots } from "./cargoLots";
import { findPartyById, type Party } from "./parties";
import { getConsigneeByPortId } from "./consignees";
import { pickText } from "./texts";

export const TUTORIAL_CONTRACT_ID = "contract_tutorial_001";
const DIFFICULTIES: readonly ContractDifficulty[] = ["easy", "normal", "hard"];

export function parseContracts(source: string): ContractTemplate[] {
  const templates = parseCsv(source, "contracts.csv").map((row, index): ContractTemplate => {
    const line = `contracts.csv ${index + 2}行目`;
    if (!row.id) throw new Error(`${line}: id が空です`);
    const route = routesById[row.route_id];
    if (!route) throw new Error(`${line}: 知らない航路です（${row.route_id}）`);
    const shipper = findPartyById(row.shipper_id);
    if (!shipper || shipper.kind !== "shipper") throw new Error(`${line}: shipper_id は parties.csv の発荷主にしてください（${row.shipper_id}）`);
    if (shipper.portId !== route.fromPortId) throw new Error(`${line}: 発荷主（${shipper.name}）が出発港の荷主ではありません`);
    if (!cargoLots.some((lot) => lot.id === row.cargo_id)) throw new Error(`${line}: 知らない貨物です（${row.cargo_id}）`);
    if (!getPortById(route.fromPortId).specialties.includes(row.cargo_id)) throw new Error(`${line}: ${row.cargo_id} は出発港の名産ではありません（ports.csv の specialties）`);
    const quantity = Number(row.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error(`${line}: quantity は1以上の整数にしてください（${row.quantity}）`);
    if (!DIFFICULTIES.includes(row.difficulty as ContractDifficulty)) throw new Error(`${line}: difficulty は easy・normal・hard のどれかにしてください（${row.difficulty}）`);
    const deadlineHours = row.deadline_hours === "" ? 24 : Number(row.deadline_hours);
    if (!Number.isFinite(deadlineHours) || deadlineHours <= 0) throw new Error(`${line}: deadline_hours は0より大きい数にしてください（${row.deadline_hours}）`);
    if (row.consignee_id) {
      const consignee = findPartyById(row.consignee_id);
      if (!consignee || consignee.kind === "shipper") throw new Error(`${line}: consignee_id は parties.csv の着荷主か復興局にしてください（${row.consignee_id}）`);
      if (consignee.portId !== route.toPortId) throw new Error(`${line}: 着荷主（${consignee.name}）が届け先の港の荷主ではありません`);
    }
    const recoveryStages = row.recovery_stages
      ? row.recovery_stages.split("|").map((item) => {
        const stage = Number(item.trim());
        if (!Number.isSafeInteger(stage) || stage < 0) throw new Error(`${line}: recovery_stages は 0|1 のように段階の番号を | で区切ってください（${row.recovery_stages}）`);
        return stage;
      })
      : null;
    const recoveryPoints = row.recovery_points === "" || row.recovery_points === undefined ? 1 : Number(row.recovery_points);
    if (!Number.isFinite(recoveryPoints) || recoveryPoints < 0) throw new Error(`${line}: recovery_points は0以上の数にしてください（${row.recovery_points}）`);
    return withPurpose({
      id: row.id,
      shipperId: row.shipper_id,
      routeId: row.route_id,
      cargoId: row.cargo_id,
      quantity,
      offeredReward: 0,
      deadlineHours,
      difficulty: row.difficulty as ContractDifficulty,
      ...(row.consignee_id ? { consigneeId: row.consignee_id } : {}),
      recoveryStages,
      recoveryPoints,
    });
  });
  const ids = new Set<string>();
  for (const template of templates) {
    if (ids.has(template.id)) throw new Error(`contracts.csv: id が重複しています（${template.id}）`);
    ids.add(template.id);
  }
  if (!ids.has(TUTORIAL_CONTRACT_ID)) throw new Error(`contracts.csv: チュートリアルの依頼（${TUTORIAL_CONTRACT_ID}）がありません`);
  return templates;
}

/** 依頼の着荷主。consignee_id が無ければ届け先の港の着荷主。 */
export function getContractConsignee(template: Pick<ContractTemplate, "routeId" | "consigneeId">): Party {
  const party = template.consigneeId ? findPartyById(template.consigneeId) : undefined;
  return party ?? getConsigneeByPortId(routesById[template.routeId].toPortId);
}

/** 依頼文を texts.csv から付ける（同じ依頼なら毎回同じ文）。 */
function withPurpose(template: ContractTemplate): ContractTemplate {
  const route = routesById[template.routeId];
  const consignee = getContractConsignee(template);
  const purpose = pickText("purpose", { cargoId: template.cargoId, portId: route?.toPortId, partyId: consignee.id, partyKind: consignee.kind }, template.id)?.text;
  return purpose ? { ...template, purpose } : template;
}

export const contractTemplates: ContractTemplate[] = parseContracts(contractsCsv);

export const tutorialWheatContract: ContractTemplate = contractTemplates.find((item) => item.id === TUTORIAL_CONTRACT_ID)!;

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
