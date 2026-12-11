import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { formatFuelTons: format } = await server.ssrLoadModule('/src/ui/presenters/fuelPresentation.ts');
  let assertions = 0;
  for (const [value, expected] of [
    [0, '0.0t'], [0.001, '0.1t未満'], [0.049, '0.1t未満'],
    [0.05, '0.1t'], [0.1, '0.1t'], [2.34, '2.3t'], [2.36, '2.4t'],
    [null, '算出不可'], [-1, '算出不可'], [NaN, '算出不可'], [Infinity, '算出不可'],
  ]) { assert.equal(format(value), expected); assertions++; }
  console.log(`Fuel tons formatting: ${assertions} assertions passed.`);
} finally { if (server) await server.close(); }
