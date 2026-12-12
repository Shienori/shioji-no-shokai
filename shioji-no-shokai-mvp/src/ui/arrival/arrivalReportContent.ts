// 到着報告（自動精算の結果）に出す内容を、航海メモから組み立てる。
// 船長の報告文と関係者の一言は data/csv/texts.csv から選ぶ。
import type { GameState, VoyageMemo } from "../../domain/types";
import { getPortById } from "../../data/ports";
import { consigneeSpeakerLabel, getConsigneeByPortId } from "../../data/consignees";
import { findPartyById } from "../../data/parties";
import { fillText, pickText } from "../../data/texts";
import type { ArrivalReportContent } from "./arrivalReportTypes";

export function createArrivalReportContent(gameState: GameState, memo: VoyageMemo): ArrivalReportContent | null {
  const settlement = memo.settlement;
  if (!settlement) return null;
  const ship = gameState.ships.find((item) => item.id === memo.shipId);
  const portId = memo.destinationPortId ?? null;
  const portName = portId ? getPortById(portId).name : null;
  // 復興局の依頼などで着荷主が決まっていればそれを、無ければ届け先の港の着荷主を出す。
  const consignee = (memo.consigneeId ? findPartyById(memo.consigneeId) : undefined) ?? (portId ? getConsigneeByPortId(portId) : null);
  const arrivedOnTime = settlement.latePenalty === 0;
  const timing = arrivedOnTime ? "on_time" : "late";
  const context = { cargoId: memo.cargoLotSnapshot?.cargoId ?? null, portId, partyId: consignee?.id ?? null, partyKind: consignee?.kind ?? null, timing } as const;
  const seed = `${memo.contractId}:${memo.voyageNumber}`;
  const values = { port: portName ?? "目的港", cargo: memo.cargoLabel, consignee: consignee?.name ?? "着荷主", ship: memo.shipName };

  const report = pickText("report", context, seed);
  const captainLine = report
    ? fillText(report.text, values)
    : `${values.port}に${arrivedOnTime ? "時間通りに" : "遅れて"}入港し、積荷を${values.consignee}に引き渡しました。`;

  // 届け先が分からない古い記録では、一言は出さない。
  const comment = portId ? pickText("comment", context, seed) : null;
  const speaker = comment
    ? (comment.speakerKind === "consignee" && !comment.speaker && consignee ? consigneeSpeakerLabel(consignee) : comment.speaker)
    : null;

  return {
    voyageNumber: memo.voyageNumber,
    voyageLabel: memo.label,
    shipName: memo.shipName,
    portName,
    routeLabel: memo.routeLabel,
    cargoLabel: memo.cargoLabel,
    arrivedOnTime,
    captainLine,
    comment: comment && speaker ? { speaker, speakerKind: comment.speakerKind ?? "consignee", line: fillText(comment.text, values) } : null,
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
