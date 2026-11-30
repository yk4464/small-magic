// Stills of your own wizard pouring a spell (frost, then growth), standing and running: from behind as you see him,
// from his right side, and from in front. One sheet: shots/work/pour.png.
//   node tools/wizard-pour.mjs [--hand]   (--hand: his hand on the staff from near, not the whole of him)
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), out = resolve(here, 'shots/work'), W = 560, H = 420, files = [];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('pageerror: ' + e.message.slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&noruin&shot&sandbox');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  const hand = process.argv.includes('--hand');
  if (hand) await page.evaluate(() => { window.__hand = true; });
  const shot = async () => { const f = resolve(out, `.pour-${files.length}.png`); await page.screenshot({ path: f }); files.push(f); };
  const view = (side) => page.evaluate((side) => {
    const L = window.lab;
    if (side === null) { L.view(); L.step(0, 1); return; }
    // (--hand: his hand on the staff from near, from the same three sides)
    if (window.__hand) { const h = L.me.bones.RightHandMiddle1.getWorldPosition(new L.THREE.Vector3()), a = L.me.body.rotation.y + side + 0.4; L.view([h.x + Math.sin(a) * 0.42, h.y + 0.1, h.z + Math.cos(a) * 0.42], [h.x, h.y, h.z]); L.step(0, 1); return; }
    const p = L.me.body.position, a = L.me.body.rotation.y + side;
    L.view([p.x + Math.sin(a) * 3.2, p.y + 1.4, p.z + Math.cos(a) * 3.2], [p.x, p.y + 1.0, p.z]); L.step(0, 1);
  }, side);
  for (const [spell, y] of [[1, 0], [3, 0], [1, 1]]) {
    await page.evaluate(([spell, y]) => {
      const L = window.lab, s = L.world.start;
      L.spells.release(); L.setInput(() => ({ move: { x: 0, y: 0 }, walk: false, sprint: false, strafe: false, jump: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }));
      L.step(1 / 60, 90);
      L.teleport(s.x, s.z, s.x - Math.sin(s.yaw) * 10 + spell, s.z - Math.cos(s.yaw) * 10);
      L.setInput(() => ({ move: { x: 0, y }, walk: false, sprint: false, strafe: false, jump: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }));
      L.spells.select(spell); L.spells.press(); L.step(1 / 60, 66);
    }, [spell, y]);
    await view(hand ? Math.PI : null); await shot();
    await view(-Math.PI / 2); await shot();
    await view(0.5); await shot();
  }
} finally { await browser.close(); }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % 3) * W}_${Math.floor(i / 3) * H}`).join('|')}`, resolve(out, 'pour.png')]);
console.log('pour.png: rows are frost standing, growth standing, frost running; columns are from behind, from his right, from in front');
