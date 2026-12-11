import type { GameState, ShipId } from "../domain/types";
import { isValidShipFuel } from "../domain/ship/coalFuel";
import { getHexById } from "../data/map/hexMap";
import { getPortById } from "../data/ports";
import { FUEL_PRICE_GOLD_PER_TON } from "../data/gameConstants";
import { saveGame } from "../persistence/save";
import { useGameStore } from "./gameStore";
import { getAssignmentForShip } from "../domain/voyage/assignment";

export interface PortRefuelCheck {
  canRefuel: boolean;
  reason: string | null;
  amountTons: number;
  targetTons: number;
  costGold: number;
}

/** Target is the total coal aboard after refueling, not the amount to add. */
export function checkPortRefuel(state: GameState, shipId: ShipId, targetTons?: number): PortRefuelCheck {
  const reject = (reason: string): PortRefuelCheck => ({ canRefuel: false, reason, amountTons: 0, targetTons: 0, costGold: 0 });
  const ship = state.ships.find((item) => item.id === shipId);
  if (!ship) return reject("船が見つかりません");
  if (ship.kind !== "powered") return reject("石炭を使用する動力船のみ補給できます");
  if (!isValidShipFuel(ship.fuel)) return reject("燃料データが未設定または不正です");
  if (ship.status !== "docked" || ship.activeContractId !== null ||
      getAssignmentForShip(state, shipId) !== null) {
    return reject("依頼の精算後、港で停泊中に補給できます");
  }
  try {
    const hex = getHexById(ship.currentHexId);
    getPortById(ship.currentPortId);
    if (hex.kind !== "port" || hex.portId !== ship.currentPortId) return reject("船の現在位置が所在港と一致しません");
  } catch { return reject("船の所在港を確認できません"); }
  const target = targetTons === undefined ? ship.fuel.capacityTons : targetTons;
  if (!Number.isFinite(target) || target < 0 || target > ship.fuel.capacityTons) {
    return reject("目標積載量は0から最大搭載量の範囲で指定してください");
  }
  if (target < ship.fuel.remainingTons) return reject("現在残量より少なくできません。石炭の積み下ろしは未対応です");
  const amountTons = target - ship.fuel.remainingTons;
  if (amountTons === 0) return reject(target === ship.fuel.capacityTons ? "石炭は満載です" : "石炭は選択した目標量に達しています");
  const costGold = Math.ceil(amountTons * FUEL_PRICE_GOLD_PER_TON);
  if (!Number.isSafeInteger(costGold) || costGold < 0) return reject("燃料代を計算できません");
  if (state.money < costGold) return reject(`所持金が足りません。必要額 ${costGold}G`);
  return { canRefuel: true, reason: null, amountTons, targetTons: target, costGold };
}

/** Recheck live state on every click; save successfully before publishing it. */
export function refuelShipAtPort(shipId: ShipId, targetTons?: number): { ok: boolean; message: string } {
  const current = useGameStore.getState().gameState;
  const check = checkPortRefuel(current, shipId, targetTons);
  if (!check.canRefuel) return { ok: false, message: check.reason ?? "補給できません" };
  const next: GameState = {
    ...current,
    money: current.money - check.costGold,
    ships: current.ships.map((ship) => ship.id === shipId && isValidShipFuel(ship.fuel) ? {
      ...ship, fuel: { ...ship.fuel, remainingTons: check.targetTons },
    } : ship),
  };
  try { saveGame(next); }
  catch { return { ok: false, message: "保存できなかったため補給していません。保存領域を確認してください" }; }
  useGameStore.setState({ gameState: next });
  return { ok: true, message: `選択した目標量まで石炭を補給しました（${check.costGold}G）` };
}
