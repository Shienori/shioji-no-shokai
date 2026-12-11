// 精算画面に出す内容を、現在の航海と依頼から組み立てる。
import type { GameState } from "../../domain/types";
import { getRouteById } from "../../data/routes";
import { settleContract } from "../../domain/settlement/settlement";
import type { SettlementAmounts, SettlementDetail } from "./SettlementPageTypes";
import { getAcceptedContract, getActiveVoyage } from "../../domain/voyage/assignment";

export interface SettlementSnapshot {
  voyageLabel: string;
  contractLabel: string;
  shipName: string;
  rewardAmount: number;
  amounts: SettlementAmounts;
  details: SettlementDetail;
}

const EMPTY_AMOUNTS: SettlementAmounts = {
  offeredReward: 0,
  latePenalty: 0,
  receivedReward: 0,
  expense: 0,
  guaranteeAmount: 0,
  finalPayout: 0,
};

export function createSettlementSnapshot(gameState: GameState): SettlementSnapshot {
  const voyage = getActiveVoyage(gameState);
  const contract = getAcceptedContract(gameState);
  const memo = voyage
    ? gameState.voyageMemos.find((item) => item.contractId === voyage.contractId && item.shipId === voyage.shipId)
    : null;
  const ship = gameState.ships.find((item) => item.id === voyage?.shipId);
  const route = contract ? getRouteById(contract.routeId) : null;
  const settlementResult = contract && voyage ? settleContract(contract, voyage) : null;

  const amounts: SettlementAmounts = settlementResult
    ? {
        offeredReward: settlementResult.offeredReward,
        latePenalty: settlementResult.latePenalty,
        receivedReward: settlementResult.receivedReward,
        expense: settlementResult.expense,
        guaranteeAmount: settlementResult.guaranteeAmount,
        finalPayout: settlementResult.finalPayout,
      }
    : EMPTY_AMOUNTS;

  return {
    voyageLabel: memo?.label ?? "V.001",
    contractLabel: memo?.cargoLabel ?? "依頼情報を確認できません",
    shipName: ship?.name ?? "",
    rewardAmount: contract?.reward.offeredReward ?? 0,
    amounts,
    details: {
      routeLabel: route ? `${route.fromPortId} → ${route.toPortId}` : "航路情報を確認できません",
      cargoLabel: memo?.cargoLabel ?? "積荷情報を確認できません",
      arrivedOnTime: voyage?.isOnTime ?? true,
      arrivalLateHours: voyage?.arrivalLateHours ?? 0,
      fuelConsumedTons: memo?.fuelConsumedTons ?? null,
      fuelRemainingTons: ship?.fuel?.remainingTons ?? null,
    },
  };
}
