// 精算：到着・荷揚げが終わったら自動で報酬を受け取り、航海を終えて船を着港先で待機させる。
// 呼び出しは時間経過（state/clock.ts）から。画面には到着報告として出す。
import type { GameState, Ship } from "../domain/types";
import { getRouteById } from "../data/routes";
import { getPortHexId } from "../data/map/hexMap";
import { settleContract } from "../domain/settlement/settlement";
import { preserveActiveMemoCargo, recordMemoSettlement } from "../domain/voyage/voyageMemo";
import { logDebug, logWarn } from "../debug/debugLog";
import { diagnosticState } from "./persist";
import { getActiveAssignment } from "../domain/voyage/assignment";

export type SettleContractTransition =
  | { kind: "rejected" }
  | { kind: "settled"; next: GameState; contractId: string; finalPayout: number };

export function settleContractTransition(current: GameState, now: number): SettleContractTransition {
  const assignment = getActiveAssignment(current);
  const voyage = assignment?.voyage ?? null;
  const contract = assignment?.contract ?? null;

  if (!voyage || !contract || voyage.settled || voyage.phase !== "completed") {
    logWarn("settleContract", "精算できる状態ではありません", diagnosticState(current));
    return { kind: "rejected" };
  }

  // 計画航海の前払金は進行処理側で精算済みであること。
  if (voyage.plannedNavigation !== undefined && voyage.fuelPrepayment?.status === "pending") {
    logWarn("settleContract", "計画航海の燃料前払金が未精算です", diagnosticState(current));
    return { kind: "rejected" };
  }

  const state = preserveActiveMemoCargo(current);

  logDebug("domain/settlement.settleContract", "精算額計算", { contractId: contract.id });
  const settlement = settleContract(contract, voyage);

  const settledShip = state.ships.find((item) => item.id === voyage.shipId);
  if (!settledShip) {
    logWarn("settleContract", "対象の船が見つかりません", { shipId: voyage.shipId });
    return { kind: "rejected" };
  }

  const route = getRouteById(contract.routeId);
  const updatedShip: Ship = {
    ...settledShip,
    status: "docked",
    activeContractId: null,
    currentPortId: route.toPortId,
    currentHexId: getPortHexId(route.toPortId),
  };

  const next: GameState = {
    ...state,
    money: state.money + settlement.finalPayout,
    // 精算後は航海を終了し、船を着港先で待機させて次の依頼を受注可能にする。
    assignments: state.assignments.filter((item) => item.shipId !== voyage.shipId),
    ships: state.ships.map((item) => (item.id === updatedShip.id ? updatedShip : item)),
    voyageMemos: recordMemoSettlement(state.voyageMemos, contract, voyage, settlement, now),
  };

  return { kind: "settled", next, contractId: contract.id, finalPayout: settlement.finalPayout };
}
