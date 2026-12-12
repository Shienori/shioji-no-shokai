// 海図の共通部品：色はテーマの CSS 変数から取り、小さな海図は航路と船のまわりを切り出す
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { HexMap, getRouteViewBox } = await server.ssrLoadModule('/src/ui/map/HexMap.tsx');
  const { getPortHexId } = await server.ssrLoadModule('/src/data/map/hexMap.ts');

  const route = [getPortHexId('port_selene'), 'hex_sea_q0_rm1', 'hex_sea_qm1_rm1', getPortHexId('port_aldera')];
  const html = renderToStaticMarkup(createElement(HexMap, { fit: 'route', routeHexIds: route, currentHexId: 'hex_sea_q0_rm1', ships: [{ name: '潮鳴号', hexId: 'hex_sea_q0_rm1' }] }));
  assert.ok(html.includes('data-chart-ship="潮鳴号"'), '船の印がない');
  assert.ok(html.includes('var(--chart-ocean)') && html.includes('var(--chart-route)'), '海図の色がテーマの変数になっていない');
  assert.ok(!/#D6EBF2|#C7D5AC/i.test(html), '古い明るい海図の色が残っている');
  assert.ok(html.includes('data-chart-frame'), '海図の端の枠がない');
  assert.ok(html.includes('data-terrain="deep_ocean"'), '湾口の外の未踏の外洋がない');
  for (const name of ['セレネ港', 'アルデラ港']) assert.ok(html.includes(name), `${name} の名札がない`);

  const [, , width, height] = getRouteViewBox([{ x: 0, y: 0 }, { x: 10, y: 10 }]).split(' ').map(Number);
  assert.ok(width >= 240 && Math.abs(width / height - 1.4) < 0.01, '小さな海図の切り出しが横長になっていない');
  console.log('PASS chart layers use theme variables and route fit');
} finally {
  await server.close();
}
