import { HEX_DISTANCE_NM } from "./hexMap";
import { getRouteHexIds } from "./routePath";
import { getHexById } from "../../data/map/hexMap";

export function getShortestRouteDistanceNm(fromPortId: string, toPortId: string): number {
  if (!fromPortId || !toPortId || fromPortId === toPortId) {
    throw new RangeError("Invalid route endpoints");
  }
  const hexIds = getRouteHexIds(fromPortId, toPortId);
  if (!hexIds || hexIds.length < 2) {
    throw new Error("Shortest route is unavailable");
  }
  const distanceNm = (hexIds.length - 1) * HEX_DISTANCE_NM;
  if (!Number.isFinite(distanceNm) || distanceNm <= 0) {
    throw new RangeError("Invalid shortest route distance");
  }
  return distanceNm;
}

/** 実航行距離（最短経路の海HEX数×15海里。港HEXは距離0）。依頼の期限・標準所要時間の基準。 */
export function getShortestSailingDistanceNm(fromPortId: string, toPortId: string): number {
  if (!fromPortId || !toPortId || fromPortId === toPortId) {
    throw new RangeError("Invalid route endpoints");
  }
  const hexIds = getRouteHexIds(fromPortId, toPortId);
  if (!hexIds || hexIds.length < 2) {
    throw new Error("Shortest route is unavailable");
  }
  const distanceNm = hexIds.filter((hexId) => getHexById(hexId).kind === "sea").length * HEX_DISTANCE_NM;
  if (!Number.isFinite(distanceNm) || distanceNm <= 0) {
    throw new RangeError("Invalid shortest sailing distance");
  }
  return distanceNm;
}
