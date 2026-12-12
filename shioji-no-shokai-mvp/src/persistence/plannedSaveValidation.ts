import type { GameState } from "../domain/types";
import { advanceConfirmedPlanNavigation } from "../domain/voyage/confirmedPlanNavigation";
import { advancePlannedVoyage } from "../domain/voyage/plannedVoyage";
import { buildVoyagePlanRoute } from "../domain/voyage/voyagePlanRoute";
import { buildRouteWindLegs } from "../domain/voyage/routeWind";
import { predictVoyagePlan } from "../domain/voyage/voyagePlanPrediction";
import { readCargoLotSnapshot } from "../domain/cargo/lotContract";
import { getHeavyLoadSpeedFactor } from "../domain/voyage/voyage";
import { getRouteById } from "../data/routes";
import { getPortHexId } from "../data/map/hexMap";
import { GAME_TIME_MULTIPLIER, FUEL_PRICE_GOLD_PER_TON } from "../data/gameConstants";
import { getActiveAssignment } from "../domain/voyage/assignment";

function requireValue(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Invalid planned save: ${message}`);
}
const near = (a: number, b: number) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a - b));
/** No clock/wind reads, navigation, repair or migration. Never replaces saved routes/checkpoints. */
export function assertValidPlannedSave(state: GameState): void {
  requireValue(Array.isArray(state.assignments) && state.assignments.length <= 1, "assignments");
  const assignment = getActiveAssignment(state);
  const voyage = assignment?.voyage ?? null;
  if (!voyage || voyage.plannedNavigation === undefined) return;
  const plan = voyage.plannedNavigation;
  requireValue(plan !== null && typeof plan === "object", "missing plan");
  const contract = assignment!.contract ?? null;
  requireValue(assignment!.shipId === voyage.shipId, "assignment ship");
  requireValue(contract !== null && contract.id === voyage.contractId, "contract reference");
  if (!contract) throw new Error("Missing planned contract");
  requireValue(["loading", "sailing", "unloading", "completed"].includes(voyage.phase) && voyage.settled === false, "phase");
  const ship = state.ships.find(item => item.id === voyage.shipId);
  if (!ship) throw new Error("Missing planned ship");
  advanceConfirmedPlanNavigation({ ...voyage, phase: "loading" }, ship, plan.checkpoint.processedRealTime);
  const snapshot = readCargoLotSnapshot(contract);
  if (!snapshot) throw new Error("Planned save requires a cargo snapshot");
  const endpoints = getRouteById(contract.routeId);
  requireValue(plan.route.schemaVersion === 1 && plan.route.departurePortId === endpoints.fromPortId &&
    plan.route.destinationPortId === endpoints.toPortId, "route endpoints");
  const rebuilt = buildVoyagePlanRoute({ departurePortId: endpoints.fromPortId, destinationPortId: endpoints.toPortId }, {
    stops: plan.route.sections.slice(0, -1).map(section => ({ portId: section.toPortId, refuelTargetPercent: section.refuelTargetPercent! })),
    legs: plan.route.sections.map(section => ({ waypointHexIds: [...section.waypointHexIds] })),
  });
  requireValue(rebuilt.ok, "route validity");
  if (!rebuilt.ok) throw new Error("Invalid confirmed route");
  requireValue(rebuilt.route.sections.length === plan.route.sections.length && rebuilt.route.sections.every((section, index) => {
    const original = plan.route.sections[index];
    return section.fromPortId === original.fromPortId && section.toPortId === original.toPortId &&
      section.refuelTargetPercent === original.refuelTargetPercent && section.hexIds.length === original.hexIds.length &&
      section.hexIds.every((id, position) => id === original.hexIds[position]);
  }), "saved HEX order");
  const checkpoint = plan.checkpoint;
  const checked = advancePlannedVoyage({ route: plan.route, settings: plan.settings, checkpoint,
    fuel: ship.fuel!, untilRealTime: checkpoint.processedRealTime,
    readActualWind: () => { throw new Error("Save validation must not read wind"); } });
  requireValue(JSON.stringify(checked.checkpoint) === JSON.stringify(checkpoint) &&
    near(checked.fuel.remainingTons, ship.fuel!.remainingTons), "checkpoint would advance or refuel during validation");
  requireValue(checkpoint.portCalls.every(record => record.arrivedAtRealTime >= plan.departureRealTime), "port call before departure");
  const legs = buildRouteWindLegs(plan.route.sections[checkpoint.currentSectionIndex].hexIds);
  const arrived = voyage.phase === "unloading" || voyage.phase === "completed";
  requireValue(arrived ? checked.status === "arrived" : checked.status !== "arrived" && checked.status !== "fuelDepleted", "phase versus progress");
  requireValue(near(voyage.lastProcessedRealTime, checkpoint.processedRealTime) && voyage.currentSeaHexIndex === checkpoint.legIndex &&
    near(voyage.distanceIntoHexNm, checkpoint.distanceIntoLegNm) && voyage.shipSpeedKnots === plan.settings.selectedSpeedKnots, "duplicate progress fields");
  requireValue(Number.isFinite(state.operationTime) && state.operationTime >= voyage.loadingStartedAt &&
    Number.isFinite(state.lastRealTimeSyncedAt) && Number.isFinite(state.currentGameTime), "state clocks");
  if (voyage.phase === "loading") {
    requireValue(checkpoint.currentSectionIndex === 0 && checkpoint.legIndex === 0 && checkpoint.distanceIntoLegNm === 0 &&
      checkpoint.totalFuelUsedTons === 0 && checkpoint.portCalls.length === 0 && checkpoint.processedRealTime === plan.departureRealTime, "loading checkpoint");
  } else requireValue(checkpoint.processedRealTime <= state.lastRealTimeSyncedAt, "progress beyond saved clock");
  const expectedPosition = voyage.phase === "loading" ? getPortHexId(plan.route.departurePortId)
    : arrived ? getPortHexId(plan.route.destinationPortId) : legs[checkpoint.legIndex].hexId;
  requireValue(ship.currentHexId === expectedPosition && ship.status === (voyage.phase === "completed" ? "unloading" : voyage.phase), "ship position/status");
  requireValue(plan.settings.loadSpeedFactor === getHeavyLoadSpeedFactor(contract, ship), "load factor");
  const prediction = predictVoyagePlan({ route: plan.route, ship, selectedSpeedKnots: plan.settings.selectedSpeedKnots,
    baseRealTime: contract.acceptedAt, loadingDurationOperationMs: snapshot.loadingDurationMs, forecastCapturedAt: contract.acceptedAt });
  requireValue(near(voyage.loadingCompletedAt, voyage.loadingStartedAt + snapshot.loadingDurationMs) &&
    near(voyage.departedAt, voyage.loadingCompletedAt) && near(voyage.departedRealTime, prediction.departureRealTime) &&
    near(voyage.forecastEtaRealTime, prediction.plannedEtaRealTime), "fixed plan times");
  requireValue(near(voyage.arrivalDeadlineAt, voyage.loadingStartedAt + (contract.deadlineAt - contract.acceptedAt) * GAME_TIME_MULTIPLIER), "deadline");
  if (arrived) {
    const expectedArrival = voyage.departedAt + (checkpoint.processedRealTime - voyage.departedRealTime) * GAME_TIME_MULTIPLIER;
    requireValue(voyage.arrivedAt !== null && voyage.unloadingStartedAt !== null && near(voyage.arrivedAt, expectedArrival) &&
      near(voyage.unloadingStartedAt, expectedArrival) && near(voyage.estimatedArrivalAt, expectedArrival), "actual arrival");
    if (voyage.phase === "completed") {
      const unloadedAt = expectedArrival + snapshot.unloadingDurationMs;
      requireValue(voyage.unloadingCompletedAt !== null && near(voyage.unloadingCompletedAt, unloadedAt) && state.operationTime >= unloadedAt &&
        voyage.completedAtWorldTime !== null && near(voyage.completedAtWorldTime, contract.acceptedAt + (unloadedAt - voyage.loadingStartedAt) / GAME_TIME_MULTIPLIER), "completion");
    }
  } else requireValue(voyage.arrivedAt === null && voyage.unloadingStartedAt === null && voyage.unloadingCompletedAt === null &&
    voyage.completedAtWorldTime === null && near(voyage.estimatedArrivalAt, voyage.loadingStartedAt + (prediction.plannedEtaRealTime - contract.acceptedAt) * GAME_TIME_MULTIPLIER), "pre-arrival fields");
  const memos = state.voyageMemos.filter(memo => memo.contractId === contract.id && memo.shipId === ship.id &&
    memo.acceptedAt === contract.acceptedAt && memo.settlement === null && !memo.cancellation && !memo.fuelDepletionReturn);
  requireValue(memos.length === 1 && near(memos[0].plannedEtaRealTime, voyage.forecastEtaRealTime) &&
    near(memos[0].acceptedOperationTime, voyage.loadingStartedAt) && near(memos[0].fuelConsumedTons ?? 0, checkpoint.totalFuelUsedTons), "active memo");
  const added = checkpoint.portCalls.reduce((sum, record) => sum + record.addedFuelTons, 0);
  const initial = ship.fuel!.remainingTons + checkpoint.totalFuelUsedTons - added;
  const tolerance = Number.EPSILON * 128 * Math.max(1, ship.fuel!.capacityTons, checkpoint.totalFuelUsedTons, added);
  requireValue(Number.isFinite(initial) && initial > 0 && initial <= ship.fuel!.capacityTons + tolerance, "fuel conservation");
  let previousFuel = initial;
  for (const record of checkpoint.portCalls) {
    requireValue(record.arrivalFuelTons <= previousFuel + tolerance, "historical fuel gain");
    previousFuel = record.departureFuelTons;
  }
  requireValue(ship.fuel!.remainingTons <= previousFuel + tolerance, "unrecorded refuel");
  const prepayment = voyage.fuelPrepayment;
  if (prepayment) {
    requireValue(prepayment.status === "pending" || prepayment.status === "settled" || prepayment.status === "refunded", "fuel prepayment status");
    requireValue(Number.isSafeInteger(prepayment.prepaidGold) && prepayment.prepaidGold >= 0, "prepaid gold");
    requireValue(Number.isSafeInteger(prepayment.consumedGold) && prepayment.consumedGold >= 0, "consumed gold");
    requireValue(Number.isSafeInteger(prepayment.refundedGold) && prepayment.refundedGold >= 0, "refunded gold");
    if (prepayment.status === "pending") {
      requireValue(prepayment.consumedGold === 0 && prepayment.refundedGold === 0, "pending prepayment must be unspent");
    } else {
      requireValue(prepayment.consumedGold + prepayment.refundedGold === prepayment.prepaidGold, "prepayment reconciliation");
    }
    const expectedPrepayment = plan.route.sections.slice(0, -1).reduce((total, section) => {
      const target = section.refuelTargetPercent;
      if (target === undefined) return total;
      return total + Math.ceil(ship.fuel!.capacityTons * (target / 100) * FUEL_PRICE_GOLD_PER_TON);
    }, 0);
    requireValue(prepayment.prepaidGold === expectedPrepayment, "prepayment amount");
  }
}
