// 船ごとの仕事（依頼＋航海）の参照と更新。
// 今は船が1隻なので「進行中の仕事」は最初の1件。複数船になったら船IDで引く関数を使う。
import type { AcceptedContract, GameState, ShipAssignment, ShipId, Voyage } from "../types";

export function getActiveAssignment(state: Pick<GameState, "assignments">): ShipAssignment | null {
  return state.assignments[0] ?? null;
}

export function getAssignmentForShip(state: Pick<GameState, "assignments">, shipId: ShipId): ShipAssignment | null {
  return state.assignments.find((item) => item.shipId === shipId) ?? null;
}

export function getActiveVoyage(state: Pick<GameState, "assignments">): Voyage | null {
  return getActiveAssignment(state)?.voyage ?? null;
}

export function getAcceptedContract(state: Pick<GameState, "assignments">): AcceptedContract | null {
  return getActiveAssignment(state)?.contract ?? null;
}

/** その船の仕事を置き換える（null で仕事を終える）。 */
export function setShipAssignment(
  state: GameState,
  shipId: ShipId,
  assignment: Omit<ShipAssignment, "shipId"> | null,
): GameState {
  const others = state.assignments.filter((item) => item.shipId !== shipId);
  return {
    ...state,
    assignments: assignment ? [...others, { shipId, ...assignment }] : others,
  };
}

/** その船の航海だけを更新する。 */
export function updateShipVoyage(state: GameState, shipId: ShipId, voyage: Voyage): GameState {
  return {
    ...state,
    assignments: state.assignments.map((item) => (item.shipId === shipId ? { ...item, voyage } : item)),
  };
}
