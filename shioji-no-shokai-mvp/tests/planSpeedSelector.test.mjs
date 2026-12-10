import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { PlanSpeedSelector } = await server.ssrLoadModule('/src/components/contract/PlanSpeedSelector.tsx');
  let calls = 0;
  // 現行仕様：速力は節約・標準・全速の3択
  const render = changes => renderToStaticMarkup(createElement(PlanSpeedSelector, { economicalSpeedKnots: 5, standardSpeedKnots: 6, maxSpeedKnots: 7, selectedSpeedKnots: 6, onChange: () => { calls++; }, ...changes }));
  const standard = render({});
  assert.ok(standard.includes('節約 · 5ノット'));
  assert.ok(standard.includes('標準 · 6ノット'));
  assert.ok(standard.includes('全速 · 7ノット'));
  assert.match(standard, /aria-pressed="false"[^>]*>節約/);
  assert.match(standard, /aria-pressed="true"[^>]*>標準/);
  assert.match(standard, /aria-pressed="false"[^>]*>全速/);
  assert.equal(standard.includes('type="range"'), false);
  const max = render({ selectedSpeedKnots: 7 });
  assert.match(max, /aria-pressed="false"[^>]*>標準/);
  assert.match(max, /aria-pressed="true"[^>]*>全速/);
  const eco = render({ selectedSpeedKnots: 5 });
  assert.match(eco, /aria-pressed="true"[^>]*>節約/);
  const invalidSelection = render({ selectedSpeedKnots: 6.5 });
  assert.ok(invalidSelection.includes('節約・標準・全速のいずれかを選択'));
  assert.equal(invalidSelection.includes('aria-pressed="true"'), false);
  for (const changes of [{ economicalSpeedKnots: 0 }, { standardSpeedKnots: NaN }, { maxSpeedKnots: Infinity }, { maxSpeedKnots: 7.5 }]) {
    const html = render(changes);
    assert.ok(html.includes('role="alert"'));
    assert.equal(html.includes('<button'), false);
  }
  assert.equal(calls, 0);
  console.log('Three-speed rendering tests passed; click interactions and planning-screen integration not tested.');
} finally { if (server) await server.close(); }
