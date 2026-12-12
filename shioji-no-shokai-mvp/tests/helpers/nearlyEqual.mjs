import assert from 'node:assert/strict';

/** 深い比較。数は 1e-9 までの差を同じとみなす（燃料などを足す順が違うときの小数の誤差を許す）。 */
export function assertNearlyEqual(actual, expected, path = '') {
  if (typeof actual === 'number' && typeof expected === 'number') {
    assert.ok(Math.abs(actual - expected) <= 1e-9, `${path}: ${actual} != ${expected}`);
    return;
  }
  if (actual === null || expected === null || typeof actual !== 'object' || typeof expected !== 'object') {
    assert.equal(actual, expected, path);
    return;
  }
  assert.equal(Array.isArray(actual), Array.isArray(expected), path);
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), path);
  for (const key of Object.keys(actual)) assertNearlyEqual(actual[key], expected[key], `${path}.${key}`);
}
