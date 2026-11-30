// Stills of the wizards being driven, to check them by eye: your own from behind (running, to the side, in the air,
// throwing a spell, gathering one, pouring one), and the other going through his list as you stand and watch.
//   node tools/wizard-drive.mjs [--name drive] [--size 640x400]
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const name = flag('name', 'drive'), [W, H] = flag('size', '640x400').split('x').map(Number);
const out = resolve(here, 'shots/work');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
const files = [];
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const problems = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/404|GPU stall|no buildings/.test(m.text())) problems.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300) + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' | ').slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&noruin&shot&sandbox');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  const shot = async (label) => { const f = resolve(out, `.${name}-${files.length}.png`); await page.screenshot({ path: f }); files.push(f); console.log(`${files.length}: ${label}`); };
  // what the keys would say, for so long
  const run = (inp, seconds) => page.evaluate(([inp, seconds]) => {
    const L = window.lab;
    let first = true;
    L.setInput(() => { const s = { move: { x: inp.x ?? 0, y: inp.y ?? 0 }, walk: false, sprint: Boolean(inp.sprint), strafe: false, jump: Boolean(inp.jump) && first, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }; first = false; return s; });
    L.step(1 / 60, Math.round(seconds * 60));
  }, [inp, seconds]);
  // --- your own, from behind: turned away from the other wizard, so that he is alone in the picture ---
  await page.evaluate(() => { const L = window.lab, s = L.world.start; L.teleport(s.x, s.z, s.x - Math.sin(s.yaw) * 10, s.z - Math.cos(s.yaw) * 10); L.third = true; });
  await run({}, 0.6); await shot('standing');
  await run({ y: 1 }, 0.9); await shot('running forward');
  await run({ x: -1 }, 0.8); await shot('running to his left');
  await run({ y: -1 }, 0.8); await shot('running back');
  await run({ y: 1, sprint: true }, 0.9); await shot('sprinting');
  await run({ y: 1, jump: true }, 0.3); await shot('in the air');
  await run({}, 1.0);
  await page.evaluate(() => { const L = window.lab; L.spells.select(0); L.spells.press(); L.step(1 / 60, 2); L.spells.release(); L.step(1 / 60, 9); }); await shot('a spell thrown, 0.18 s after');
  await run({}, 1.2);
  await page.evaluate(() => { const L = window.lab; L.spells.select(4); L.spells.press(); L.step(1 / 60, 70); }); await shot('gathering the explosion, 1.2 s in');
  await page.evaluate(() => { const L = window.lab; L.step(1 / 60, 110); L.spells.release(); }); await shot('3 s in: where it has got to');
  await run({}, 3.5);
  await page.evaluate(() => { const L = window.lab; L.spells.select(1); L.spells.press(); L.step(1 / 60, 60); }); await shot('pouring frost, 1 s in');
  await page.evaluate(() => { const L = window.lab; L.spells.release(); });
  await run({ x: 1 }, 0.3);
  await page.evaluate(() => { const L = window.lab; L.spells.select(0); L.spells.press(); L.step(1 / 60, 2); L.spells.release(); L.step(1 / 60, 9); }); await shot('thrown while running to his right');
  // --- the other, going through his list, watched from where you start ---
  await page.evaluate(() => { const L = window.lab, s = L.world.start; L.third = false; L.setInput(null); L.teleport(s.x, s.z, s.x + Math.sin(s.yaw) * 10, s.z + Math.cos(s.yaw) * 10); });
  let was = '';
  for (let k = 0; k < 16 * 6 && files.length < 24; k++) {
    await page.evaluate(() => window.lab.step(1 / 60, 10));
    const doing = await page.evaluate(() => window.lab.drill.doing);
    if (doing !== was) { was = doing; await page.evaluate(() => window.lab.step(1 / 60, 22)); await shot(`the other: ${doing}`); }
  }
  if (problems.length) console.log('problems:\n' + [...new Set(problems)].slice(0, 10).join('\n'));
} finally { await browser.close(); }
// (one sheet of them all, four across)
const rows = Math.ceil(files.length / 4), layout = files.map((_, i) => `${(i % 4) * W}_${Math.floor(i / 4) * H}`).join('|');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `xstack=inputs=${files.length}:layout=${layout}:fill=black`, resolve(out, `${name}.png`)]);
console.log(`${name}.png: ${files.length} stills, ${rows} rows`);
