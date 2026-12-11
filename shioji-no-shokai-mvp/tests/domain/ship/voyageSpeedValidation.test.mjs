import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// 現行仕様：選択できる速力は船の節約・標準・巡航・最大のいずれかに一致する整数のみ。
const server = await createServer({
  root: fileURLToPath(new URL('../../../', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const { isSelectedSpeedWithinLimits } = await server.ssrLoadModule('/src/domain/ship/voyageSpeedValidation.ts');
  const ship = { economicalSpeedKnots: 5, standardSpeedKnots: 6, cruisingSpeedKnots: 6, maxSpeedKnots: 7 };
  const allowed = new Set([5, 6, 7]);
  let checked = 0;
  for (const speed of [-Infinity, -1, 0, 4, 5, 5.5, 6, 6.5, 7, 7.5, 8, NaN, Infinity,
    Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1, undefined, null, '6']) {
    assert.equal(isSelectedSpeedWithinLimits(ship, speed), allowed.has(speed), String(speed));
    checked++;
  }
  // 巡航速力が標準と異なる船では巡航も選択可能
  const other = { economicalSpeedKnots: 8, standardSpeedKnots: 9, cruisingSpeedKnots: 10, maxSpeedKnots: 12 };
  for (const speed of [8, 9, 10, 12]) assert.equal(isSelectedSpeedWithinLimits(other, speed), true);
  for (const speed of [7, 11, 13]) assert.equal(isSelectedSpeedWithinLimits(other, speed), false);
  console.log(`PASS ${checked + 7} discrete speed validation cases`);
} finally {
  await server.close();
}
