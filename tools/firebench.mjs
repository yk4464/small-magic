// The fire bench: one patch of meadow kept burning, and a still of it from far off, from mid distance, from near,
// from arm's length and from inside it. Fire has to hold at every one of them; this is where that is judged.
//   node tools/firebench.mjs [--name bench] [--at "x,z"] [--size 1280x720]
// Writes shots/work/<name>-1.png (45 m) to -5.png (inside), and <name>-sheet.jpg with all five.
// Runs dist/ as served at http://127.0.0.1:5495/ (npm run serve), headless and muted, with the clock stepped by hand.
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
const name = flag('name', 'bench'), [cx, cz] = flag('at', '-34,30').split(',').map(Number), [W, H] = flag('size', '1280x720').split('x').map(Number);
const out = resolve(here, 'shots/work');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--enable-unsafe-webgpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) problems.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300)));
  await page.goto('http://127.0.0.1:5495/?capture&nopad&shot');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  // the patch is kept alight: what has burnt is given back something to burn, and lit again
  await page.evaluate(([x, z]) => {
    const L = window.lab, S = L.world.state, F = L.fire.memory;
    window.__feed = () => {
      for (let j = 0; j < S.N; j++) for (let i = 0; i < S.N; i++) { const px = S.x0 + (i + 0.5) * S.cell, pz = S.z0 + (j + 0.5) * S.cell; if (Math.hypot(px - x, pz - z) < 3.4) F.fuel[j * S.N + i] = Math.max(F.fuel[j * S.N + i], 0.8); }
      L.fire.ignite(x, z, 3.4, 1);
    };
    window.__run = (frames) => { for (let f = 0; f < frames; f++) { if (f % 24 === 0) window.__feed(); L.step(1 / 60, 1); } };
    window.__run(300);
  }, [cx, cz]);
  // where each still is taken from: so far from the patch, and looking so much down
  const views = [[45, 0.02], [18, 0.05], [6, 0.1], [2.2, 0.22], [0, 0.12]];
  for (let v = 0; v < views.length; v++) {
    const [d, pitch] = views[v];
    await page.evaluate(([x, z, d, pitch]) => {
      const L = window.lab;
      if (d > 0) L.teleport(x + d * 0.6, z + d * 0.8, x, z); else L.teleport(x - 0.6, z - 0.4, x + 6, z + 3);
      L.follow.pitch = pitch;
      window.__run(40);
    }, [cx, cz, d, pitch]);
    await page.screenshot({ path: resolve(out, `${name}-${v + 1}.png`) });
  }
  console.log(JSON.stringify(await page.evaluate(() => ({ cards: window.lab.flames.count, tongues: window.lab.flames.tongues, burning: window.lab.fire.memory.active.size }))));
  if (problems.length) console.log('problems:\n' + [...new Set(problems)].slice(0, 6).join('\n'));
} finally { await browser.close(); }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', resolve(out, `${name}-%d.png`), '-vf', 'scale=640:-1,tile=3x2', '-frames:v', '1', '-q:v', '3', resolve(out, `${name}-sheet.jpg`)]);
console.log(`shots/work/${name}-sheet.jpg`);
