// Opens the game as a player does (not stepped by hand), begins it with a click, and says whether its sound is
// running and which of the duel's recordings it has: for when nothing is heard.
//   node tools/sound-live.mjs
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
try {
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('error', m.text().slice(0, 300)); });
  await p.goto('http://127.0.0.1:5550/?nopad');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  await p.mouse.click(320, 200);
  await p.waitForTimeout(4000);
  console.log(await p.evaluate(async () => {
    const L = window.lab, S = L.sound;
    if (!S) return 'no sound object at all';
    await S.ready;
    return `sound context ${S.ctx.state}, at ${S.ctx.currentTime.toFixed(1)} s; quiet ${S.quiet}; volume ${S.volume}; recordings: ${['hit', 'snap', 'thump', 'slain', 'struck', 'knock', 'boom', 'fireball'].map((n) => `${n} ${S.has(n) ? 'yes' : 'NO'}`).join(', ')}; duel phase ${L.duel.game.phase}`;
  }));
} finally { await b.close(); }
