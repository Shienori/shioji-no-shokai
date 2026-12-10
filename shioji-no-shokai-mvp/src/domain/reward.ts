import type { Gold } from "./types";
import { EXPENSE_RATE, MINIMUM_NET_PROFIT } from "../data/gameConstants";

export function calculateCargoQ(
  totalWeightTons: number,
  totalVolumeCubicMeters: number,
  rewardMultiplier: number,
): number {
  const baseQ = Math.max(totalWeightTons, totalVolumeCubicMeters);
  return baseQ * rewardMultiplier;
}

export function calculateCPlanReward(
  cargoQ: number,
  baseDistanceNm: number,
): Gold {
  const baseTimeHours = baseDistanceNm / 6;
  return Math.round(
    cargoQ * (20 + 35 * baseTimeHours + baseDistanceNm),
  );
}

export function calculateExpense(receivedReward: Gold): Gold {
  return Math.ceil(receivedReward * EXPENSE_RATE);
}

export function calculateNetProfit(receivedReward: Gold, expense: Gold): Gold {
  return receivedReward - expense;
}

export function applyMinimumProfitGuarantee(netProfit: Gold, isOnTime: boolean) {
  if (!isOnTime || netProfit >= MINIMUM_NET_PROFIT) {
    return { netProfit, guaranteeAmount: 0 };
  }
  return { netProfit: MINIMUM_NET_PROFIT, guaranteeAmount: MINIMUM_NET_PROFIT - netProfit };
}

