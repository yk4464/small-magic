// Takes the loading screen's picture: a still of the game itself, the very view the title opens on (the eye behind
// your wizard, his rival down the path), with nothing written over it. Written to public/ui/loading.webp.
// Take it again whenever the meadow, the wizard or the title's view changes, so the picture goes on matching what it
// gives way to.
//   node tools/loading-still.mjs [width]
// Runs dist/ as served at http://127.0.0.1:5550/, headless and muted. Needs ffmpeg (with libwebp) on the path.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots/work', { recursive: true });
const W = Number(process.argv[2] ?? 2560), H = Math.round(W * 9 / 16);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
  await p.goto('http://127.0.0.1:5550/?nopad&nomusic');
  await p.waitForFunction(() => window.lab?.ready && document.querySelector('#lobby button'), null, { timeout: 120000 });
  // (the title has only just come up, so its eye is where it starts from; a few frames for the grass to be standing)
  await p.evaluate(() => { for (const id of ['lobby', 'title', 'duel', 'hint', 'aim', 'grab']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
  await p.waitForTimeout(350);
  await p.screenshot({ path: 'shots/work/loading.png' });
} finally { await b.close(); }
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', 'shots/work/loading.png', '-c:v', 'libwebp', '-quality', '88', '-compression_level', '6', 'public/ui/loading.webp']);
console.log(`public/ui/loading.webp: ${W} x ${H}`);
