// 新規開始時の状態と、保存データからの復元。
import type { GameState } from "../domain/types";
import { initialShip } from "../data/ships";
import { ensureMiraReputation } from "../data/shippers";
import { STARTING_MONEY } from "../data/gameConstants";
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
    activeVoyage: null,
    acceptedContract: null,
    offeredContractIds: [],
    acceptedContractIds: [],
    voyageMemos: [],
    reputations: ensureMiraReputation([
      { shipperId: "shipper_selene_farmers", value: 0 },
      { shipperId: "shipper_aldera_merchants", value: 0 },
      { shipperId: "shipper_rigel_forge", value: 0 },
    ]),
    tutorialCompleted: false,
    selectedPortId: "port_selene",
    portOffers: createInitialPortOffers(now),
    nextRefreshAt: getNextRefreshTime(now),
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
    reputations: ensureMiraReputation(
      loadedGameState.reputations ?? defaultGameState.reputations,
    ),
    selectedPortId: loadedGameState.selectedPortId ?? defaultGameState.selectedPortId,
    portOffers: loadedGameState.portOffers ?? defaultGameState.portOffers,
    nextRefreshAt: loadedGameState.nextRefreshAt ?? defaultGameState.nextRefreshAt,
  };
}
