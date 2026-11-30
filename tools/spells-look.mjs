// Stills of the duel's spells as they are shown (to shots/spells-*.jpg): the row under your life and what is under the
// middle of the view, with everything ready, with several spells gone and coming back, with fire in hand, with an
// explosion gathering, and at the moment one comes back. At the size he plays at (2560 x 1440), cut to the two places.
//   node tools/spells-look.mjs
// Runs dist/ as served at http://127.0.0.1:5550/, headless and muted, with the clock stepped by hand.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
const W = Number(process.argv[2] ?? 2560), H = Math.round(W * 9 / 16), k = W / 2560;
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 400)));
p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
await p.goto('http://127.0.0.1:5550/?capture&nopad&asleep');
await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
const step = (n) => p.evaluate((n) => window.lab.step(1 / 60, n), n);
const press = (what, down = true) => p.evaluate(([what, down]) => window.lab.duel.press(what, down), [what, down]);
const shot = async (name) => {
  await p.screenshot({ path: `shots/spells-${name}-row.jpg`, quality: 92, clip: { x: 0, y: 0, width: Math.round(1180 * k), height: Math.round(400 * k) } });
  await p.screenshot({ path: `shots/spells-${name}-aim.jpg`, quality: 92, clip: { x: Math.round(W / 2 - 420 * k), y: Math.round(H / 2 - 190 * k), width: Math.round(840 * k), height: Math.round(400 * k) } });
  await p.screenshot({ path: `shots/spells-${name}.jpg`, quality: 80 });
};
try {
  await step(130);
  await p.evaluate(() => { window.lab.walker.pitch = 0.12; });
  await step(4);
  await shot('1-ready');
  // a wall, a breath of frost, a dash, a ward and a lightning: and a little after
  await press('wall'); await step(40);
  await press('frost'); await step(70); await press('frost', false); await step(6);
  await press('dash'); await step(34);
  await press('ward'); await step(50); await press('ward', false); await step(4);
  await press('bolt'); await step(2); await press('bolt', false); await step(14);
  await shot('2-gone');
  // fire in hand, grown
  await step(70); await press('bolt'); await step(48);
  await shot('3-fire');
  await press('bolt', false); await step(20);
  // an explosion gathering
  await press('blast'); await step(45);
  await shot('4-gathering');
  await step(50);
  // the moment the wall comes back
  for (let i = 0; i < 900; i++) { const left = await p.evaluate(() => { window.lab.step(1 / 60, 1); return window.lab.duel.you.wait.wall; }); if (left <= 0) break; }
  await step(3);
  await shot('5-back');
} finally { await b.close(); }
