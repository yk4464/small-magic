// Checks the calm rival: for half a minute of a round with you standing still, he must move about and never hurt you.
//   node tools/calm-check.mjs
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const p = await b.newPage({ viewport: { width: 480, height: 300 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
  await p.goto('http://127.0.0.1:5550/?capture&nopad&calm');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  console.log(await p.evaluate(() => {
    const L = window.lab, D = L.duel, at = D.foe.feet.clone(); let moved = 0, thrown = 0;
    for (let i = 0; i < 30 * 60; i++) { const was = D.foe.feet.clone(); L.step(1 / 60, 1); moved += D.foe.feet.distanceTo(was); thrown = Math.max(thrown, D.bolts.length); }
    return `calm ${D.mind.calm}: after 30 s you have ${D.you.hp} of 100; he walked ${moved.toFixed(0)} m and is ${D.foe.feet.distanceTo(at).toFixed(1)} m from where he began; most fire in the air at once: ${thrown}`;
  }));
} finally { await b.close(); }
