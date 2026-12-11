// 到着報告（自動精算の結果）に出す内容を、航海メモから組み立てる。
import type { GameState, VoyageMemo } from "../../domain/types";
import type { SettlementAmounts, SettlementDetail } from "./SettlementPageTypes";

export interface SettlementSnapshot {
  voyageNumber: number;
  voyageLabel: string;
  contractLabel: string;
  shipName: string;
  rewardAmount: number;
  amounts: SettlementAmounts;
  details: SettlementDetail;
}

export function createSettlementSnapshot(gameState: GameState, memo: VoyageMemo): SettlementSnapshot | null {
  const settlement = memo.settlement;
  if (!settlement) return null;
  const ship = gameState.ships.find((item) => item.id === memo.shipId);
  return {
    voyageNumber: memo.voyageNumber,
    voyageLabel: memo.label,
    contractLabel: memo.cargoLabel,
    shipName: memo.shipName,
    rewardAmount: settlement.offeredReward,
    amounts: {
      offeredReward: settlement.offeredReward,
      latePenalty: settlement.latePenalty,
      receivedReward: settlement.receivedReward,
      expenses: settlement.expenses,
      expense: settlement.expense,
      finalPayout: settlement.finalPayout,
    },
    details: {
      routeLabel: memo.routeLabel,
      cargoLabel: memo.cargoLabel,
      arrivedOnTime: settlement.latePenalty === 0,
      fuelConsumedTons: memo.fuelConsumedTons ?? null,
      fuelRemainingTons: ship?.fuel?.remainingTons ?? null,
    },
  };
}
