import proposal from "./bayMap.json";
import type { WorldMap } from "../../domain/map/worldMap";

export const worldMap: WorldMap = {
  meta: { ...proposal.meta },
  terrain: proposal.terrain.map(({ q, r, kind }) => {
    if (kind !== "land" && kind !== "ocean" && kind !== "coastal_water" && kind !== "deep_ocean") {
      throw new Error(`Unsupported terrain kind: ${kind}`);
    }
    return { q, r, kind };
  }),
  seaHexes: proposal.seaHexes.map(({ q, r, kind, isNavigable }) => {
    if (kind !== "open_sea") {
      throw new Error(`Unsupported sea HEX kind: ${kind}`);
    }
    return { q, r, kind, isNavigable };
  }),
  features: proposal.features.map(({ type, portId, q, r, name }) => {
    if (type !== "port") {
      throw new Error(`Unsupported map feature: ${type}`);
    }
    return { type, portId, q, r, name };
  }),
};
