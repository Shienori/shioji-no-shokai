// 新規開始時の状態と、保存データからの復元。
import type { GameState } from "../domain/types";
import { initialShip } from "../data/ships";
import { ensureShipperReputations } from "../data/shippers";
import { STARTING_MONEY } from "../data/gameConstants";
import { HOME_PORT_ID } from "../data/ports";
import { createInitialPortOffers, getNextRefreshTime } from "../domain/contract/offerBoard";
import { loadGame, quarantineSave, type BrokenSaveRecord } from "../persistence/save";
import { advanceGameState } from "./clock";

export function createInitialGameState(now = Date.now()): GameState {
  return {
    playerId: "player_001",
    currentGameTime: now,
    operationTime: 0,
    lastRealTimeSyncedAt: now,
    money: STARTING_MONEY,
    ships: [{ ...initialShip }],
    assignments: [],
    offeredContractIds: [],
    acceptedContractIds: [],
    voyageMemos: [],
    reputations: ensureShipperReputations([]),
    tutorialCompleted: false,
    selectedPortId: HOME_PORT_ID,
    portOffers: createInitialPortOffers(now),
    nextRefreshAt: getNextRefreshTime(now),
    portRecovery: {},
  };
}

/** 保存データがあれば読み込み、欠けている項目は新規開始の値で補う。 */
function readSavedGameState(now: number): GameState | null {
  const loadedGameState = loadGame();
  if (!loadedGameState) return null;
  const defaultGameState = createInitialGameState(now);
  return {
    ...defaultGameState,
    ...loadedGameState,
    reputations: ensureShipperReputations(
      loadedGameState.reputations ?? defaultGameState.reputations,
    ),
    selectedPortId: loadedGameState.selectedPortId ?? defaultGameState.selectedPortId,
    portOffers: loadedGameState.portOffers ?? defaultGameState.portOffers,
    nextRefreshAt: loadedGameState.nextRefreshAt ?? defaultGameState.nextRefreshAt,
    portRecovery: loadedGameState.portRecovery ?? {},
  };
}

export interface InitialLoadResult {
  gameState: GameState;
  /** 保存データを読めず、退避して新しく始めたときの記録。 */
  recovered: BrokenSaveRecord | null;
}

/**
 * 起動時の状態を作る。保存データが読めないとき、または読めても1回目の更新で失敗するときは、
 * 保存データを退避して新しく始める（画面が真っ白にならないように）。
 */
export function loadInitialGameState(now = Date.now()): InitialLoadResult {
  try {
    const saved = readSavedGameState(now);
    if (!saved) return { gameState: createInitialGameState(now), recovered: null };
    // 1回目の更新を試しておく（ここで失敗する保存データは、起動後も毎秒失敗するため）。
    advanceGameState(saved, Math.max(now, saved.lastRealTimeSyncedAt));
    return { gameState: saved, recovered: null };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { gameState: createInitialGameState(now), recovered: quarantineSave(reason, now) };
  }
}
