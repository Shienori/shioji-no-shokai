// 到着時刻の書き方（ui/presenters/arrivalTime.ts）
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { formatClockTime, formatArrivalWithRemaining } = await server.ssrLoadModule('/src/ui/presenters/arrivalTime.ts');
  // 日本時間の年月日時分秒（端末の時刻帯によらず同じ結果になることを確かめる）
  const jst = (y, mo, d, h, mi = 0, sec = 0) => Date.UTC(y, mo, d, h - 9, mi, sec);
  const now = jst(2026, 11, 11, 20, 45, 30);
  // 今日は時刻だけ。秒は切り上げる（どの画面でも同じ分になる）
  assert.equal(formatClockTime(jst(2026, 11, 11, 22, 5, 1), now), '22:06');
  assert.equal(formatClockTime(jst(2026, 11, 11, 22, 5, 0), now), '22:05');
  assert.equal(formatClockTime(jst(2026, 11, 12, 1, 0), now), '明日 01:00');
  assert.equal(formatClockTime(jst(2026, 11, 13, 1, 0), now), '12/13（日）01:00');
  // 残り時間は切り上げた到着時刻までの分
  assert.equal(formatArrivalWithRemaining(jst(2026, 11, 11, 22, 5, 1), now), '22:06ごろ（あと1時間21分）');
  assert.equal(formatArrivalWithRemaining(jst(2026, 11, 11, 20, 0), now), '20:00ごろ');
  // 日本時間の0時をまたぐ（UTCでは同じ日でも日本時間では翌日）
  assert.equal(formatClockTime(jst(2026, 11, 12, 8, 30), jst(2026, 11, 11, 23, 0)), '明日 08:30');
  const { formatDateTime } = await server.ssrLoadModule('/src/domain/time/time.ts');
  assert.equal(formatDateTime(jst(2026, 11, 12, 17, 0)), '2026/12/12（土）17:00');
  assert.equal(formatDateTime(Date.UTC(2026, 11, 31, 15, 0)), '2027/01/01（金）00:00');
  console.log('arrival time format assertions passed');
} finally {
  await server.close();
}
