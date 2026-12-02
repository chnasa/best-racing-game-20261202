// Screenshot capture for CORAL COAST GP (Playwright): renders each shot
// from the real game at 1280x720, saves JPEGs into screenshots/, and
// checks the 256 KiB cap on the spot. A second run into a temp dir proves
// the captures are byte-identical.
//
// Usage: node tests/capture-shots.mjs [outDir]

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const require = createRequire('/home/hatch/workspace/tools/playwright/package.json');
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const gameDir = join(repo, 'game');
const outDir = process.argv[2] ? join(repo, process.argv[2]) : join(repo, 'screenshots');
const PORT = 8132;

const SHOTS = [
  { n: 1, name: '1-start.jpg' },
  { n: 2, name: '2-race.jpg' },
  { n: 3, name: '3-boost.jpg' },
  { n: 4, name: '4-finish.jpg' },
];

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = join(gameDir, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!existsSync(path) || !path.startsWith(gameDir)) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(path)] || 'application/octet-stream' });
  res.end(readFileSync(path));
});
await new Promise((r) => server.listen(PORT, r));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

for (const shot of SHOTS) {
  await page.goto(`http://localhost:${PORT}/index.html?shot=${shot.n}&seed=20261203`, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  const diag = await page.evaluate(() => window.__GAME_DIAGNOSTICS__);
  let quality = 82;
  let buf = await page.screenshot({ type: 'jpeg', quality });
  while (buf.length > 262144 && quality > 55) {
    quality -= 8;
    buf = await page.screenshot({ type: 'jpeg', quality });
  }
  const path = join(outDir, shot.name);
  writeFileSync(path, buf);
  const sha = createHash('sha256').update(buf).digest('hex').slice(0, 12);
  console.log(`${shot.name}: ${buf.length} bytes (${(buf.length / 1024).toFixed(1)} KiB, q${quality}) ${buf.length <= 262144 ? 'OK' : 'OVER'} sha ${sha} diag=${JSON.stringify(diag)}`);
}
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
