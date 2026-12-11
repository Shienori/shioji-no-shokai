// 保存処理とログ用の状態要約。
import type { GameState } from "../domain/types";
import { saveGame } from "../persistence/save";
import { logDebug, logError } from "../debug/debugLog";

export function diagnosticState(state: GameState) {
  return {
    money: state.money,
    operationTime: state.operationTime,
    contractId: state.acceptedContract?.id,
    voyageContractId: state.activeVoyage?.contractId,
    shipId: state.activeVoyage?.shipId,
    phase: state.activeVoyage?.phase,
    settled: state.activeVoyage?.settled,
    isPlannedVoyage: state.activeVoyage?.plannedNavigation !== undefined,
    fuelPrepayment: state.activeVoyage?.fuelPrepayment
      ? { ...state.activeVoyage.fuelPrepayment }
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
