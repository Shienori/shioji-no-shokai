// 出発前の取り消し：前払いの燃料代を全額返し、依頼主の評判を下げ、船を出発港で待機に戻す。
import type { GameState, Ship } from "../domain/types";
import { getRouteById } from "../data/routes";
import { getPortHexId } from "../data/map/hexMap";
import { tutorialWheatContract } from "../data/contracts";
import { getAssignmentForShip } from "../domain/voyage/assignment";
import {
  applyReputationChange,
  calculateCancellationFee,
  canCancelBeforeDeparture,
  cancelReputationChange,
} from "../domain/contract/cancellation";
import { logWarn } from "../debug/debugLog";

export type CancelContractTransition =
  | { kind: "rejected" }
  | { kind: "cancelled"; next: GameState; contractId: string; fuelRefundGold: number; cancellationFee: number };

export function cancelContractTransition(current: GameState, shipId: string, now: number): CancelContractTransition {
  const assignment = getAssignmentForShip(current, shipId);
  if (!assignment || !canCancelBeforeDeparture(assignment.voyage)) {
    logWarn("cancelContract", "出発前の依頼ではないため取り消せません", { shipId, phase: assignment?.voyage.phase });
    return { kind: "rejected" };
  }
  const { contract, voyage } = assignment;
  const ship = current.ships.find((item) => item.id === shipId);
  if (!ship) return { kind: "rejected" };

  const prepayment = voyage.fuelPrepayment;
  const fuelRefundGold = prepayment?.status === "pending" ? prepayment.prepaidGold : 0;
  const cancellationFee = calculateCancellationFee(contract);
  const route = getRouteById(contract.routeId);
  const returnedShip: Ship = {
    ...ship,
    status: "docked",
    activeContractId: null,
    currentPortId: route.fromPortId,
    currentHexId: getPortHexId(route.fromPortId),
  };

  const next: GameState = {
    ...current,
    money: current.money + fuelRefundGold - cancellationFee,
    assignments: current.assignments.filter((item) => item.shipId !== shipId),
    ships: current.ships.map((item) => (item.id === shipId ? returnedShip : item)),
    reputations: applyReputationChange(current.reputations, contract.shipperId, cancelReputationChange),
    voyageMemos: current.voyageMemos.map((memo) =>
      memo.contractId === contract.id && memo.shipId === shipId && memo.acceptedAt === contract.acceptedAt && memo.settlement === null && !memo.cancellation
        ? { ...memo, cancellation: { cancelledAtRealTime: now, cancellationFee, fuelRefundGold, reputationChange: cancelReputationChange } }
        : memo,
    ),
    // チュートリアルを取り消したら、もう一度受けられるようにする。
    tutorialCompleted: contract.templateId === tutorialWheatContract.id ? false : current.tutorialCompleted,
  };

  return { kind: "cancelled", next, contractId: contract.id, fuelRefundGold, cancellationFee };
}
