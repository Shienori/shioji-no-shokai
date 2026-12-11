// 依頼ごとの経費。今は経費の項目がない（0件）が、項目を足せる形にしておく。
// 燃料代は別の仕組み（港での補給・途中補油の前払い）で扱い、ここには入れない。
import type { CargoId, Gold, RouteId } from "../types";

export interface ContractExpenseItem {
  id: string;
  label: string;
  amount: Gold;
}

export interface ContractExpenseInput {
  routeId: RouteId;
  cargoId: CargoId;
  quantity: number;
}

export function listContractExpenses(_contract: ContractExpenseInput): ContractExpenseItem[] {
  return [];
}

export function totalExpenses(items: ContractExpenseItem[]): Gold {
  return items.reduce((total, item) => total + item.amount, 0);
}

/** 依頼一覧に出す「報酬・経費・差引」。 */
export function calculateContractNet(offeredReward: Gold, contract: ContractExpenseInput) {
  const expenses = listContractExpenses(contract);
  const expenseTotal = totalExpenses(expenses);
  return { offeredReward, expenses, expenseTotal, net: offeredReward - expenseTotal };
}
