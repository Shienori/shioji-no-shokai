// 保存データの「形」と「参照先」だけを確かめる（読み込み時・保存時）。
// 航海の中身（到着予定・燃料の内訳など）は保存された値を信じ、ここでは計算し直さない。
// 地図・貨物・依頼のデータを直しても、参照先が残っていれば航海中のセーブを読めるようにするため。
// 計算し直して照合する厳密な検査は plannedSaveValidation.ts（テストで使う）。
import type { GameState } from "../domain/types";
import { ports } from "../data/ports";
import { getRouteById } from "../data/routes";
import { getHexById } from "../data/map/hexMap";
import { contractTemplates } from "../data/contracts";
import { findShipperById } from "../data/shippers";
import { getCargoLotById } from "../data/cargoLots";
import { isValidShipFuel } from "../domain/ship/coalFuel";

export class SaveShapeError extends Error {
  constructor(message: string) {
    super(`保存データの形が正しくありません: ${message}`);
    this.name = "SaveShapeError";
  }
}

function require(condition: unknown, message: string): asserts condition {
  if (!condition) throw new SaveShapeError(message);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const portIds = new Set(ports.map((port) => port.id));
const templateIds = new Set(contractTemplates.map((template) => template.id));

function exists(read: () => unknown): boolean {
  try { read(); return true; } catch { return false; }
}

/** 形がおかしい・参照先がないときは SaveShapeError を投げる。状態は変えない。 */
export function assertSaveShape(state: unknown): asserts state is GameState {
  require(isObject(state), "ゲーム状態がありません");
  const game = state as unknown as GameState;
  for (const key of ["money", "currentGameTime", "operationTime", "lastRealTimeSyncedAt", "nextRefreshAt"] as const) {
    require(isFiniteNumber(game[key]), key);
  }
  require(portIds.has(game.selectedPortId), "selectedPortId");
  require(Array.isArray(game.ships) && game.ships.length > 0, "ships");
  require(Array.isArray(game.assignments) && game.assignments.length <= game.ships.length, "assignments");
  require(Array.isArray(game.voyageMemos), "voyageMemos");
  require(Array.isArray(game.reputations), "reputations");
  require(Array.isArray(game.acceptedContractIds) && Array.isArray(game.offeredContractIds), "contract ids");
  require(isObject(game.portOffers), "portOffers");
  // 復興の点は古いセーブには無い（無ければ0点から）。あれば港ごとの0以上の数。
  require(game.portRecovery === undefined || (isObject(game.portRecovery)
    && Object.values(game.portRecovery).every((value) => isFiniteNumber(value) && value >= 0)), "portRecovery");

  const shipIds = new Set<string>();
  for (const ship of game.ships) {
    require(isObject(ship) && typeof ship.id === "string" && !shipIds.has(ship.id), "ship id");
    shipIds.add(ship.id);
    require(exists(() => getHexById(ship.currentHexId)), `船の位置（${ship.id}）`);
    require(ship.currentPortId === null || portIds.has(ship.currentPortId), `船の港（${ship.id}）`);
    require(ship.kind !== "powered" || isValidShipFuel(ship.fuel), `船の燃料（${ship.id}）`);
  }

  const assignedShips = new Set<string>();
  for (const assignment of game.assignments) {
    require(isObject(assignment) && shipIds.has(assignment.shipId) && !assignedShips.has(assignment.shipId), "仕事の船");
    assignedShips.add(assignment.shipId);
    const { contract, voyage } = assignment;
    require(isObject(contract) && isObject(voyage), "仕事の依頼・航海");
    require(contract.id === voyage.contractId && voyage.shipId === assignment.shipId, "仕事の依頼・航海の対応");
    require(templateIds.has(contract.templateId), `依頼（${contract.templateId}）`);
    require(findShipperById(contract.shipperId) !== undefined, `発荷主（${contract.shipperId}）`);
    require(exists(() => getCargoLotById(contract.cargoId)), `貨物（${contract.cargoId}）`);
    require(exists(() => getRouteById(contract.routeId)), `航路（${contract.routeId}）`);
    // 航海は確定計画航海のみ。計画のない旧方式の航海は読み込まない（移行・やり直しもしない）。
    require(voyage.plannedNavigation !== undefined, "旧方式の航海");
    const plan = voyage.plannedNavigation;
    require(isObject(plan) && isObject(plan.route) && isObject(plan.checkpoint) && isObject(plan.settings), "航海計画");
    const endpoints = getRouteById(contract.routeId);
    require(plan.route.departurePortId === endpoints.fromPortId && plan.route.destinationPortId === endpoints.toPortId, "航海計画の出発・到着港");
    require(Array.isArray(plan.route.sections) && plan.route.sections.length > 0, "航海計画の区間");
    for (const section of plan.route.sections) {
      require(portIds.has(section.fromPortId) && portIds.has(section.toPortId), "区間の港");
      require(Array.isArray(section.hexIds) && section.hexIds.every((id: string) => exists(() => getHexById(id))), "区間のマス");
    }
  }

  for (const memo of game.voyageMemos) {
    require(isObject(memo), "航海メモ");
    require(memo.destinationPortId === undefined || portIds.has(memo.destinationPortId), "航海メモの届け先");
  }
}

/** 今のデータにない依頼を、依頼板から外す（次の定時更新で補充される）。航海の依頼は対象外。 */
export function dropUnknownOffers(state: GameState): GameState {
  let changed = false;
  const portOffers = Object.fromEntries(
    Object.entries(state.portOffers)
      .filter(([portId]) => portIds.has(portId) || !(changed = true))
      .map(([portId, offers]) => {
        const kept = Array.isArray(offers) ? offers.filter((offer) => isObject(offer) && templateIds.has(offer.templateId)) : [];
        if (!Array.isArray(offers) || kept.length !== offers.length) changed = true;
        return [portId, kept];
      }),
  );
  return changed ? { ...state, portOffers } : state;
}
