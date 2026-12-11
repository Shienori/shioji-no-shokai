import type { AcceptedContract, ContractTemplate, Ship, Voyage } from "../types";
import { getContractCargoLot, getLotShipCapacity } from "../cargo/lotContract";
import { GAME_TIME_MULTIPLIER } from "../../data/gameConstants";

const HOUR_MS = 60 * 60 * 1000;
const HEAVY_LOAD_WEIGHT_RATIO = 0.9;
const HEAVY_LOAD_SPEED_FACTOR = 0.9;

export function getHeavyLoadSpeedFactor(
  contract: Pick<ContractTemplate, "cargoId" | "quantity">,
  ship: Ship,
): number {
  const requiredWeight = getContractCargoLot(contract).totalWeightTons;
  const maximumWeight = getLotShipCapacity(ship).maxCargoWeightTons;
  const weightRatio = maximumWeight > 0 ? requiredWeight / maximumWeight : 0;
  const tolerance = Number.EPSILON * 8;
  return weightRatio >= HEAVY_LOAD_WEIGHT_RATIO - tolerance ? HEAVY_LOAD_SPEED_FACTOR : 1;
}

/** 荷卸し完了の判定。確定計画航海の着港後に使う。 */
export function progressUnloading(voyage: Voyage, contract: AcceptedContract, operationTime: number): Voyage {
  if (voyage.phase !== "unloading") return voyage;
  const unloadingCompletedAt = (voyage.unloadingStartedAt ?? 0) + getContractCargoLot(contract).unloadingDurationMs;
  if (operationTime < unloadingCompletedAt) return voyage;

  const elapsedOperationTime = unloadingCompletedAt - voyage.loadingStartedAt;
  const completedAtWorldTime = contract.acceptedAt + elapsedOperationTime / GAME_TIME_MULTIPLIER;

  return {
    ...voyage,
    phase: "completed",
    unloadingCompletedAt,
    completedAtWorldTime,
    settled: false
  };
}

export function calculateArrivalLateHours(arrivedAt: number, arrivalDeadlineAt: number): number {
  if (arrivedAt <= arrivalDeadlineAt) return 0;
  return (arrivedAt - arrivalDeadlineAt) / HOUR_MS;
}

export function calculateVoyageProgress(voyage: Voyage, contract: AcceptedContract, operationTime: number): number {
  if (voyage.phase === "loading") {
    const total = voyage.loadingCompletedAt - voyage.loadingStartedAt;
    return Math.min(1, Math.max(0, (operationTime - voyage.loadingStartedAt) / total));
  }
  if (voyage.phase === "sailing") {
    const total = voyage.estimatedArrivalAt - voyage.departedAt;
    return Math.min(1, Math.max(0, (operationTime - voyage.departedAt) / total));
  }
  if (voyage.phase === "unloading") {
    const total = getContractCargoLot(contract).unloadingDurationMs;
    return Math.min(1, Math.max(0, (operationTime - (voyage.unloadingStartedAt ?? 0)) / total));
  }
  return 1;
}
