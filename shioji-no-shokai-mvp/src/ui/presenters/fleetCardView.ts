import type { AcceptedContract, Ship, Voyage } from "../../domain/types";
import { getPortById } from "../../data/ports";
import { ceilTo1Minute, formatDateTime } from "../../domain/time/time";
import { canCancelBeforeDeparture } from "../../domain/contract/cancellation";
import { getPlannedShipPresentation } from "./plannedShipPresentation";
import { getSeaPositionLabel } from "./locationLabel";
import { SHIP_STATUS_LABELS } from "./shipStatus";

/** 船団カードに出す値。 */
export interface FleetCardView {
  statusLabel: string;
  /** 0〜100 の整数。 */
  progressPercent: number;
  currentLocation: string;
  routeLabel: string;
  etaLabel: string;
  /** 燃料が最大搭載量の2割以下。 */
  fuelWarning: boolean;
  hasArrived: boolean;
  canCancel: boolean;
}

export function getFleetCardView(ship: Ship, voyage: Voyage | null, contract: AcceptedContract | null): FleetCardView {
  const hasArrived = voyage?.phase === "completed";
  const canCancel = canCancelBeforeDeparture(voyage);

  let statusLabel: string = voyage ? SHIP_STATUS_LABELS[voyage.phase] : SHIP_STATUS_LABELS[ship.status];
  let progress = 0;
  let currentLocation = "";
  let routeLabel = "-";
  let etaLabel = "-";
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
      etaLabel = formatDateTime(ceilTo1Minute(model.plannedEtaRealTime));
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
    fuelWarning,
    hasArrived,
    canCancel,
  };
}
