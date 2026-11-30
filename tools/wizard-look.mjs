// Stills of the wizard, to check him by eye: the whole of him from four sides, and his right hand on the staff from
// near, in a move of his at a time into it.
//   node tools/wizard-look.mjs [--move "standing idle"] [--at 0.5] [--name look] [--views front,right,back,left,hand1,hand2,hand3,hand4,under,over] [--size 900x900]
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const move = flag('move', 'standing idle'), when = Number(flag('at', 0.5)), name = flag('name', 'look'), [W, H] = flag('size', '900x900').split('x').map(Number);
const views = flag('views', 'front,right,back,left,hand1,hand2,hand3,hand4,under,over').split(',');
const out = resolve(here, 'shots/work');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const problems = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/404|GPU stall|no buildings/.test(m.text())) problems.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300) + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' | ').slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&noruin&shot&nostaff&still&first&sandbox');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  const told = await page.evaluate(([move, when]) => {
    const L = window.lab, w = L.wizard;
    if (!w) return 'no wizard';
    w.show(move, when);
    L.step(0, 1);
    return `moves ${w.names.length}; showing ${move} at ${when} s`;
  }, [move, when]);
  console.log(told);
  for (const v of views) {
    await page.evaluate((v) => {
      const L = window.lab, w = L.wizard, T = L.THREE, p = w.body.position, yaw = w.body.rotation.y;
      const side = { front: 0, right: -Math.PI / 2, back: Math.PI, left: Math.PI / 2 }[v];
      if (side !== undefined) { const a = yaw + side; L.view([p.x + Math.sin(a) * 3.4, p.y + 1.25, p.z + Math.cos(a) * 3.4], [p.x, p.y + 0.95, p.z]); }
      else {
        // (his hand on the staff, from near: hand1..hand4 go round it level, 'under' and 'over' look up and down at it)
        const h = w.bones.RightHandMiddle1.getWorldPosition(new T.Vector3()), n = Number(v.slice(4)) || 0, a = yaw + 0.4 + (n - 1) * Math.PI / 2, lift = v === 'under' ? -0.34 : v === 'over' ? 0.34 : 0.08, out = n ? 0.4 : 0.2;
        L.view([h.x + Math.sin(a) * out, h.y + lift, h.z + Math.cos(a) * out], [h.x, h.y, h.z]);
      }
      L.step(0, 1);
    }, v);
    await page.screenshot({ path: resolve(out, `${name}-${v}.png`) });
  }
  if (problems.length) console.log('problems:\n' + [...new Set(problems)].slice(0, 10).join('\n'));
} finally { await browser.close(); }
