// 保存処理とログ用の状態要約。
import type { GameState } from "../domain/types";
import { saveGame } from "../persistence/save";
import { logDebug, logError } from "../debug/debugLog";
import { getAcceptedContract, getActiveVoyage } from "../domain/voyage/assignment";

export function diagnosticState(state: GameState) {
  const activeVoyage = getActiveVoyage(state);
  const acceptedContract = getAcceptedContract(state);
  return {
    money: state.money,
    operationTime: state.operationTime,
    contractId: acceptedContract?.id,
    voyageContractId: activeVoyage?.contractId,
    shipId: activeVoyage?.shipId,
    phase: activeVoyage?.phase,
    settled: activeVoyage?.settled,
    isPlannedVoyage: activeVoyage?.plannedNavigation !== undefined,
    fuelPrepayment: activeVoyage?.fuelPrepayment
      ? { ...activeVoyage.fuelPrepayment }
      : null,
  };
}

export function persist(state: GameState, caller: string): void {
  try {
    saveGame(state);

    if (caller !== "tick") {
      logDebug("saveGame", "保存成功", { caller });
    }
  } catch (error) {
    logError("saveGame", "保存失敗", error, {
      caller,
      ...diagnosticState(state),
    });
    throw error;
  }
}
