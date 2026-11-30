// How long a round lasts against the rival for a player who only strafes, a second each way, and never fights back:
// three rounds at each skill named. A crude measure of how hard he is, for setting it.
//   node tools/rounds-check.mjs [skill ...]      (no skill: as the game starts)
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  for (const skill of process.argv.length > 2 ? process.argv.slice(2) : ['']) {
    const p = await b.newPage({ viewport: { width: 480, height: 300 } });
    await p.goto('http://127.0.0.1:5550/?capture&nopad' + (skill ? `&bot=${skill}` : ''));
    await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
    console.log(skill ? `skill ${skill}:` : 'as it starts:', await p.evaluate(() => {
      const L = window.lab, D = L.duel, took = [];
      let f = 0; L.setInput(() => ({ move: { x: Math.floor(f++ / 60) % 2 ? 1 : -1, y: 0 }, walk: false, sprint: false, strafe: false, jump: false, jumpHeld: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }));
      let t = 0, began = 0;
      while (took.length < 3 && t < 400) { L.step(1 / 60, 1); t += 1 / 60; if (D.game.phase === 'fight' && !began) began = t; if (D.game.phase === 'over' && began) { took.push((t - began).toFixed(0) + ' s'); began = 0; } if (D.game.phase === 'done') break; }
      return `rounds lasted ${took.join(', ')}`;
    }));
    await p.close();
  }
} finally { await b.close(); }
