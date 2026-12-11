import type { AcceptedContract, Ship, Voyage } from "../../domain/types";
import { getPortById } from "../../data/ports";
import { canCancelBeforeDeparture } from "../../domain/contract/cancellation";
import { getPlannedShipPresentation } from "./plannedShipPresentation";
import { getSeaPositionLabel } from "./locationLabel";
import { SHIP_STATUS_LABELS } from "./shipStatus";
import { formatArrivalWithRemaining } from "./arrivalTime";

/**
 * 船団カードに出す値。進捗と到着予定は、依頼板の「進行中の依頼」やホームでも同じものを使う。
 * 進捗は確定航路の走った距離の割合、到着予定は受注時に決めた計画の到着時刻。
 */
export interface FleetCardView {
  statusLabel: string;
  /** 0〜100 の整数。 */
  progressPercent: number;
  currentLocation: string;
  /** 依頼がなければ null。 */
  routeLabel: string | null;
  /** 到着予定（受注時に決めた計画の到着時刻）。「22:06ごろ（あと33分）」。依頼がなければ null。 */
  etaLabel: string | null;
  /** 依頼を受けているか（進捗と到着予定を出すか）。 */
  hasContract: boolean;
  /** 燃料が最大搭載量の2割以下。 */
  fuelWarning: boolean;
  hasArrived: boolean;
  canCancel: boolean;
}

export function getFleetCardView(ship: Ship, voyage: Voyage | null, contract: AcceptedContract | null, nowMs: number): FleetCardView {
  const hasArrived = voyage?.phase === "completed";
  const canCancel = canCancelBeforeDeparture(voyage);

  let statusLabel: string = voyage ? SHIP_STATUS_LABELS[voyage.phase] : SHIP_STATUS_LABELS[ship.status];
  let progress = 0;
  let currentLocation = "";
  let routeLabel: string | null = null;
  let etaLabel: string | null = null;
  let fuelWarning = false;

  if (voyage && contract) {
    // 航海中は受注時に確定した計画から、進捗・位置・到着予想を出す。
    try {
      const model = getPlannedShipPresentation(ship, voyage, contract);
      progress = model.progress;
      currentLocation = getSeaPositionLabel(model.currentHexId);
      const from = getPortById(model.sections[0].fromPortId).name;
      const to = getPortById(model.sections[model.sections.length - 1].toPortId).name;
      routeLabel = `${from} → ${to}`;
      etaLabel = voyage.phase === "unloading" ? "到着済み・荷卸し中"
        : voyage.phase === "completed" ? "到着済み"
        : formatArrivalWithRemaining(model.plannedEtaRealTime, nowMs);
      fuelWarning = model.fuelRemainingTons <= (ship.fuel?.capacityTons ?? 0) * 0.2;
    } catch {
      statusLabel = "確認不可";
    }
  } else {
    // 依頼を受けていない船は、いる港と燃料だけを出す。
    currentLocation = getSeaPositionLabel(ship.currentHexId);
    const fuel = ship.fuel;
    fuelWarning = Boolean(fuel && fuel.capacityTons > 0 && fuel.remainingTons <= fuel.capacityTons * 0.2);
  }

  return {
    statusLabel,
    progressPercent: Math.round(progress * 100),
    currentLocation,
    routeLabel,
    etaLabel,
    hasContract: Boolean(voyage && contract),
    fuelWarning,
    hasArrived,
    canCancel,
  };
}
