// Plays a list of casts in the built page with the clock stepped by hand, and writes down every change of state as
// it goes (which spell is doing what, what has fallen and broken), with stills when asked. For checking that a
// sequence of spells leaves the world as it should: above all the spell of time, wound back and let go.
//   node tools/scene.mjs --at "x,z,fx,fz" --casts "spell,hold s,then wait s;..." [--after 8] [--shots "t,t,..."] [--name scene] [--size 960x540]
// Runs dist/ as served at http://127.0.0.1:5495/ (npm run serve), headless and muted.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const name = flag('name', 'scene'), [W, H] = flag('size', '960x540').split('x').map(Number);
const at = flag('at', '2,41,-10,30').split(',').map(Number), casts = flag('casts', '').split(';').filter(Boolean).map((c) => c.split(',').map(Number));
const after = Number(flag('after', 8)), shots = flag('shots', '').split(',').filter(Boolean).map(Number);
const out = resolve(here, 'shots/work');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--enable-unsafe-webgpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) problems.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300) + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' | ').slice(0, 300)));
  await page.goto('http://127.0.0.1:5495/?capture&nopad');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  await page.evaluate(([x, z, fx, fz, pitch]) => {
    const L = window.lab;
    L.teleport(x, z, fx, fz);
    if (pitch !== null) L.follow.pitch = pitch;
    window.__log = []; window.__t = 0; window.__was = ''; window.__p0 = L.ruin.memory.pos.slice();
    window.__state = () => `time ${L.time.phase} tornado ${L.twister.phase} hole ${L.hole.phase} blast ${L.blast.phase}`;
    window.__say = (why) => window.__log.push(`${window.__t.toFixed(2)}s ${why}: fallen ${L.ruin.fallen} broken ${L.ruin.broken} held ${L.ruin.held} trees down ${L.ruin.treesDown} burning ${L.fire.memory.active.size} entries ${L.time.entries}`);
    window.__run = async (seconds) => {
      for (let f = 0; f < Math.round(seconds * 60); f++) {
        L.step(1 / 60, 1); window.__t += 1 / 60;
        const s = window.__state();
        if (s !== window.__was) { window.__was = s; window.__say(s); }
        await new Promise((r) => setTimeout(r, 2));
      }
    };
  }, [...at, flag('pitch') ? Number(flag('pitch')) : null]);
  // the casts, as a list of things to do at times; stills are taken between
  const plan = [];
  let t = 0.5;
  for (const [spell, hold, wait] of casts) { plan.push([t, 'press', spell]); t += hold; plan.push([t, 'release']); t += wait; }
  const end = t + after;
  for (const s of shots) plan.push([s, 'shot']);
  for (let k = 3; k <= after; k += 3) plan.push([t + k, 'say', `${k} s after the last`]);
  plan.sort((a, b) => a[0] - b[0]);
  let now = 0, shot = 0;
  for (const [when, what, arg] of [...plan, [end, 'end']]) {
    if (when > now) { await page.evaluate((s) => window.__run(s), when - now); now = when; }
    if (what === 'press') await page.evaluate((i) => { window.lab.spells.select(i); window.lab.spells.press(); }, arg);
    else if (what === 'release') await page.evaluate(() => window.lab.spells.release());
    else if (what === 'shot') await page.screenshot({ path: resolve(out, `${name}-${++shot}.png`) });
    else if (what === 'say') await page.evaluate((w) => window.__say(w), arg);
  }
  for (const line of await page.evaluate(() => window.__log)) console.log(line);
  // --what: which pieces are not where they stood at the start, by what they are
  if (args.includes('--what')) console.log(await page.evaluate(() => { const M = window.lab.ruin.memory, p0 = window.__p0, h = {}; let n = 0; for (let k = 0; k < M.count; k++) { if (Math.hypot(M.pos[k * 3] - p0[k * 3], M.pos[k * 3 + 1] - p0[k * 3 + 1], M.pos[k * 3 + 2] - p0[k * 3 + 2]) > 0.15) { n++; const w = M.what(k); h[w] = (h[w] || 0) + 1; } } const cells = {}; for (let k = 0; k < M.count; k++) if (Math.hypot(M.pos[k * 3] - p0[k * 3], M.pos[k * 3 + 1] - p0[k * 3 + 1], M.pos[k * 3 + 2] - p0[k * 3 + 2]) > 0.15) { const c = Math.round(p0[k * 3] / 4) * 4 + ',' + Math.round(-p0[k * 3 + 1] / 4) * 4; cells[c] = (cells[c] || 0) + 1; } return 'where (x,z): ' + Object.entries(cells).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, m]) => m + '@' + c).join(' ') + ' || out of place: ' + n + ' :: ' + Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([w, c]) => c + 'x ' + w).join(' | '); }));
  if (problems.length) console.log('problems:\n' + [...new Set(problems)].slice(0, 10).join('\n'));
} finally { await browser.close(); }
