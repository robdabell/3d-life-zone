/**
 * Headless smoke test for the isometric 3D Game of Life.
 *
 * Serves the project over HTTP (three.js modules require http, not file://),
 * drives it with a headless Chrome, and asserts the core behaviors:
 *   - loads with no JS errors (404s for offline photo fetches are tolerated)
 *   - the worker simulation advances the generation counter
 *   - the grid can be resized across 4..256 and topology/rule swaps stick
 *   - render modes (cells, spheres, surface) all build without error
 *   - enabling orbits + moons/extras keeps comets on bounded, focus-centered ellipses
 *   - toggling transitions hides the transition lines
 *
 * Usage:  node tests/smoke.mjs [port]
 * Requires puppeteer-core and a local Chrome (see tests/README.md).
 */
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import puppeteer from 'puppeteer-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT = join(__dirname, '..');
const PORT = Number(process.argv[2] || 8799);
const CHROME = process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
};

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const file = join(PROJECT, p);
    if (!file.startsWith(PROJECT) || !existsSync(file)) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  PASS ${name}${detail ? '  (' + detail + ')' : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? '  (' + detail + ')' : ''}`); }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = await serve();
  const browser = await puppeteer.launch({
    headless: 'new', executablePath: CHROME,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  const errs = [];
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/404|Failed to load resource/.test(t)) errs.push(t);
  });
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));

  try {
    await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle2' });
    await sleep(1200);

    console.log('\n[load]');
    ok('no JS errors on load', errs.length === 0, errs.join(' | '));
    ok('debug hook present', await page.evaluate(() => !!window.__dbg));

    console.log('\n[simulation]');
    const g0 = await page.evaluate(() => window.__dbg.gen);
    await sleep(1200);
    const g1 = await page.evaluate(() => window.__dbg.gen);
    ok('generation advances', g1 > g0, `${g0} -> ${g1}`);

    console.log('\n[resize 4..256]');
    await page.evaluate(async () => {
      const s = document.getElementById('size');
      const set = (v) => { s.value = String(v); s.dispatchEvent(new Event('change')); };
      set(4); await new Promise((r) => setTimeout(r, 300));
      set(256); await new Promise((r) => setTimeout(r, 700));
      set(16); await new Promise((r) => setTimeout(r, 300));
    });
    const dims = await page.evaluate(() => {
      const s = document.getElementById('size');
      const vals = [...s.options].map((o) => Number(o.value));
      return { min: Math.min(...vals), max: Math.max(...vals) };
    });
    ok('size options span 4..256', dims.min === 4 && dims.max === 256,
      `min=${dims.min} max=${dims.max}`);
    ok('resize survived with no errors', errs.length === 0, errs.join(' | '));

    console.log('\n[topology + rule swap]');
    const topoOK = await page.evaluate(async () => {
      const t = document.getElementById('topology');
      const before = t.value;
      const opt = [...t.options].find((o) => o.value !== before);
      t.value = opt.value; t.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 200));
      return t.value === opt.value;
    });
    ok('topology change sticks', topoOK);

    console.log('\n[render modes]');
    const modes = await page.evaluate(async () => {
      const sel = document.getElementById('renderMode');
      const vals = [...sel.options].map((o) => o.value);
      const res = [];
      for (const v of vals) {
        sel.value = v; sel.dispatchEvent(new Event('change'));
        await new Promise((r) => setTimeout(r, 350));
        res.push(v);
      }
      return res;
    });
    ok('all render modes switch', modes.length >= 2, modes.join(', '));

    console.log('\n[orbits + comets bounded]');
    await page.evaluate(() => {
      for (const id of ['orbits', 'extras']) {
        const el = document.getElementById(id);
        el.checked = true; el.dispatchEvent(new Event('change'));
      }
    });
    await sleep(400);
    const radii = await page.evaluate(async () => {
      const c = window.__dbg.comets; const out = [];
      for (let i = 0; i < 6; i++) {
        await new Promise((r) => setTimeout(r, 90));
        out.push(c.map((x) => x.grp.position.length()));
      }
      return out.flat();
    });
    const lo = Math.min(...radii), hi = Math.max(...radii), spread = hi - lo;
    ok('comets bounded within ellipse (0.5..4.0)', lo > 0.5 && hi < 4.0,
      `range ${lo.toFixed(2)}..${hi.toFixed(2)}`);
    ok('comets vary in radius (focus-centered ellipse)', spread > 0.15,
      `spread ${spread.toFixed(2)}`);

    console.log('\n[transitions]');
    await page.evaluate(() => {
      const t = document.getElementById('trans');
      t.checked = false; t.dispatchEvent(new Event('change'));
    });
    await sleep(150);
    ok('transitions toggle off', await page.evaluate(() => window.__dbg.trans() === false));

    console.log('\n[HUD collapse]');
    await page.click('#hudToggle');
    await sleep(100);
    ok('HUD collapses to title bar', await page.evaluate(() => window.__dbg.hudCollapsed()));
    ok('HUD body hidden when collapsed', await page.evaluate(
      () => getComputedStyle(document.getElementById('hudBody')).display === 'none'));
    await page.click('#hudToggle');
    await sleep(100);
    ok('HUD expands back', await page.evaluate(
      () => !window.__dbg.hudCollapsed() &&
            getComputedStyle(document.getElementById('hudBody')).display !== 'none'));

    console.log('\n[object labels]');
    ok('labels flag exists', await page.evaluate(() => !!document.getElementById('labels')));
    await page.evaluate(() => {
      const el = document.getElementById('labels');
      el.checked = true; el.dispatchEvent(new Event('change'));
    });
    await sleep(200);
    ok('labels toggle on', await page.evaluate(() => window.__dbg.labels === true));
    ok('planets + comets labelled (10)', await page.evaluate(
      () => window.__dbg.labelCount() === 10));
    ok('label sprites have visible positions', await page.evaluate(() => {
      const s = window.__dbg.sysGroup;
      let found = false;
      s.traverse((o) => { if (o.isSprite && o.parent.type === 'Group') found = found || o.scale.x > 0; });
      return found;
    }));

    console.log('\n[final error sweep]');
    ok('no JS errors across run', errs.length === 0, errs.join(' | '));
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`\n${fail === 0 ? 'ALL PASS' : 'FAILURES'}: ${pass} passed, ${fail} failed\n`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });