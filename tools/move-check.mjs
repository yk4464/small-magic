// Measures how you move in the duel, with no hands: how high a jump goes held and let go, the second jump in the air,
// and how far a dash goes along the ground and upward.
// With stills of the high ones. The other wizard is held asleep.
//   node tools/move-check.mjs [--size 720x450]
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), out = resolve(here, 'shots/work');
const args = process.argv.slice(2), flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const [W, H] = flag('size', '720x450').split('x').map(Number), files = [];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300) + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' | ').slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&fight');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  const shot = async (label) => { const f = resolve(out, `.move-${files.length}.png`); await page.screenshot({ path: f }); files.push(f); console.log(`  still ${files.length}: ${label}`); };
  await page.evaluate(() => {
    const L = window.lab, D = L.duel;
    D.mind.asleep = true;
    // what the keys say, frame by frame: `plan(f)` gives { x, y, jump, hold, dash } for frame f
    window.__plan = () => ({});
    let f = 0;
    L.setInput(() => { const p = window.__plan(f++) ?? {}; if (p.dash) D.press('dash'); return { move: { x: p.x ?? 0, y: p.y ?? 0 }, walk: false, sprint: false, strafe: false, jump: Boolean(p.jump), jumpHeld: Boolean(p.hold), look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }; });
    // (runs a plan for so long from standing at the start, and says how high and how far it went, and for how long off the ground)
    window.__run = (plan, seconds, stopAt) => {
      const s = L.world.start; L.step(1 / 60, 30);
      L.teleport(s.x + Math.sin(s.yaw) * 4, s.z + Math.cos(s.yaw) * 4, s.x + Math.sin(s.yaw) * 30, s.z + Math.cos(s.yaw) * 30);
      window.__plan = () => ({}); L.step(1 / 60, 150);
      const p0 = L.walker.feet.clone(); let high = 0, air = 0, fall = 0; f = 0; window.__plan = plan;
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        L.step(1 / 60, 1);
        const up = L.walker.feet.y - L.world.ground(L.walker.feet.x, L.walker.feet.z);
        high = Math.max(high, up); if (!L.walker.grounded) air += 1 / 60;
        if (stopAt !== undefined && i === stopAt) break;
      }
      window.__plan = () => ({});
      return `up ${high.toFixed(2)} m, along ${Math.hypot(L.walker.feet.x - p0.x, L.walker.feet.z - p0.z).toFixed(1)} m, ${air.toFixed(2)} s off the ground${fall ? `, floating down at ${fall.toFixed(1)} m/s` : ''}; dashes left ${D.you.dashes}`;
    };
  });
  const run = (name, plan, seconds, stopAt) => page.evaluate(([plan, seconds, stopAt]) => window.__run(new Function('f', plan), seconds, stopAt ?? undefined), [plan, seconds, stopAt ?? null]).then((r) => console.log(`${name}: ${r}`));
  await page.evaluate(() => window.lab.step(1 / 60, 100));
  await run('a jump, held', 'return { jump: f === 0, hold: f < 25 }', 1.5);
  await run('a jump, let go at once', 'return { jump: f === 0 }', 1.5);
  await run('a jump and a second at its top', 'return { jump: f === 0 || f === 22, hold: f < 46 }', 2);
  await run('a running jump', 'return { y: 1, jump: f === 20, hold: f < 45 }', 1.4);
  await run('a dash along the ground', 'return { y: 1, dash: f === 20 }', 1.4);
  await run('a dash, and a jump asked for 0.1 s into it (nothing should come of the jump)', 'return { y: 1, dash: f === 20, jump: f === 26 }', 1.4);
  await run('a dash, and a jump 0.1 s after it ends (a plain jump)', 'return { y: 1, dash: f === 20, jump: f === 56, hold: f >= 56 && f < 85 }', 1.9);
  await run('two dashes asked for, 0.7 s apart (only the first should go)', 'return { y: 1, dash: f === 20 || f === 62 }', 1.4);
  await run('a dash upward, pushing forward', 'return { y: 1, hold: f >= 20 && f < 55, dash: f === 20 }', 0.85, 50);
  await shot('at the top of a dash upward');
  await run('a dash straight up', 'return { hold: f >= 5 && f < 40, dash: f === 5 }', 2.2);
  await run('a jump, a dash in the air, a second jump', 'return { y: 1, jump: f === 0 || f === 60, hold: f < 20 || f >= 60 && f < 85, dash: f === 22 }', 2.6);
  // an explosion under you, and a dash straight up as it goes off: what it takes
  const took = await page.evaluate(() => {
    const L = window.lab, D = L.duel, hp = [];
    for (const up of [false, true]) {
      L.step(1 / 60, 420);
      const y = D.you; y.hp = 100; D.foe.wait.blast = 0; D.mind.asleep = false; D.mind.bolt = 99; D.mind.frost = 99; D.mind.blast = 0;
      let f = 0; window.__plan = () => { const p = { hold: up && f >= 52, dash: up && f === 52 }; f++; return p; };
      L.step(1 / 60, 110); D.mind.asleep = true; window.__plan = () => ({});
      hp.push(`${up ? 'dashing straight up 0.4 s before it goes off' : 'standing in it'}: ${(100 - y.hp).toFixed(0)} taken`);
    }
    return hp.join('; ');
  });
  console.log('an explosion on you:', took);
  if (problems.length) console.log('problems:\n' + [...new Set(problems)].slice(0, 10).join('\n'));
} finally { await browser.close(); }
if (files.length > 1) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `hstack=inputs=${files.length}`, resolve(out, 'move.png')]);
