/*
 * 気圧系（低気圧・高気圧）のモデル。
 *
 * - 海図より大きな低気圧・高気圧が、海図の外も含む広い範囲を西から東へ動く。
 * - 系の発生・進路・強さは「系の番号」から決まる乱数で作るので、いつ計算しても同じになる
 *   （アプリを閉じている間の航海も、あとからまとめて計算できる）。
 * - 時間はすべてゲーム内の時間で考える（航海と同じ6倍速。ゲーム内1日＝実時間4時間）。
 * - 座標は海図の東・北方向の海里（nm）。原点は海のマスの中心のあたり。
 *
 * 予報は同じ系を「位置・時刻・強さを少しずらして」計算する（forecastSystemsAt）。
 * 先の予報ほどずれが大きい。マスごとにバラバラな誤差は使わない。
 */
import { GAME_TIME_MULTIPLIER } from "../../data/gameConstants";
import { HEX_DISTANCE_NM } from "../map/hexMap";
import { hexMap } from "../../data/map/hexMap";
import { axialToWorld } from "./coastalWind";
import type { Vector } from "./coastalWind";

export const PRESSURE_MODEL_VERSION = "pressure-v1";
/** ゲーム内1時間の実時間（6倍速なので10分）。 */
export const GAME_HOUR_REAL_MS = 3_600_000 / GAME_TIME_MULTIPLIER;
export const GAME_DAY_REAL_MS = 24 * GAME_HOUR_REAL_MS;
/** 海図座標1単位（隣のマスまでが√3）あたりの海里。 */
export const NM_PER_WORLD_UNIT = HEX_DISTANCE_NM / Math.sqrt(3);

/** 低気圧が現れる間隔（ゲーム内の時間）。高気圧はその間に入る。 */
const LOW_PERIOD_H = 120;
/** 系が西の端から東の端まで動く距離。 */
const TRACK_HALF_LENGTH_NM = 450;
/** 一番遅い系の速さ（ノット）。いま存在しうる系の番号を数えるのに使う。 */
const MIN_SPEED_KNOTS = 5;
/** いつでも吹いているゆるい西風（偏西風のかわり）。 */
const PREVAILING_MPS = 2;
/** 低気圧で風が中心へ吹き込む角度。 */
const INFLOW_DEG = 20;

export type PressureKind = "low" | "high";
export interface PressureTrack {
  kind: PressureKind;
  index: number;
  /** 海図の中心に一番近づく時刻（ゲーム内の時間、時）。 */
  closestAtH: number;
  /** その時の位置（海里、海図の中心から）。 */
  closestEastNm: number; closestNorthNm: number;
  /** 進む向き（北から時計回り）と速さ（ノット）。 */
  headingDeg: number; speedKnots: number;
  /** 一番強いときの最大風速（m/s）と、その風が吹く半径（海里）。 */
  maxWindMps: number; radiusNm: number;
  /** まれに現れる大きく強い低気圧。 */
  severe: boolean;
}
export interface PressureSystem extends PressureTrack {
  /** いまの位置（海里、海図の中心から）。 */
  eastNm: number; northNm: number;
  /** 発達の度合い（0〜1）。 */
  strength: number;
  /** 中心の気圧の偏り（hPa、低気圧は負）。 */
  centerHpa: number;
}

const seaHexes = hexMap.filter(hex => hex.kind === "sea");
const seaCenters = seaHexes.map(hex => axialToWorld(hex));
/** 海図の中心（海のマスの平均位置、海図座標）。 */
export const MAP_ORIGIN: Vector = {
  east: seaCenters.reduce((sum, point) => sum + point.east, 0) / Math.max(1, seaCenters.length),
  north: seaCenters.reduce((sum, point) => sum + point.north, 0) / Math.max(1, seaCenters.length),
};
export function worldToNm(point: Vector): Vector {
  return { east: (point.east - MAP_ORIGIN.east) * NM_PER_WORLD_UNIT, north: (point.north - MAP_ORIGIN.north) * NM_PER_WORLD_UNIT };
}
export function nmToWorld(point: Vector): Vector {
  return { east: point.east / NM_PER_WORLD_UNIT + MAP_ORIGIN.east, north: point.north / NM_PER_WORLD_UNIT + MAP_ORIGIN.north };
}
export function realToGameHours(realMs: number): number {
  return realMs / GAME_HOUR_REAL_MS;
}

function hash(source: string): number {
  let value = 2166136261;
  for (let i = 0; i < source.length; i++) value = Math.imul(value ^ source.charCodeAt(i), 16777619);
  return ((Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const rand = (...parts: (string | number)[]) => hash(`${PRESSURE_MODEL_VERSION}:${parts.join(":")}`);
const between = (roll: number, min: number, max: number) => min + (max - min) * roll;
/** 標準正規分布に近い値（12個の一様乱数の和）。 */
export function gaussian(...parts: (string | number)[]): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += rand(...parts, "g", i);
  return sum - 6;
}

export function getPressureTrack(kind: PressureKind, index: number): PressureTrack {
  if (!Number.isSafeInteger(index)) throw new RangeError("Invalid pressure system index");
  const r = (name: string) => rand(kind, index, name);
  if (kind === "low") {
    // 約6%は大きく強い低気圧（ゆっくり動き、広い範囲で強風が長く続く）。約12%はやや強い低気圧。
    const roll = r("strong");
    const severe = roll < 0.06, strong = !severe && roll < 0.18;
    return {
      kind, index,
      closestAtH: index * LOW_PERIOD_H + between(r("time"), -12, 12),
      closestEastNm: 0, closestNorthNm: severe ? between(r("offset"), -120, 120) : between(r("offset"), -220, 220),
      headingDeg: between(r("heading"), 60, 105),
      speedKnots: severe ? between(r("speed"), 5, 6.5) : between(r("speed"), 7, 10),
      maxWindMps: severe ? between(r("max"), 21, 25) : strong ? between(r("max"), 15, 18) : between(r("max"), 10, 14),
      radiusNm: severe ? between(r("radius"), 170, 220) : between(r("radius"), 90, 140),
      severe,
    };
  }
  return {
    kind, index,
    closestAtH: (index + 0.5) * LOW_PERIOD_H + between(r("time"), -10, 10),
    closestEastNm: 0, closestNorthNm: between(r("offset"), -160, 160),
    headingDeg: between(r("heading"), 70, 110), speedKnots: between(r("speed"), 6, 8),
    maxWindMps: between(r("max"), 4, 6),
    radiusNm: between(r("radius"), 200, 280),
    severe: false,
  };
}

/** 系の位置と発達の度合い。cross は進路に直角なずれ（海里、予報の誤差に使う）。 */
export function placeSystem(track: PressureTrack, gameHour: number, cross = 0, scale = 1): PressureSystem | null {
  const along = (gameHour - track.closestAtH) * track.speedKnots;
  if (Math.abs(along) > TRACK_HALF_LENGTH_NM) return null;
  const a = track.headingDeg * Math.PI / 180;
  const ue = Math.sin(a), un = Math.cos(a);
  const eastNm = track.closestEastNm + ue * along + un * cross;
  const northNm = track.closestNorthNm + un * along - ue * cross;
  // 現れてすぐと消える前は弱い。真ん中の6割は一番強い。
  const s = (along + TRACK_HALF_LENGTH_NM) / (2 * TRACK_HALF_LENGTH_NM);
  const strength = Math.max(0, Math.min(1, s * 5, (1 - s) * 5)) * scale;
  const centerHpa = (track.kind === "low" ? -1.2 : 1.6) * track.maxWindMps * strength;
  return { ...track, eastNm, northNm, strength, centerHpa };
}

function systemIndexes(kind: PressureKind, gameHour: number): number[] {
  const span = TRACK_HALF_LENGTH_NM / MIN_SPEED_KNOTS + 24;
  const offset = kind === "low" ? 0 : 0.5;
  const from = Math.floor((gameHour - span) / LOW_PERIOD_H - offset) - 1;
  const to = Math.ceil((gameHour + span) / LOW_PERIOD_H - offset) + 1;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** その時刻に存在する系（実況）。 */
export function getSystemsAt(gameHour: number): PressureSystem[] {
  if (!Number.isFinite(gameHour)) throw new RangeError("Invalid time");
  return (["low", "high"] as const).flatMap(kind => systemIndexes(kind, gameHour).flatMap(index => {
    const placed = placeSystem(getPressureTrack(kind, index), gameHour);
    return placed && placed.strength > 0 ? [placed] : [];
  }));
}

/**
 * 予報の系。issuedAtH に発表された予報で targetH を見たときの位置。
 * 先の時刻ほど、到着時刻・進路・強さのずれが大きい（ゲーム内1日先で、時刻±2.5時間・進路±20海里・強さ±15%が1σ）。
 */
export function forecastSystemsAt(gameHour: number, issuedAtH: number): PressureSystem[] {
  if (!Number.isFinite(gameHour) || !Number.isFinite(issuedAtH)) throw new RangeError("Invalid time");
  const lead = Math.max(0, gameHour - issuedAtH) / 24;
  return (["low", "high"] as const).flatMap(kind => systemIndexes(kind, gameHour).flatMap(index => {
    const track = getPressureTrack(kind, index);
    const key = [issuedAtH, kind, index] as const;
    const timeError = gaussian("fc-time", ...key) * 2.5 * lead;
    const crossError = gaussian("fc-cross", ...key) * 20 * lead;
    const strengthError = 1 + gaussian("fc-strength", ...key) * 0.15 * lead;
    const placed = placeSystem(track, gameHour - timeError, crossError, Math.max(0.3, strengthError));
    return placed && placed.strength > 0 ? [placed] : [];
  }));
}

/** 1つの系がつくる風（東・北成分、m/s）。低気圧は反時計回りに吹き込み、高気圧は時計回りに吹き出す。 */
function systemWind(system: PressureSystem, point: Vector): Vector {
  const dx = point.east - system.eastNm, dy = point.north - system.northNm;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return { east: 0, north: 0 };
  const x = d / system.radiusNm;
  const speed = system.maxWindMps * system.strength * x * Math.exp(0.5 * (1 - x * x));
  const rx = dx / d, ry = dy / d;
  const inflow = INFLOW_DEG * Math.PI / 180;
  // 反時計回りの接線 = (-ry, rx)。低気圧は中心へ（-r）、高気圧は外へ（+r）。
  const [tx, ty, sign] = system.kind === "low" ? [-ry, rx, -1] : [ry, -rx, 1];
  return {
    east: speed * (Math.cos(inflow) * tx + Math.sin(inflow) * sign * rx),
    north: speed * (Math.cos(inflow) * ty + Math.sin(inflow) * sign * ry),
  };
}

/** いつでも吹いている弱い風（西寄り。向きがゆっくり揺れる）。 */
function prevailingWind(gameHour: number): Vector {
  const fromDeg = 270 + 35 * Math.sin(2 * Math.PI * gameHour / 53);
  const a = fromDeg * Math.PI / 180;
  return { east: -PREVAILING_MPS * Math.sin(a), north: -PREVAILING_MPS * Math.cos(a) };
}

/** 気圧系がつくる風（陸の影響や海風・陸風を足す前）。point は海里座標。 */
export function synopticWindVector(systems: readonly PressureSystem[], gameHour: number, point: Vector): Vector {
  const result = prevailingWind(gameHour);
  for (const system of systems) {
    const wind = systemWind(system, point);
    result.east += wind.east; result.north += wind.north;
  }
  return result;
}

/** 気圧の偏り（hPa）。天候の判定に使う。 */
export function pressureAnomalyHpa(systems: readonly PressureSystem[], point: Vector): number {
  let total = 0;
  for (const system of systems) {
    const d = Math.hypot(point.east - system.eastNm, point.north - system.northNm);
    total += system.centerHpa * Math.exp(-(d * d) / (2 * (system.radiusNm * 1.2) ** 2));
  }
  return total;
}

export type WeatherKind = "clear" | "cloudy" | "rain" | "storm";
export const WEATHER_LABELS: Record<WeatherKind, string> = { clear: "晴れ", cloudy: "くもり", rain: "雨", storm: "荒れ" };
/** 天候は気圧と風の強さから決める（新しい仕組みは増やさない）。 */
export function classifyWeather(anomalyHpa: number, windMps: number): WeatherKind {
  if (windMps >= 13 || anomalyHpa <= -15) return "storm";
  if (anomalyHpa <= -10) return "rain";
  if (anomalyHpa <= -5) return "cloudy";
  return "clear";
}
