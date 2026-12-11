// 時間経過（1秒ごとの tick）で進む処理。
import type { GameState } from "../domain/types";
import { advanceOperationTime } from "../domain/time/time";
import { progressConfirmedPlanLifecycle } from "../domain/voyage/confirmedPlanLifecycle";
import { preserveActiveMemoCargo } from "../domain/voyage/voyageMemo";
import { refreshContractsIfDue } from "../domain/contract/offerBoard";
import { getActiveVoyage } from "../domain/voyage/assignment";

function progressVoyageIfActive(state: GameState, now: number): GameState {
  // 航海は確定計画航海のみ。進行・実費確定・返金は専用処理へ渡す。
  if (getActiveVoyage(state)?.plannedNavigation === undefined) return state;
  return progressConfirmedPlanLifecycle(preserveActiveMemoCargo(state), now);
}

/** 現在時刻まで状態を進める：運航時間 → 航海の進行 → 依頼板の定時更新。 */
export function advanceGameState(current: GameState, now: number): GameState {
  let next: GameState = {
    ...current,
    currentGameTime: now,
    operationTime: current.assignments.length > 0
      ? advanceOperationTime(current.operationTime, current.lastRealTimeSyncedAt, now)
      : current.operationTime,
    lastRealTimeSyncedAt: now,
  };

  next = progressVoyageIfActive(next, now);
  next = refreshContractsIfDue(next, now);
  return next;
}
