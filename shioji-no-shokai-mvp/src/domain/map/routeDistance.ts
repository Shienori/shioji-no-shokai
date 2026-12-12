import { HEX_DISTANCE_NM } from "./hexMap";
import { getRouteHexIds } from "./routePath";
import { getHexById } from "../../data/map/hexMap";

/** 実航行距離（最短経路の海HEX数×20海里。港HEXは距離0）。依頼の報酬・期限・標準所要時間の基準で、航海計画・燃料の距離とも一致する。 */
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
