import type { ShipStatus, VoyagePhase } from "../../domain/types";

/** 船の状態・航海の段階の表示名。 */
export const SHIP_STATUS_LABELS: Record<ShipStatus | VoyagePhase, string> = {
  docked: "待機中",
  loading: "積込中",
  sailing: "航海中",
  unloading: "揚荷中",
  completed: "到着",
};
