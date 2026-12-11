import { getCargoLotById } from "../../data/cargoLots";
import { calculateCargoLotRequirements } from "../cargo/cargoLotUnits";

export interface OfferedRewardInput {
  cargoId: string;
  quantityLots: number;
  baseDistanceNm: number;
}

/** Call when generating a new offer, never when displaying or settling one.
 * baseDistanceNm must come from getShortestSailingDistanceNm (the distance the ship actually sails).
 * Existing offers retain their stored offeredReward.
 */
export function calculateOfferedReward(input: OfferedRewardInput): number {
  const { cargoId, quantityLots, baseDistanceNm } = input;
  if (!Number.isFinite(baseDistanceNm) || baseDistanceNm <= 0) {
    throw new RangeError("Invalid base route distance");
  }
  const lot = getCargoLotById(cargoId);
  const totals = calculateCargoLotRequirements(lot, quantityLots);
  if (!Number.isFinite(lot.rewardMultiplier) || lot.rewardMultiplier <= 0) {
    throw new RangeError("Invalid cargo reward multiplier");
  }
  const cargoQ = Math.max(totals.totalWeightTons, totals.totalVolumeM3) * lot.rewardMultiplier;
  const baseTimeHours = baseDistanceNm / 6;
  // 運賃 = 運賃トン × 貨物倍率 × (2 + 3.5×基準時間 + 0.1×距離)
  const amount = Math.round(cargoQ * (2 + 3.5 * baseTimeHours + 0.1 * baseDistanceNm));
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError("Invalid offered reward");
  }
  return amount;
}
