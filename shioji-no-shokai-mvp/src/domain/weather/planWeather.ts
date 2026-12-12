import type { ConfirmedVoyageRoute } from "../voyage/voyagePlanTypes";
import type { VoyagePlanForecast } from "../voyage/voyagePlanForecast";
import { voyagePlanSectionKey } from "../voyage/voyagePlanForecast";
import { isValidContractWindForecast, getSavedWindForecastAt } from "./contractWindForecast";
import { buildRouteWindLegs } from "../voyage/routeWind";
import { calculateEffectiveSpeedKnots } from "../ship/shipPerformance";
import { getHexById, getPortHexId } from "../../data/map/hexMap";
import { GAME_TIME_MULTIPLIER } from "../../data/gameConstants";

export const PLAN_DELAY_NOTICE = "予報どおりの風だと、到着期限に間に合わないおそれがあります";
export const PLAN_TIGHT_NOTICE = "予報どおりの風だと、到着期限ぎりぎりになりそうです";
export const PLAN_FORECAST_MISSING_NOTICE = "一部区間の予報を確認できません。海況による遅延の可能性を十分に判断できません";
export const PLAN_NO_DELAY_NOTICE = "予報どおりの風なら、到着期限に間に合う見込みです";
function validTime(value: number): boolean { return Number.isFinite(value) && Math.abs(value) <= 8.64e15; }
/** Fixed-speed positions and passage windows only. Weather never shifts the schedule. */
export function buildPlanTimeline(route: ConfirmedVoyageRoute, baseRealTime: number, departureRealTime: number, selectedSpeedKnots: number) {
  if (route.schemaVersion !== 1 || route.sections.length === 0 || !validTime(baseRealTime) || !validTime(departureRealTime) ||
      departureRealTime < baseRealTime || !Number.isFinite(selectedSpeedKnots) || selectedSpeedKnots <= 0 ||
      !Number.isFinite(GAME_TIME_MULTIPLIER) || GAME_TIME_MULTIPLIER <= 0) throw new Error("Invalid plan timeline");
  let distanceNm = 0;
  const passages = route.sections.flatMap((section, sectionIndex) => {
    if (section.fromPortId !== (sectionIndex === 0 ? route.departurePortId : route.sections[sectionIndex - 1].toPortId) ||
        (sectionIndex === route.sections.length - 1 && section.toPortId !== route.destinationPortId)) throw new Error("Disconnected plan");
    return buildRouteWindLegs(section.hexIds).map(leg => {
      const startsAt = departureRealTime + distanceNm / selectedSpeedKnots * 3600000 / GAME_TIME_MULTIPLIER;
      distanceNm += leg.distanceNm;
      const endsAt = departureRealTime + distanceNm / selectedSpeedKnots * 3600000 / GAME_TIME_MULTIPLIER;
      if (!validTime(endsAt) || endsAt <= startsAt) throw new Error("Plan time overflow");
      return { ...leg, sectionIndex, startsAt, endsAt };
    });
  });
  if (passages.length === 0) throw new Error("No plan passages");
  return { route, baseRealTime, departureRealTime, selectedSpeedKnots, plannedEtaRealTime: passages[passages.length - 1].endsAt,
    totalDistanceNm: distanceNm, passages };
}
export type PlanTimeline = ReturnType<typeof buildPlanTimeline>;
export function getPlanPosition(timeline: PlanTimeline, targetRealTime: number) {
  if (!validTime(targetRealTime)) throw new Error("Invalid plan position time");
  if (targetRealTime <= timeline.departureRealTime) {
    const id = getPortHexId(timeline.route.departurePortId), hex = getHexById(id);
    return { hexId: id, axial: { q: hex.q, r: hex.r }, sectionIndex: 0, progress: 0, status: "notDeparted" as const };
  }
  if (targetRealTime >= timeline.plannedEtaRealTime) {
    const id = getPortHexId(timeline.route.destinationPortId), hex = getHexById(id);
    return { hexId: id, axial: { q: hex.q, r: hex.r }, sectionIndex: timeline.route.sections.length - 1, progress: 1, status: "arrived" as const };
  }
  const passage = timeline.passages.find(item => targetRealTime >= item.startsAt && targetRealTime < item.endsAt);
  if (!passage) throw new Error("No passage at requested plan time");
  const from = getHexById(passage.hexId), to = getHexById(passage.nextHexId);
  const fraction = (targetRealTime - passage.startsAt) / (passage.endsAt - passage.startsAt);
  const progress = (targetRealTime - timeline.departureRealTime) / (timeline.plannedEtaRealTime - timeline.departureRealTime);
  return { hexId: passage.hexId, axial: { q: from.q + (to.q - from.q) * fraction, r: from.r + (to.r - from.r) * fraction },
    sectionIndex: passage.sectionIndex, progress, status: "sailing" as const };
}
export function getPlanSectionForecast(route: ConfirmedVoyageRoute, forecast: VoyagePlanForecast | null, index: number) {
  const snapshot = forecast?.sections[index];
  if (!forecast || !snapshot || !isValidContractWindForecast(snapshot, voyagePlanSectionKey(route, index), forecast.capturedAt)) return null;
  const ids = buildRouteWindLegs(route.sections[index].hexIds).map(leg => leg.hexId);
  return snapshot.seaHexIds.length === ids.length && snapshot.seaHexIds.every((id, n) => id === ids[n]) ? snapshot : null;
}
/**
 * 予報の風で航海をなぞり、予報どおりなら何時に着くかを出す（固定の予定位置は変えない）。
 * 予報のない時間は風の影響なし（係数1）として数え、hasMissing を立てる。
 * deadlineRealTime があれば、間に合うか（late）・余裕が少ないか（tight：遅れ幅が航海時間の5%以内）も判定する。
 */
export function evaluatePlanWeather(timeline: PlanTimeline, forecast: VoyagePlanForecast | null, loadSpeedFactor = 1, deadlineRealTime: number | null = null) {
  const snapshots = timeline.route.sections.map((_, index) => getPlanSectionForecast(timeline.route, forecast, index));
  const speed = timeline.selectedSpeedKnots;
  let cursor = timeline.departureRealTime, hasMissing = false;
  const passages = timeline.passages.map(passage => {
    const snapshot = snapshots[passage.sectionIndex];
    const enteredAt = cursor;
    let remaining = passage.distanceNm, missing = false, slowest = 1;
    for (let step = 0; remaining > 1e-9 && step < 10_000; step++) {
      const slot = snapshot ? getSavedWindForecastAt(snapshot, passage.hexId, Math.floor(cursor)) : null;
      const knots = slot ? calculateEffectiveSpeedKnots(speed, loadSpeedFactor, passage.headingDeg, slot.forecastWind) : speed * loadSpeedFactor;
      if (!slot) missing = true;
      slowest = Math.min(slowest, knots / (speed * loadSpeedFactor));
      const msPerNm = 3_600_000 / GAME_TIME_MULTIPLIER / knots;
      const slotEnd = slot ? slot.endsAt : Infinity;
      const finishAt = cursor + remaining * msPerNm;
      if (finishAt <= slotEnd) { cursor = finishAt; remaining = 0; }
      else { remaining -= (slotEnd - cursor) / msPerNm; cursor = slotEnd; }
    }
    hasMissing ||= missing;
    return { sectionIndex: passage.sectionIndex, hexId: passage.hexId, startsAt: passage.startsAt, endsAt: passage.endsAt,
      forecastStartsAt: enteredAt, forecastEndsAt: cursor, slowestFactor: slowest, hasDelay: slowest < 0.9, hasMissing: missing };
  });
  const forecastEtaRealTime = cursor;
  const voyageMs = Math.max(1, forecastEtaRealTime - timeline.departureRealTime);
  const late = deadlineRealTime !== null && forecastEtaRealTime > deadlineRealTime;
  const tight = deadlineRealTime !== null && !late && deadlineRealTime - forecastEtaRealTime < voyageMs * 0.05;
  return { hasDelay: late, late, tight, hasMissing, forecastEtaRealTime, deadlineRealTime,
    delayMs: forecastEtaRealTime - timeline.plannedEtaRealTime, passages };
}
