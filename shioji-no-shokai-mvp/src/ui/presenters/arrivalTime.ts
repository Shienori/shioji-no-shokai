import { ceilTo1Minute, formatDuration } from "../../domain/time/time";

/**
 * 到着時刻の書き方を画面全体でそろえる。
 * - 時刻は分の切り上げ（どの画面でも同じ値になる）
 * - 今日なら「22:06」、明日なら「明日 01:00」、それ以外は「12/13（日）01:00」
 * - 受注前は「到着目安」（いま受注したら）、受注後は「到着予定」（受注時に決めた計画）と呼び分ける
 */
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const pad = (value: number) => String(value).padStart(2, "0");

/** 「22:06」「明日 01:00」「12/13（日）01:00」。 */
export function formatClockTime(realTimeMs: number, nowMs: number): string {
  const time = new Date(ceilTo1Minute(realTimeMs));
  const hhmm = `${pad(time.getHours())}:${pad(time.getMinutes())}`;
  const today = new Date(nowMs);
  if (dayKey(time) === dayKey(today)) return hhmm;
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (dayKey(time) === dayKey(tomorrow)) return `明日 ${hhmm}`;
  return `${time.getMonth() + 1}/${time.getDate()}（${WEEKDAYS[time.getDay()]}）${hhmm}`;
}

/** 「22:06ごろ（あと1時間20分）」。過ぎていれば残りを付けない。 */
export function formatArrivalWithRemaining(realTimeMs: number, nowMs: number): string {
  const clock = `${formatClockTime(realTimeMs, nowMs)}ごろ`;
  const remaining = ceilTo1Minute(realTimeMs) - nowMs;
  return remaining > 0 ? `${clock}（あと${formatDuration(remaining + 59_999)}）` : clock;
}
