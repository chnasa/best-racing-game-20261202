// Playtest for CORAL COAST GP (Playwright): serves game/ on localhost,
// loads every shot, drives the real game with real keyboard input, and
// checks the release gates — 0 console/page errors, 0 requests outside
// localhost, a bright non-blank frame, and a finishable race.
//
// Usage: node tests/playtest.mjs

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const require = createRequire('/home/hatch/workspace/tools/playwright/package.json');
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '..', 'game');
const PORT = 8131;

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

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
const external = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
page.on('request', (req) => {
  const u = req.url();
  if (!u.startsWith(`http://localhost:${PORT}`) && !u.startsWith('data:')) external.push(u);
});

// Frame analysis: distinct colours + share of near-black pixels, from the
// live canvas. The Arcade lesson: a frame that is >25% near-black sinks.
async function frameStats() {
  return page.evaluate(() => {
    const src = document.getElementById('game');
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0, 160, 90);
    const d = g.getImageData(0, 0, 160, 90).data;
    const seen = new Set();
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const gg = d[i + 1];
      const b = d[i + 2];
      seen.add(((r >> 4) << 8) | ((gg >> 4) << 4) | (b >> 4));
      if (r < 32 && gg < 32 && b < 32) dark++;
    }
    return { colours: seen.size, darkShare: dark / (160 * 90) };
  });
}

const diag = () => page.evaluate(() => window.__GAME_DIAGNOSTICS__);

// 1. Every shot renders, bright and varied, with the right phase.
const wantPhase = { 1: 'countdown', 2: 'racing', 3: 'racing', 4: 'finished' };
for (const n of [1, 2, 3, 4]) {
  await page.goto(`http://localhost:${PORT}/index.html?shot=${n}&seed=20261203`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  const d = await diag();
  const st = await frameStats();
  check(`shot ${n} phase ${wantPhase[n]}`, d.phase === wantPhase[n], JSON.stringify(d));
  check(`shot ${n} frame varied`, st.colours > 60, `${st.colours} colours`);
  check(`shot ${n} bright (<25% near-black)`, st.darkShare < 0.25, `${(st.darkShare * 100).toFixed(1)}% dark`);
  if (n === 2) check('shot 2 has drift marks', d.marks > 0, `${d.marks} marks`);
  if (n === 2) check('shot 2 player did not beach on the wall', d.barrierHits <= 2, `${d.barrierHits} hits`);
  if (n === 3) check('shot 3 is fast', d.speedKmh > 180, `${d.speedKmh} km/h`);
  if (n === 4) check('shot 4 finished', d.finished === true, JSON.stringify(d));
  if (n === 4) check('shot 4 player did not beach on the wall', d.barrierHits <= 2, `${d.barrierHits} hits`);
}

// 2. Determinism: shot 2 captured twice is byte-identical.
await page.goto(`http://localhost:${PORT}/index.html?shot=2&seed=20261203`, { waitUntil: 'load' });
await page.waitForTimeout(900);
const a = await page.screenshot({ type: 'jpeg', quality: 82 });
await page.goto(`http://localhost:${PORT}/index.html?shot=2&seed=20261203`, { waitUntil: 'load' });
await page.waitForTimeout(900);
const b = await page.screenshot({ type: 'jpeg', quality: 82 });
const ha = createHash('sha256').update(a).digest('hex');
const hb = createHash('sha256').update(b).digest('hex');
check('shot 2 byte-identical across runs', ha === hb, `${ha.slice(0, 12)} vs ${hb.slice(0, 12)}`);

// 3. Interactive: real keyboard drives the race start -> race -> finish.
// A tiny steering controller reads the car's heading vs the road ahead
// from diagnostics and taps Left/Right while holding Up — the inputs are
// real key events, the driving decisions are the bot's.
const normAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
async function driveWithKeys(seconds) {
  await page.keyboard.down('ArrowUp');
  const start = Date.now();
  let steering = null;
  while (Date.now() - start < seconds * 1000) {
    const d = await diag();
    if (d.finished) break;
    const diff = normAngle(d.trackAngle - d.angle);
    const want = diff > 0.12 ? 'ArrowRight' : diff < -0.12 ? 'ArrowLeft' : null;
    if (want !== steering) {
      if (steering) await page.keyboard.up(steering);
      if (want) await page.keyboard.down(want);
      steering = want;
    }
    await page.waitForTimeout(90);
  }
  if (steering) await page.keyboard.up(steering);
  await page.keyboard.up('ArrowUp');
}

await page.goto(`http://localhost:${PORT}/index.html?seed=20261203`, { waitUntil: 'load' });
await page.waitForTimeout(500);
let d0 = await diag();
check('title phase', d0.phase === 'title', d0.phase);
await page.keyboard.press('Enter');
await page.waitForTimeout(4200); // countdown 3.6s + a little
const d1 = await diag();
check('countdown reaches racing', d1.phase === 'racing', d1.phase);
await driveWithKeys(6);
const d2 = await diag();
check('keyboard driving moves the car around the track', d2.progress > 800 && d2.speedKmh > 40, `progress ${d2.progress}, ${d2.speedKmh} km/h, lap ${d2.lap}`);
// Restart is instant.
await page.keyboard.press('KeyR');
await page.waitForTimeout(300);
const d3 = await diag();
check('R restarts to countdown', d3.phase === 'countdown', d3.phase);
// Jump near the finish and drive it home.
await page.evaluate(() => window.__GAME_TEST_HOOKS__.setState('nearFinish'));
await page.waitForTimeout(200);
await driveWithKeys(20);
const d4 = await diag();
check('near-finish drive reaches the results screen', d4.finished === true, JSON.stringify(d4));
await page.keyboard.press('KeyR');
await page.waitForTimeout(300);
check('R restarts from results', (await diag()).phase === 'countdown');

check('0 console/page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
check('0 requests outside localhost', external.length === 0, external.join(', ').slice(0, 300));

await browser.close();
server.close();
console.log(failures.length === 0 ? 'PLAYTEST: ALL PASS' : `PLAYTEST: ${failures.length} FAILURES: ${failures.join(', ')}`);
process.exit(failures.length === 0 ? 0 : 1);
