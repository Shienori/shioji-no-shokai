// 到着報告（自動精算の結果）に出す内容を、航海メモから組み立てる。
import type { GameState, VoyageMemo } from "../../domain/types";
import { getPortById } from "../../data/ports";
import { getConsigneeByPortId } from "../../data/consignees";
import type { ArrivalReportContent } from "./arrivalReportTypes";

export function createArrivalReportContent(gameState: GameState, memo: VoyageMemo): ArrivalReportContent | null {
  const settlement = memo.settlement;
  if (!settlement) return null;
  const ship = gameState.ships.find((item) => item.id === memo.shipId);
  const portName = memo.destinationPortId ? getPortById(memo.destinationPortId).name : null;
  const consignee = memo.destinationPortId ? getConsigneeByPortId(memo.destinationPortId) : null;
  const arrivedOnTime = settlement.latePenalty === 0;
  const where = portName ?? "目的港";
  const toWhom = consignee ? `${consignee.role}に` : "";
  const captainLine = arrivedOnTime
    ? `${where}に入港し、${memo.cargoLabel}を${toWhom}引き渡しました。期限どおりです。`
    : `期限に遅れてしまいましたが、${where}で${memo.cargoLabel}を${toWhom}引き渡しました。報酬は2割減です。`;

  return {
    voyageNumber: memo.voyageNumber,
    voyageLabel: memo.label,
    shipName: memo.shipName,
    portName,
    routeLabel: memo.routeLabel,
    cargoLabel: memo.cargoLabel,
    arrivedOnTime,
    captainLine,
    consignee: consignee ? { role: consignee.role, line: consignee.arrivalLine } : null,
    amounts: {
      offeredReward: settlement.offeredReward,
      latePenalty: settlement.latePenalty,
      receivedReward: settlement.receivedReward,
      expenses: settlement.expenses,
      expense: settlement.expense,
      finalPayout: settlement.finalPayout,
    },
    fuelConsumedTons: memo.fuelConsumedTons ?? null,
    fuelRemainingTons: ship?.fuel?.remainingTons ?? null,
  };
}
