// Stills of what tells you a spell has landed (the mark round the middle of the view, the number, the life's pale
// part), at moments after each kind of hit, so their look and their timing can be judged without playing:
//   shots/work/hud-<what>.png   a strip of the middle of the view at moments after the hit
//   shots/work/hud-lives.png    the two lives at the same moments after a hit on him, and after one on you
//   node tools/hud-check.mjs [--size 1120x700]
// The other wizard is held still, ten metres off. Runs dist/ as served at http://127.0.0.1:5550/, headless and muted,
// with the clock stepped by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), out = resolve(here, 'shots/work');
const args = process.argv.slice(2), flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const [W, H] = flag('size', '1120x700').split('x').map(Number);
mkdirSync(out, { recursive: true });
const ffmpeg = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300) + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' | ').slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&asleep');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  await page.evaluate(() => {
    const L = window.lab, D = L.duel;
    L.setInput(() => ({ move: { x: 0, y: 0 }, walk: false, sprint: false, strafe: false, jump: false, jumpHeld: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }));
    L.step(1 / 60, 100);
    // (ten metres from him, looking at his chest; `down`: lower, at the ground by his feet)
    window.__near = (down = 0) => { const f = D.foe.feet, y = D.you.feet, dx = y.x - f.x, dz = y.z - f.z, d = Math.hypot(dx, dz); L.teleport(f.x + dx / d * 10, f.z + dz / d * 10, f.x, f.z); L.walker.pitch = Math.atan2(1.66 - 1.15, 10) + 0.05 + down; L.step(1 / 60, 2); };
    // (steps until a life has dropped, at most so long; says how long it took)
    window.__until = (who, most = 4) => { const w = D[who], was = w.hp; let t = 0; while (w.hp >= was - 0.01 && t < most) { L.step(1 / 60, 1); t += 1 / 60; } return t; };
    window.__fresh = () => { D.you.hp = 100; D.foe.hp = 100; for (const w of [D.you, D.foe]) for (const k of Object.keys(w.wait)) w.wait[k] = 0; };
  });
  // a strip: the same part of the view at each of the moments after `from` (seconds)
  async function strip(name, moments, crop) {
    const files = []; let now = 0;
    for (const m of moments) {
      await page.evaluate((n) => window.lab.step(1 / 60, n), Math.max(0, Math.round((m - now) * 60))); now = m;
      const f = resolve(out, `.hud-${files.length}.png`); await page.screenshot({ path: f }); files.push(f);
    }
    const [cw, ch, cx, cy] = crop;
    ffmpeg(...files.flatMap((f) => ['-i', f]), '-filter_complex', files.map((_, i) => `[${i}]crop=${cw}:${ch}:${cx}:${cy}[c${i}]`).join(';') + ';' + files.map((_, i) => `[c${i}]`).join('') + `${cw > W / 2 ? 'vstack' : 'hstack'}=inputs=${files.length}`, resolve(out, `hud-${name}.png`));
    for (const f of files) rmSync(f);
    console.log(`hud-${name}.png: ${moments.map((m) => `${m} s`).join(', ')} after`);
  }
  const mid = [Math.round(W * 0.3), Math.round(H * 0.52), Math.round(W * 0.35), Math.round(H * 0.2)], top = [W, Math.round(H * 0.17), 0, 0];
  const say = (label, v) => console.log(`${label}: ${v}`);

  // fire thrown at once
  await page.evaluate(() => { window.__fresh(); window.__near(); window.lab.duel.press('bolt', true); window.lab.step(1 / 60, 2); window.lab.duel.press('bolt', false); });
  say('fire thrown at once, landed after', (await page.evaluate(() => window.__until('foe'))).toFixed(2) + ' s');
  await strip('fire', [0.03, 0.08, 0.16, 0.34, 0.6, 0.85], mid);
  // fire held to its biggest
  await page.evaluate(() => { window.lab.step(1 / 60, 60); window.__near(); window.lab.duel.press('bolt', true); window.lab.step(1 / 60, 88); window.lab.duel.press('bolt', false); });
  await page.evaluate(() => window.__until('foe'));
  await strip('fire-big', [0.03, 0.08, 0.16, 0.34, 0.6, 0.85], mid);
  // the lives, after that hit on him... (taken again, for the lives only)
  await page.evaluate(() => { window.lab.step(1 / 60, 90); window.__near(); window.lab.duel.press('bolt', true); window.lab.step(1 / 60, 88); window.lab.duel.press('bolt', false); });
  await page.evaluate(() => window.__until('foe'));
  await strip('lives-his', [0.03, 0.2, 0.42, 0.6, 0.9], top);
  // frost, counting up
  await page.evaluate(() => { window.lab.step(1 / 60, 60); window.__fresh(); window.__near(0.1); window.lab.duel.press('frost', true); });
  await page.evaluate(() => window.__until('foe'));
  await strip('frost', [0.1, 0.5, 1.0, 1.6], mid);
  await page.evaluate(() => { window.lab.duel.press('frost', false); window.lab.step(1 / 60, 20); });
  await strip('frost-after', [0.3, 0.6, 0.9], mid);
  // an explosion on him
  await page.evaluate(() => { window.lab.step(1 / 60, 60); window.__fresh(); window.__near(0.1); window.lab.duel.press('blast', true); });
  await page.evaluate(() => window.__until('foe'));
  await strip('blast', [0.03, 0.1, 0.25, 0.5, 0.8], mid);
  // the hit that wins the round
  await page.evaluate(() => { window.lab.step(1 / 60, 420); window.__near(); window.lab.duel.foe.hp = 9; window.lab.duel.press('bolt', true); window.lab.step(1 / 60, 2); window.lab.duel.press('bolt', false); });
  await page.evaluate(() => window.__until('foe'));
  await strip('slain', [0.03, 0.1, 0.22, 0.4, 0.7], mid);
  // and one on you: your own explosion, set where you stand
  await page.evaluate(() => { const L = window.lab; L.step(1 / 60, 400); window.__fresh(); L.walker.pitch = 1.2; L.step(1 / 60, 2); L.duel.press('blast', true); });
  await page.evaluate(() => window.__until('you'));
  await strip('lives-yours', [0.03, 0.2, 0.42, 0.6, 0.9], top);
  if (problems.length) console.log('problems:\n' + [...new Set(problems)].slice(0, 10).join('\n'));
} finally { await browser.close(); }
