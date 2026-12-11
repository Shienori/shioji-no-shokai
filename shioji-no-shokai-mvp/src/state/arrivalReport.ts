// 到着報告（自動精算の結果）を読んだかどうかの管理。
import type { GameState, VoyageMemo } from "../domain/types";

/** 到着報告を読んだ印をつける。 */
export function markArrivalReportRead(current: GameState, voyageNumber: number): GameState {
  return {
    ...current,
    voyageMemos: current.voyageMemos.map((memo) =>
      memo.voyageNumber === voyageNumber && memo.settlement !== null ? { ...memo, arrivalReportRead: true } : memo,
    ),
  };
}

/** まだ読んでいない到着報告のうち、いちばん古いもの。 */
export function selectUnreadArrivalReport(state: GameState): VoyageMemo | null {
  return state.voyageMemos.find((memo) => memo.settlement !== null && memo.arrivalReportRead === false) ?? null;
}
