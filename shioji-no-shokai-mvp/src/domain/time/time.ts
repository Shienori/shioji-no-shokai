import { GAME_TIME_MULTIPLIER } from "../../data/gameConstants";

const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"] as const;

export function advanceOperationTime(lastOperationTime: number, lastRealTime: number, currentRealTime: number): number {
  const realElapsed = Math.max(0, currentRealTime - lastRealTime);
  return lastOperationTime + realElapsed * GAME_TIME_MULTIPLIER;
}

export function ceilTo30Minutes(realTimeMs: number): number {
  const intervalMs = 30 * 60 * 1000;
  return Math.ceil(realTimeMs / intervalMs) * intervalMs;
}

export function ceilTo1Minute(realTimeMs: number): number {
  const intervalMs = 60 * 1000;
  return Math.ceil(realTimeMs / intervalMs) * intervalMs;
}

/** 画面に出す時刻はすべて日本時間（JST、UTC+9・夏時間なし）。端末の時刻帯には左右されない。 */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export interface JstDateParts { year: number; month: number; day: number; weekday: number; hours: number; minutes: number; seconds: number; }

/** 実時間を日本時間の年・月(1〜12)・日・曜日(0=日)・時・分・秒に分ける。 */
export function getJstParts(realTimeMs: number): JstDateParts {
  const date = new Date(realTimeMs + JST_OFFSET_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: date.getUTCDay(),
    hours: date.getUTCHours(), minutes: date.getUTCMinutes(), seconds: date.getUTCSeconds() };
}

/** 日本時間の日付の通し番号（同じ日なら同じ値、翌日なら+1）。 */
export function getJstDayNumber(realTimeMs: number): number {
  return Math.floor((realTimeMs + JST_OFFSET_MS) / (24 * 60 * 60 * 1000));
}

export function formatJstWeekday(weekday: number): string {
  return WEEKDAY_LABELS[weekday];
}

const pad2 = (value: number) => String(value).padStart(2, "0");

/** 「2026/12/12（土）17:00」（日本時間）。 */
export function formatDateTime(realTimeMs: number): string {
  const { year, month, day, weekday, hours, minutes } = getJstParts(realTimeMs);
  return `${year}/${pad2(month)}/${pad2(day)}（${WEEKDAY_LABELS[weekday]}）${pad2(hours)}:${pad2(minutes)}`;
}

export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours <= 0 ? `${minutes}分` : `${hours}時間${minutes}分`;
}
