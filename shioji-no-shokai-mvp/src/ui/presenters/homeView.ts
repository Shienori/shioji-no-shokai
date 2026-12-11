import type { AcceptedContract, PortId, Ship, Voyage } from "../../domain/types";
import { getPortById } from "../../data/ports";
import { getRouteById } from "../../data/routes";
import { getCargoPresentation } from "./cargoPresentation";
import { getFleetCardView } from "./fleetCardView";
import type { FleetCardView } from "./fleetCardView";
import { getPlannedShipPresentation } from "./plannedShipPresentation";
import { formatClockTime } from "./arrivalTime";
import { formatGold } from "./money";

/** ホームの船ひとつ分の表示。 */
export interface HomeShipView {
  /** 「アルデラ港へ向かっています」など、いま何をしているかの一文。 */
  headline: string;
  card: FleetCardView;
  sailing: boolean;
  /** 依頼を受けていれば、その中身。 */
  contract: { cargoLabel: string; rewardLabel: string; deadlineLabel: string } | null;
  /** 小さな海図に出す航路と船の位置。 */
  map: { routeHexIds: string[]; currentHexId: string };
  /** 依頼を受けていないとき、依頼板で開く港（船がいる港）。 */
  boardPortId: PortId;
}

export function getHomeShipView(ship: Ship, voyage: Voyage | null, contract: AcceptedContract | null, nowMs: number): HomeShipView {
  const card = getFleetCardView(ship, voyage, contract, nowMs);
  const here = getPortById(ship.currentPortId).name;
  if (!voyage || !contract) {
    return { headline: `${here}で待機中`, card, sailing: false, contract: null,
      map: { routeHexIds: [], currentHexId: ship.currentHexId }, boardPortId: ship.currentPortId };
  }
  const route = getRouteById(contract.routeId);
  const from = getPortById(route.fromPortId).name;
  const to = getPortById(route.toPortId).name;
  const headline = voyage.phase === "loading" ? `${from}で積み込み中（このあと${to}へ）`
    : voyage.phase === "sailing" ? `${to}へ向かっています`
    : voyage.phase === "unloading" ? `${to}で荷卸し中`
    : `${to}に到着しました`;
  let map = { routeHexIds: [] as string[], currentHexId: ship.currentHexId };
  try {
    const model = getPlannedShipPresentation(ship, voyage, contract);
    map = { routeHexIds: model.routeHexIds, currentHexId: model.currentHexId };
  } catch { /* 確定航路を読めなければ船の位置だけ出す */ }
  const cargo = getCargoPresentation(contract);
  return {
    headline, card, sailing: voyage.phase === "sailing", map, boardPortId: ship.currentPortId,
    contract: {
      cargoLabel: cargo?.label ?? "確認できません",
      rewardLabel: formatGold(contract.reward.offeredReward),
      deadlineLabel: formatClockTime(contract.deadlineAt, nowMs),
    },
  };
}
