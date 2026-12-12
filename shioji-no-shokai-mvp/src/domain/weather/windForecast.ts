/*
 * 風の予報。ゲーム内の半日（実時間2時間）ごとに発表する。
 * 予報は「気圧系の未来の位置」を少しずらして計算する（pressureSystems.forecastSystemsAt）。
 * 1つの発表で、発表時刻からゲーム内1日半先まで（いつ見ても1日先まで見える）。
 */
import type { Wind } from "./coastalWind";
import { computeHexWind, getWindSlotIndex, WIND_MODEL_VERSION, WIND_SLOT_MS, GAME_CLOCK_OFFSET_HOURS } from "./windTimeline";
import { GAME_HOUR_REAL_MS, forecastSystemsAt, realToGameHours } from "./pressureSystems";
import type { PressureSystem } from "./pressureSystems";

export const WIND_FORECAST_MODEL_VERSION = "wind-forecast-v2-pressure";
/** 発表の間隔（ゲーム内12時間＝実時間2時間）。 */
export const WIND_FORECAST_ISSUE_INTERVAL_MS = 12 * GAME_HOUR_REAL_MS;
/** 1日先まで見える長さ（ゲーム内24時間＝実時間4時間）。 */
export const WIND_FORECAST_LOOKAHEAD_MS = 24 * GAME_HOUR_REAL_MS;
/** 1つの発表が持つ長さ。次の発表までの間も、1日先まで見えるようにする。 */
export const WIND_FORECAST_HORIZON_MS = WIND_FORECAST_ISSUE_INTERVAL_MS + WIND_FORECAST_LOOKAHEAD_MS;
/** ゲーム内の6時・18時に発表する。 */
const ISSUE_OFFSET_MS = ((6 - GAME_CLOCK_OFFSET_HOURS) % 12 + 12) % 12 * GAME_HOUR_REAL_MS;

export interface WindForecastSlot {
  modelVersion: string; windModelVersion: string; issuedAt: number; hexId: string;
  slotIndex: number; startsAt: number; endsAt: number; forecastWind: Wind;
  /** 予報の気圧の偏り（hPa）。 */
  forecastPressureHpa?: number;
}
function assertTime(time: number): void {
  if (!Number.isSafeInteger(time) || Math.abs(time) > 8.64e15) throw new Error("Invalid time");
}
export function getWindForecastIssueTime(nowMs: number): number {
  assertTime(nowMs);
  return Math.floor((nowMs - ISSUE_OFFSET_MS) / WIND_FORECAST_ISSUE_INTERVAL_MS) * WIND_FORECAST_ISSUE_INTERVAL_MS + ISSUE_OFFSET_MS;
}
function assertIssue(issuedAt: number): void {
  assertTime(issuedAt);
  if (getWindForecastIssueTime(issuedAt) !== issuedAt) throw new Error("Issue time must be a forecast issue time");
}
/** 予報の気圧系（海図に描く用）。 */
export function getForecastSystems(targetMs: number, issuedAt: number): PressureSystem[] {
  return forecastSystemsAt(realToGameHours(targetMs), realToGameHours(issuedAt));
}
export function getWindForecastAt(hexId: string, targetMs: number, issuedAt: number): WindForecastSlot {
  assertIssue(issuedAt); assertTime(targetMs);
  if (targetMs < issuedAt || targetMs >= issuedAt + WIND_FORECAST_HORIZON_MS) throw new Error("Target outside forecast edition");
  const slotIndex = getWindSlotIndex(targetMs);
  const startsAt = slotIndex * WIND_SLOT_MS, endsAt = startsAt + WIND_SLOT_MS;
  const middle = (startsAt + endsAt) / 2;
  const computed = computeHexWind(hexId, middle, getForecastSystems(middle, issuedAt));
  return {
    modelVersion: WIND_FORECAST_MODEL_VERSION, windModelVersion: WIND_MODEL_VERSION,
    issuedAt, hexId, slotIndex, startsAt, endsAt,
    forecastWind: computed.wind, forecastPressureHpa: computed.pressureHpa,
  };
}
// Complete slots intersecting [fromMs,toMs), all from one explicitly selected edition.
export function getWindForecastTimeline(hexId: string, issuedAt: number, fromMs = issuedAt, toMs = issuedAt + WIND_FORECAST_HORIZON_MS): WindForecastSlot[] {
  assertIssue(issuedAt); assertTime(fromMs); assertTime(toMs);
  if (fromMs < issuedAt || toMs > issuedAt + WIND_FORECAST_HORIZON_MS || toMs <= fromMs) throw new Error("Invalid forecast range");
  const result: WindForecastSlot[] = [];
  for (let time = Math.floor(fromMs / WIND_SLOT_MS) * WIND_SLOT_MS; time < toMs; time += WIND_SLOT_MS) {
    result.push(getWindForecastAt(hexId, time, issuedAt));
  }
  return result;
}
