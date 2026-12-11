import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
// 船の現在位置に内部のHEX名（hex_sea_…）を出さず、近い港の沖として言い表す
let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const { getSeaPositionLabel } = await server.ssrLoadModule('/src/ui/presenters/locationLabel.ts');
  const { hexMap } = await server.ssrLoadModule('/src/data/map/hexMap.ts');
  const { getPortById } = await server.ssrLoadModule('/src/data/ports.ts');
  for (const hex of hexMap) {
    const label = getSeaPositionLabel(hex.id);
    assert.equal(label.includes('hex_'), false, label);
    if (hex.kind === 'port') assert.equal(label, getPortById(hex.portId).name);
    else assert.match(label, /港の沖$/);
  }
} finally {
  if (server) await server.close();
}
