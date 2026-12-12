import { ceilTo1Minute, formatDuration, formatJstWeekday, getJstDayNumber, getJstParts } from "../../domain/time/time";

/**
 * 到着時刻の書き方を画面全体でそろえる。
 * - 時刻は分の切り上げ（どの画面でも同じ値になる）
 * - 今日なら「22:06」、明日なら「明日 01:00」、それ以外は「12/13（日）01:00」
 * - 受注前は「到着目安」（いま受注したら）、受注後は「到着予定」（受注時に決めた計画）と呼び分ける
 * - 時刻・「今日／明日」の区切りはすべて日本時間（端末の時刻帯によらない）
 */
const pad = (value: number) => String(value).padStart(2, "0");

/** 「22:06」「明日 01:00」「12/13（日）01:00」。 */
export function formatClockTime(realTimeMs: number, nowMs: number): string {
  const target = ceilTo1Minute(realTimeMs);
  const time = getJstParts(target);
  const hhmm = `${pad(time.hours)}:${pad(time.minutes)}`;
  const dayDiff = getJstDayNumber(target) - getJstDayNumber(nowMs);
  if (dayDiff === 0) return hhmm;
  if (dayDiff === 1) return `明日 ${hhmm}`;
  return `${time.month}/${time.day}（${formatJstWeekday(time.weekday)}）${hhmm}`;
}

/** 「22:06ごろ（あと1時間20分）」。過ぎていれば残りを付けない。 */
export function formatArrivalWithRemaining(realTimeMs: number, nowMs: number): string {
  const clock = `${formatClockTime(realTimeMs, nowMs)}ごろ`;
  const remaining = ceilTo1Minute(realTimeMs) - nowMs;
  return remaining > 0 ? `${clock}（あと${formatDuration(remaining + 59_999)}）` : clock;
}
