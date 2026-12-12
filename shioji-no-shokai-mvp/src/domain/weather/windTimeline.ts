/*
 * 風の実況。各マスの風 = 気圧系の風（pressureSystems）＋陸の影響（風下で弱まる）＋海風・陸風。
 * 風は「ゲーム内2時間（実時間20分）」ごとの枠で一定とし、枠の真ん中の時刻で計算する。
 */
import { hexMap } from "../../data/map/hexMap";
import { worldMap } from "../../data/map/worldMap";
import { applyLandShelter, axialToWorld, buildCoastalProfile, combineCoastalWind, vectorToWind } from "./coastalWind";
import type { Wind, CoastalProfile, Vector } from "./coastalWind";
import { GAME_HOUR_REAL_MS, PRESSURE_MODEL_VERSION, getSystemsAt, pressureAnomalyHpa, realToGameHours, synopticWindVector, worldToNm } from "./pressureSystems";
import type { PressureSystem } from "./pressureSystems";

/** 風・風予報の時間刻み（ゲーム内2時間＝実時間20分）。 */
export const WIND_SLOT_MS = 2 * GAME_HOUR_REAL_MS;
const WIND_TIMELINE_MAX_MS = 7 * 24 * 60 * 60 * 1000;
export function getWindSlotIndex(timeMs: number): number {
  return Math.floor(timeMs / WIND_SLOT_MS);
}

export const WIND_MODEL_VERSION = `wind-v3-${PRESSURE_MODEL_VERSION}`;
/** ゲーム内の時計の0時をずらす量（時）。実時間の0時（UTC）がゲーム内の6時になる。 */
export const GAME_CLOCK_OFFSET_HOURS = 6;
/** ゲーム内の時刻（0〜24時）。ゲーム内1日＝実時間4時間。 */
export function getGameHourOfDay(realMs: number): number {
  const hours = realToGameHours(realMs) + GAME_CLOCK_OFFSET_HOURS;
  return ((hours % 24) + 24) % 24;
}

/** 海風・陸風と海図の昼夜は、現実の時刻（日本時間）に合わせる。 */
export const LOCAL_UTC_OFFSET_HOURS = 9;
/** 現実の時刻（日本時間、0〜24時）。 */
export function getLocalHourOfDay(realMs: number): number {
  const hours = realMs / 3_600_000 + LOCAL_UTC_OFFSET_HOURS;
  return ((hours % 24) + 24) % 24;
}

export interface WindSlot {
  modelVersion: string; hexId: string; slotIndex: number; startsAt: number; endsAt: number;
  /** 気圧系の風（陸の影響を入れたあと、海風・陸風を足す前）。 */
  backgroundWind: Wind; coastalWind: Wind; wind: Wind;
  /** 気圧の偏り（hPa、低気圧で負）。 */
  pressureHpa: number;
}
const profiles = new Map<string, CoastalProfile>();
const land = worldMap.terrain.filter(cell => cell.kind === "land");
function requireSea(hexId: string) {
  const hex = hexMap.find(h => h.id === hexId);
  if (!hex || hex.kind !== "sea") throw new Error(`Unknown sea HEX: ${hexId}`);
  return hex;
}
function profileOf(hexId: string) {
  const hex = requireSea(hexId);
  let profile = profiles.get(hexId);
  if (!profile) { profile = buildCoastalProfile(hex, land); profiles.set(hexId, profile); }
  return { hex, profile };
}
function slotOf(timeMs: number) {
  if (!Number.isFinite(timeMs) || Math.abs(timeMs) > 8.64e15) throw new Error("Invalid time");
  const slotIndex = getWindSlotIndex(timeMs);
  const startsAt = slotIndex * WIND_SLOT_MS, endsAt = startsAt + WIND_SLOT_MS;
  return { slotIndex, startsAt, endsAt, middle: (startsAt + endsAt) / 2 };
}

/** 与えられた気圧系で、あるマス・ある時刻の風を計算する（実況と予報で共通）。 */
export function computeHexWind(hexId: string, middleRealMs: number, systems: readonly PressureSystem[]) {
  const { hex, profile } = profileOf(hexId);
  const point = worldToNm(axialToWorld(hex));
  const synoptic = applyLandShelter(synopticWindVector(systems, realToGameHours(middleRealMs), point), profile);
  const backgroundWind = vectorToWind(synoptic);
  return { backgroundWind, pressureHpa: pressureAnomalyHpa(systems, point),
    ...combineCoastalWind(backgroundWind, profile, getLocalHourOfDay(middleRealMs)) };
}

/** 海図の任意の点の風（気圧系だけ。流れる線の表示用）。point は海図座標。 */
export function getSynopticWindAtPoint(point: Vector, systems: readonly PressureSystem[], realMs: number): Vector {
  return synopticWindVector(systems, realToGameHours(realMs), worldToNm(point));
}

/** @deprecated 互換のため残す。気圧系の風（海風・陸風を足す前）。 */
export function generateBackgroundWind(hexId: string, slotIndex: number): Wind {
  if (!Number.isSafeInteger(slotIndex)) throw new Error("Invalid slot index");
  const middle = slotIndex * WIND_SLOT_MS + WIND_SLOT_MS / 2;
  return computeHexWind(hexId, middle, getSystemsAt(realToGameHours(middle))).backgroundWind;
}

export function getWindAt(hexId: string, timeMs: number): WindSlot {
  requireSea(hexId);
  const { slotIndex, startsAt, endsAt, middle } = slotOf(timeMs);
  return { modelVersion: WIND_MODEL_VERSION, hexId, slotIndex, startsAt, endsAt,
    ...computeHexWind(hexId, middle, getSystemsAt(realToGameHours(middle))) };
}
// Returns complete slots intersecting [fromMs,toMs).
export function getWindTimeline(hexId: string, fromMs: number, toMs: number = fromMs + WIND_TIMELINE_MAX_MS): WindSlot[] {
  requireSea(hexId);
  if (![fromMs, toMs].every(Number.isFinite) || Math.max(Math.abs(fromMs), Math.abs(toMs)) > 8.64e15 || toMs <= fromMs || toMs - fromMs > WIND_TIMELINE_MAX_MS) throw new Error("Invalid timeline range");
  const result: WindSlot[] = [];
  for (let time = getWindSlotIndex(fromMs) * WIND_SLOT_MS; time < toMs; time += WIND_SLOT_MS) result.push(getWindAt(hexId, time));
  return result;
}
