import { getHexById, hexMap } from "../../data/map/hexMap";
import { getPortById } from "../../data/ports";
import { getHexDistance } from "../../domain/map/hexMap";

/** HEXの位置を言葉で表す。港なら港名、海上なら内部のHEX名ではなく「いちばん近い港の沖」。 */
export function getSeaPositionLabel(hexId: string): string {
  const hex = getHexById(hexId);
  if (hex.kind === "port" && hex.portId) return getPortById(hex.portId).name;
  let nearest: { portId: string; distance: number } | null = null;
  for (const candidate of hexMap) {
    if (candidate.kind !== "port" || !candidate.portId) continue;
    const distance = getHexDistance(hex, candidate);
    if (nearest === null || distance < nearest.distance) nearest = { portId: candidate.portId, distance };
  }
  return nearest ? `${getPortById(nearest.portId).name}の沖` : "海上";
}

/** 港名。保存データなどに知らない港IDがあっても画面を壊さない。 */
export function getPortNameOrUnknown(portId: string): string {
  try { return getPortById(portId).name; }
  catch { return "確認不可"; }
}
