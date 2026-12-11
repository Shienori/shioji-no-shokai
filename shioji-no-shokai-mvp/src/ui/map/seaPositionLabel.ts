import { getHexById, hexMap } from "../../data/map/hexMap";
import { getPortById } from "../../data/ports";

/** 海上の位置を、内部のHEX名ではなく「いちばん近い港の沖」で言い表す。 */
export function getSeaPositionLabel(hexId: string): string {
  const hex = getHexById(hexId);
  if (hex.kind === "port" && hex.portId) return getPortById(hex.portId).name;
  let nearest: { portId: string; distance: number } | null = null;
  for (const candidate of hexMap) {
    if (candidate.kind !== "port" || !candidate.portId) continue;
    const dq = candidate.q - hex.q;
    const dr = candidate.r - hex.r;
    const distance = (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
    if (nearest === null || distance < nearest.distance) nearest = { portId: candidate.portId, distance };
  }
  return nearest ? `${getPortById(nearest.portId).name}の沖` : "海上";
}
