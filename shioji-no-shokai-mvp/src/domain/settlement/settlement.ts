import type { AcceptedContract, Gold, Voyage } from "../types";
import { LATE_PENALTY_RATE } from "../../data/gameConstants";
import { listContractExpenses, totalExpenses } from "../contract/contractExpenses";
import type { ContractExpenseItem } from "../contract/contractExpenses";

export interface SettlementResult {
  lateHours: number;
  isOnTime: boolean;
  offeredReward: Gold;
  latePenalty: Gold;
  receivedReward: Gold;
  expenses: ContractExpenseItem[];
  expense: Gold;
  finalPayout: Gold;
  fuelRefundGold: Gold;
  fuelCostGold: Gold;
}

/** 遅れたら遅れた時間によらず報酬を一律で減らす。 */
export function calculateLatePenalty(offeredReward: Gold, lateHours: number): Gold {
  if (lateHours <= 0) return 0;
  return Math.floor(offeredReward * LATE_PENALTY_RATE);
}

export function settleContract(contract: AcceptedContract, voyage: Voyage): SettlementResult {
  const lateHours = voyage.arrivalLateHours;
  const isOnTime = voyage.isOnTime;
  const latePenalty = calculateLatePenalty(contract.reward.offeredReward, lateHours);
  const receivedReward = Math.max(0, contract.reward.offeredReward - latePenalty);
  const expenses = listContractExpenses(contract);
  const expense = totalExpenses(expenses);
  const fuelRefundGold = voyage.fuelPrepayment?.status === "pending"
    ? voyage.fuelPrepayment.prepaidGold - voyage.fuelPrepayment.consumedGold
    : 0;
  // 燃料代は港での有料補給と途中補油の前払いで支払済み。精算では徴収しない。
  const fuelCostGold = 0;

  return {
    lateHours,
    isOnTime,
    offeredReward: contract.reward.offeredReward,
    latePenalty,
    receivedReward,
    expenses,
    expense,
    // 最低利益保証はない。経費が報酬を上回れば赤字になる。
    finalPayout: receivedReward - expense,
    fuelRefundGold,
    fuelCostGold,
  };
}
