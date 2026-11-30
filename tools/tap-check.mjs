// Checks that a click made when no spell can be cast is not kept for later: clicked during the count before a round,
// nothing is cast when the round begins; clicked in the round, it is cast at once; and a button still held down as the
// round begins is fire in hand, as it was meant.
//   node tools/tap-check.mjs
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) bad++; };
const open = async () => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => { console.log('pageerror', e.message.slice(0, 300)); bad++; });
  await p.goto('http://127.0.0.1:5550/?capture&nopad&asleep');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  return p;
};
// (how long after the round began the first spell left you, or -1)
const firstCast = `(() => { const L = window.lab, D = L.duel; let at = -1; for (let s = 0; s < 240; s++) { L.step(1 / 60, 1); if (at < 0 && D.game.phase === 'fight' && D.you.wait.bolt > 0) at = D.game.t; } return { at, phase: D.game.phase, hold: D.you.hold }; })()`;
try {
  {
    const p = await open();
    const r = await p.evaluate(`(() => { const L = window.lab, D = L.duel; L.step(1 / 60, 10); const phase = D.game.phase; D.press('bolt', true); D.press('bolt', false); const r = ${firstCast}; return { ...r, was: phase }; })()`);
    check(r.was === 'ready' && r.phase === 'fight' && r.at < 0, `clicked in the count before the round, nothing is cast when it begins (${r.at < 0 ? 'nothing' : `cast ${r.at.toFixed(2)} s in`})`);
    await p.close();
  }
  {
    const p = await open();
    const r = await p.evaluate(`(() => { const L = window.lab, D = L.duel; L.step(1 / 60, 10); for (let i = 0; i < 5; i++) { D.press('bolt', true); D.press('bolt', false); L.step(1 / 60, 6); } return ${firstCast}; })()`);
    check(r.at < 0, `clicked five times in the count, still nothing (${r.at < 0 ? 'nothing' : `cast ${r.at.toFixed(2)} s in`})`);
    await p.close();
  }
  {
    const p = await open();
    const r = await p.evaluate(`(() => { const L = window.lab, D = L.duel; L.step(1 / 60, 150); const phase = D.game.phase; D.press('bolt', true); D.press('bolt', false); L.step(1 / 60, 3); return { phase, wait: D.you.wait.bolt }; })()`);
    check(r.phase === 'fight' && r.wait > 0, 'clicked and let go within one frame in the round, it is cast');
    await p.close();
  }
  {
    const p = await open();
    const r = await p.evaluate(`(() => { const L = window.lab, D = L.duel; L.step(1 / 60, 10); D.press('bolt', true); L.step(1 / 60, 120); return { phase: D.game.phase, hold: D.you.hold }; })()`);
    check(r.phase === 'fight' && r.hold > 0, `the button held down through the count, fire is in hand when the round begins (${r.hold.toFixed(2)} s held)`);
    await p.close();
  }
  console.log(bad ? `${bad} FAILED` : 'all pass');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
