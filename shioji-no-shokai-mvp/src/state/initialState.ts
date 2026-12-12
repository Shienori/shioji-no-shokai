// 新規開始時の状態と、保存データからの復元。
import type { GameState } from "../domain/types";
import { initialShip } from "../data/ships";
import { ensureShipperReputations } from "../data/shippers";
import { STARTING_MONEY } from "../data/gameConstants";
import { HOME_PORT_ID } from "../data/ports";
import { createInitialPortOffers, getNextRefreshTime } from "../domain/contract/offerBoard";
import { loadGame } from "../persistence/save";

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
export function loadInitialGameState(): GameState {
  const loadedGameState = loadGame();
  const defaultGameState = createInitialGameState();

  if (!loadedGameState) return defaultGameState;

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
