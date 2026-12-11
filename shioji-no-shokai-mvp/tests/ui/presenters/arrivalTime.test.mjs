// 到着時刻の書き方（ui/presenters/arrivalTime.ts）
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { formatClockTime, formatArrivalWithRemaining } = await server.ssrLoadModule('/src/ui/presenters/arrivalTime.ts');
  const now = new Date(2026, 11, 11, 20, 45, 30).getTime();
  // 今日は時刻だけ。秒は切り上げる（どの画面でも同じ分になる）
  assert.equal(formatClockTime(new Date(2026, 11, 11, 22, 5, 1).getTime(), now), '22:06');
  assert.equal(formatClockTime(new Date(2026, 11, 11, 22, 5, 0).getTime(), now), '22:05');
  assert.equal(formatClockTime(new Date(2026, 11, 12, 1, 0).getTime(), now), '明日 01:00');
  assert.equal(formatClockTime(new Date(2026, 11, 13, 1, 0).getTime(), now), '12/13（日）01:00');
  // 残り時間は切り上げた到着時刻までの分
  assert.equal(formatArrivalWithRemaining(new Date(2026, 11, 11, 22, 5, 1).getTime(), now), '22:06ごろ（あと1時間21分）');
  assert.equal(formatArrivalWithRemaining(new Date(2026, 11, 11, 20, 0).getTime(), now), '20:00ごろ');
  console.log('arrival time format assertions passed');
} finally {
  await server.close();
}
