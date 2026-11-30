// A strip of stills for each of the wizard's moves named: six moments across it, side by side, so a move can be
// judged without playing it. One file a move: shots/work/strip-<move>.png.
//   node tools/wizard-strip.mjs "standing idle" "standing 1h magic attack 01" ...   (no names: every move)
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..');
const out = resolve(here, 'shots/work');
mkdirSync(out, { recursive: true });
const N = 6, W = 330, H = 400;
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('pageerror: ' + e.message.slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&noruin&shot&nostaff&still&first&sandbox');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  // he is turned to face the sun, and looked at from a little to one side of in front
  const all = await page.evaluate(() => {
    const L = window.lab, w = L.wizard, p = w.body.position, yaw = Math.atan2(-0.5, -0.66);
    w.place(p.x, p.z, yaw);
    const a = yaw + 0.5;
    L.view([p.x + Math.sin(a) * 3.3, p.y + 1.35, p.z + Math.cos(a) * 3.3], [p.x, p.y + 0.95, p.z]);
    return w.names.map((n) => [n, w.seconds(n)]);
  });
  const want = process.argv.slice(2), moves = want.length ? all.filter(([n]) => want.includes(n)) : all;
  for (const [move, seconds] of moves) {
    const files = [];
    for (let k = 0; k < N; k++) {
      await page.evaluate(([move, t]) => { const L = window.lab, w = L.wizard; w.show(move, t); L.step(0, 1); }, [move, (k / (N - 1)) * seconds * 0.97]);
      const f = resolve(out, `.strip-${k}.png`);
      await page.screenshot({ path: f });
      files.push(f);
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `hstack=inputs=${N}`, resolve(out, `strip-${move.replace(/ /g, '-')}.png`)]);
    for (const f of files) rmSync(f);
    console.log(`${move}  ${seconds.toFixed(2)} s`);
  }
} finally { await browser.close(); }
