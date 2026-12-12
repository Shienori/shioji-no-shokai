import type { ContractTemplate, ContractRewardBreakdown, OfferedContract, Route } from "../types";
import { GAME_TIME_MULTIPLIER } from "../../data/gameConstants";
import { ceilTo30Minutes } from "../time/time";
import { calculateOfferedReward } from "./offeredReward";
import { getShortestSailingDistanceNm } from "../map/routeDistance";
import { getRouteById } from "../../data/routes";
import { createContractInstanceId } from "./contractIdentity";
import { getCargoLotById } from "../../data/cargoLots";
import { createCargoLotSnapshot } from "../cargo/cargoLotUnits";
import type { LotAcceptedContract } from "../cargo/lotContract";

const HOUR_MS = 60 * 60 * 1000;
const BASE_SPEED_KNOTS = 6;
const OFFER_BUFFER_HOURS = 1;
const TIME_ALLOWANCE_RANGES = {
  hard: [1, 1.5],
  normal: [1.5, 2.5],
  easy: [2.5, 3]
} as const;

export interface ContractSchedule {
  voyageDurationMs: number;
  estimatedArrivalAt: number;
  deadlineAt: number;
}

/** 依頼テンプレートの提示報酬（ロット貨物量×実際に走る最短距離）。新規提示とチュートリアル依頼で共通。 */
export function calculateTemplateOfferedReward(template: Pick<ContractTemplate, "cargoId" | "quantity" | "routeId">): number {
  const route = getRouteById(template.routeId);
  return calculateOfferedReward({
    cargoId: template.cargoId,
    quantityLots: template.quantity,
    baseDistanceNm: getShortestSailingDistanceNm(route.fromPortId, route.toPortId),
  });
}

export function createOfferedContract(
  template: ContractTemplate,
  route: Route,
  generatedAt: number,
): OfferedContract {
  if (template.routeId !== route.id) throw new Error("Offer route identity mismatch");
  const [minimum, maximum] = TIME_ALLOWANCE_RANGES[template.difficulty ?? "normal"];
  const upperBound = template.difficulty === "easy" ? maximum : maximum - Number.EPSILON * maximum;
  const timeAllowanceRatio = Math.min(upperBound, minimum + Math.random() * (maximum - minimum));
  const baseVoyageHours = getShortestSailingDistanceNm(route.fromPortId, route.toPortId) / BASE_SPEED_KNOTS;
  const deadlineHours = baseVoyageHours * timeAllowanceRatio + OFFER_BUFFER_HOURS;
  const offeredReward = calculateTemplateOfferedReward(template);

  return {
    id: createContractInstanceId("offer"),
    templateId: template.id,
    generatedAt,
    deadlineAt: ceilTo30Minutes(generatedAt + deadlineHours * HOUR_MS / GAME_TIME_MULTIPLIER),
    timeAllowanceRatio,
    offeredReward,
  };
}

export function calculateContractSchedule(
  contract: Pick<ContractTemplate, "deadlineHours">,
  route: Pick<Route, "fromPortId" | "toPortId">,
  now: number,
): ContractSchedule {
  // 標準所要時間＝最短経路の実航行距離を基準速力6ノットで走った時間
  const voyageDurationMs =
    getShortestSailingDistanceNm(route.fromPortId, route.toPortId) / BASE_SPEED_KNOTS * HOUR_MS / GAME_TIME_MULTIPLIER;
  const deadlineDurationMs =
    contract.deadlineHours * HOUR_MS / GAME_TIME_MULTIPLIER;

  return {
    voyageDurationMs,
    estimatedArrivalAt: now + voyageDurationMs,
    deadlineAt: ceilTo30Minutes(now + deadlineDurationMs),
  };
}

function createContractReward(offeredReward: number): ContractRewardBreakdown {
  return {
    cargoValue: offeredReward,
    voyageDistanceAllowance: 0,
    otherAdjustment: 0,
    offeredReward,
  };
}

export function createAcceptedContract(
  template: ContractTemplate,
  acceptedAt: number,
  deadlineAt: number,
  offeredReward: number,
): LotAcceptedContract {
  if (!Number.isSafeInteger(offeredReward) || offeredReward < 0) throw new RangeError("Invalid offered reward");
  const cargoLotSnapshot = createCargoLotSnapshot(getCargoLotById(template.cargoId), template.quantity);
  return {
    id: createContractInstanceId("accepted"),
    templateId: template.id,
    shipperId: template.shipperId,
    routeId: template.routeId,
    cargoId: template.cargoId,
    quantity: template.quantity,
    reward: createContractReward(offeredReward),
    acceptedAt,
    deadlineAt,
    cargoLotSnapshot,
    ...(template.consigneeId ? { consigneeId: template.consigneeId } : {}),
  };
}
