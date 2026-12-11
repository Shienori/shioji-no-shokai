// 航路エディタの編集操作。画面の状態から切り離した純粋な関数で、新しい下書きを返す（元の下書きは変えない）。
// 下書きが航路として成り立つかの検査は domain/voyage/voyagePlanRoute.ts の buildVoyagePlanRoute が行う。
import { hexMap } from "../../data/map/hexMap";
import type { VoyagePlanRouteDraft } from "../../domain/voyage/voyagePlanTypes";
import { getMapCenter, MAP_HEX_SIZE } from "../map/mapGeometry";
import type { MapPoint } from "../map/mapGeometry";

type Draft = VoyagePlanRouteDraft;

const cells = new Map(hexMap.map(hex => [hex.id, hex]));

/** 寄港も通過地点もない、最短ルートの下書き。 */
export function createInitialRouteDraft(): Draft {
  return { stops: [], legs: [{ waypointHexIds: [] }] };
}

/** 最短ルートから手を加えたか。 */
export function isRouteDraftEdited(draft: Draft): boolean {
  return draft.stops.length > 0 || draft.legs.some(leg => leg.waypointHexIds.length > 0);
}

export function countWaypoints(draft: Draft): number {
  return draft.legs.reduce((sum, leg) => sum + leg.waypointHexIds.length, 0);
}

/** 区間 section の index 番目の通過地点を別のHEXに置き換える。 */
export function replaceWaypoint(draft: Draft, section: number, index: number, hexId: string): Draft {
  return { ...draft, legs: draft.legs.map((leg, n) => n === section
    ? { waypointHexIds: leg.waypointHexIds.map((old, i) => i === index ? hexId : old) } : leg) };
}

export function removeWaypoint(draft: Draft, section: number, index: number): Draft {
  return { ...draft, legs: draft.legs.map((leg, n) => n === section
    ? { waypointHexIds: leg.waypointHexIds.filter((_, i) => i !== index) } : leg) };
}

export function setStopRefuelTarget(draft: Draft, index: number, percent: number): Draft {
  return { ...draft, stops: draft.stops.map((stop, n) => n === index ? { ...stop, refuelTargetPercent: percent } : stop) };
}

/** 途中寄港を外す。前後の区間の通過地点はつなげて1つの区間にする。 */
export function removeStop(draft: Draft, index: number): Draft {
  const legs = [...draft.legs];
  legs.splice(index, 2, { waypointHexIds: [...legs[index].waypointHexIds, ...legs[index + 1].waypointHexIds] });
  return { stops: draft.stops.filter((_, n) => n !== index), legs };
}

/** 航路上のHEXのうち、画面上で hexId にいちばん近いものの位置。 */
export function findNearestRouteIndex(routeHexIds: readonly string[], hexId: string): number {
  const center = getMapCenter(cells.get(hexId)!);
  let best = 0, distance = Infinity;
  routeHexIds.forEach((id, index) => {
    const point = getMapCenter(cells.get(id)!);
    const value = Math.hypot(point.x - center.x, point.y - center.y);
    if (value < distance) { best = index; distance = value; }
  });
  return best;
}

export type HexTapResult =
  | { kind: "commit"; draft: Draft; selectStopIfValid?: number }
  | { kind: "selectStop"; index: number }
  | { kind: "message"; message: string }
  | { kind: "none" };

/**
 * 地図のHEXをタップしたときの編集。
 * 海なら、いま編集中の区間の航路でいちばん近い位置の後ろに通過地点を足す。
 * 港なら、その位置で区間を2つに分けて途中寄港にする（出発港・最終目的港は不可）。
 */
export function applyHexTap(
  draft: Draft,
  activeSection: number,
  routeHexIds: readonly string[],
  hexId: string,
  endpoints: { departurePortId: string; destinationPortId: string },
): HexTapResult {
  const hex = cells.get(hexId)!;
  const leg = draft.legs[activeSection];
  const insertion = findNearestRouteIndex(routeHexIds, hexId);
  const split = leg.waypointHexIds.filter(point => routeHexIds.indexOf(point) <= insertion).length;
  if (hex.kind === "sea") {
    if (leg.waypointHexIds.includes(hexId)) return { kind: "message", message: "通過地点は地図上でドラッグ、または一覧の削除ボタンで編集できます。" };
    const ids = [...leg.waypointHexIds]; ids.splice(split, 0, hexId);
    return { kind: "commit", draft: { ...draft, legs: draft.legs.map((item, n) => n === activeSection ? { waypointHexIds: ids } : item) } };
  }
  if (hex.kind === "port" && hex.portId) {
    if (hex.portId === endpoints.departurePortId || hex.portId === endpoints.destinationPortId) return { kind: "message", message: "出発港と最終目的港は固定です。" };
    const existing = draft.stops.findIndex(stop => stop.portId === hex.portId);
    if (existing >= 0) return { kind: "selectStop", index: existing };
    const stops = [...draft.stops]; stops.splice(activeSection, 0, { portId: hex.portId, refuelTargetPercent: 100 });
    const legs = [...draft.legs]; legs.splice(activeSection, 1,
      { waypointHexIds: leg.waypointHexIds.slice(0, split) }, { waypointHexIds: leg.waypointHexIds.slice(split) });
    return { kind: "commit", draft: { stops, legs }, selectStopIfValid: activeSection };
  }
  return { kind: "none" };
}

/** ドラッグ中の点にいちばん近い海のHEX。HEX1つ分より離れていれば null。 */
export function findSeaHexAtPoint(point: MapPoint): string | null {
  const nearest = hexMap.filter(hex => hex.kind === "sea").map(hex => ({ hex, center: getMapCenter(hex) }))
    .sort((a, b) => Math.hypot(a.center.x - point.x, a.center.y - point.y) - Math.hypot(b.center.x - point.x, b.center.y - point.y))[0];
  return nearest && Math.hypot(nearest.center.x - point.x, nearest.center.y - point.y) <= MAP_HEX_SIZE ? nearest.hex.id : null;
}
