// Clean stills of the game for its covers (shots/cover-*.png, 2560 x 1440, nothing drawn over the picture): lightning
// thrown at the rival, seen from low behind your own wizard; the two of them from the side, a wall of stone raised
// and fire in hand; and an explosion gathering under the rival.
//   node tools/cover-stills.mjs [width]
// Runs dist/ as served at http://127.0.0.1:5550/, headless and muted, with the clock stepped by hand.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots', { recursive: true });
const W = Number(process.argv[2] ?? 2560), H = Math.round(W * 9 / 16);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
const open = async () => {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
  await p.goto('http://127.0.0.1:5550/?capture&nopad&asleep&shot&rules=duel');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 120000 });
  await p.evaluate(() => {
    const L = window.lab, D = L.duel;
    for (const id of ['lobby', 'title', 'duel', 'hint', 'aim', 'grab', 'seek', 'spells']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
    document.body.classList.remove('titled', 'blurred');
    D.held = false; L.step(1 / 60, 150);
    // the view turned onto the rival, as rules-look does it
    window.onHim = () => {
      const cam = L.camera, dir = new L.THREE.Vector3(), to = new L.THREE.Vector3(), el = () => { L.step(1 / 600, 1); cam.getWorldDirection(dir); return Math.asin(dir.y); };
      const e0 = el(); L.walker.pitch += 0.05; const sign = Math.sign(el() - e0) || 1; L.walker.pitch -= 0.05;
      for (let k = 0; k < 8; k++) { const e = el(); to.copy(D.foe.chest).sub(cam.position); let turn = Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z); turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2; L.walker.yaw += turn; L.walker.pitch += sign * (Math.asin(to.y / to.length()) - e); }
      L.step(1 / 600, 1);
    };
    // where things are: from you toward him (f), and to your right (r)
    window.lay = () => { const y = D.you.feet, o = D.foe.feet, dx = o.x - y.x, dz = o.z - y.z, l = Math.hypot(dx, dz); return { y, o, f: [dx / l, dz / l], r: [-dz / l, dx / l], l }; };
  });
  return p;
};
try {
  // 1. lightning, from low behind your wizard's right shoulder
  let p = await open();
  for (const [name, frames] of [['a', 2], ['b', 5]]) {
    await p.evaluate((frames) => {
      const L = window.lab, D = L.duel; L.step(1 / 60, 80);
      window.onHim(); D.press('bolt', true); L.step(1 / 60, 3); D.press('bolt', false); L.step(1 / 60, frames);
      const { y, o, f, r } = window.lay();
      L.view([y.x - f[0] * 3.1 + r[0] * 1.7, y.y + 0.95, y.z - f[1] * 3.1 + r[1] * 1.7], [o.x - r[0] * 1.2, o.y + 1.5, o.z - r[1] * 1.2]);
      L.step(1 / 600, 1);
    }, frames);
    await p.screenshot({ path: `shots/cover-lightning-${name}.png` });
    await p.evaluate(() => { window.lab.view(); });
  }
  await p.close();
  // 2. from the side: a wall of stone raised before you, fire held in hand, the rival beyond
  p = await open();
  await p.evaluate(() => {
    const L = window.lab, D = L.duel; L.step(1 / 60, 60);
    window.onHim(); D.press('wall', true); L.step(1 / 60, 2); D.press('wall', false); L.step(1 / 60, 50);
    D.press('bolt', true); L.step(1 / 60, 55);
    const { y, o, f, r, l } = window.lay(), m = [y.x + f[0] * l * 0.42, y.z + f[1] * l * 0.42];
    L.view([y.x - f[0] * 2.4 - r[0] * 4.6, y.y + 1.25, y.z - f[1] * 2.4 - r[1] * 4.6], [m[0], y.y + 1.35, m[1]]);
    L.step(1 / 600, 1);
  });
  await p.screenshot({ path: 'shots/cover-wall-fire.png' });
  await p.close();
  // 3. an explosion gathering under the rival, seen past your wizard
  p = await open();
  await p.evaluate(() => {
    const L = window.lab, D = L.duel; L.step(1 / 60, 60);
    window.onHim(); L.walker.pitch -= 0.11; L.step(1 / 600, 1);
    D.press('blast', true); L.step(1 / 60, 2); D.press('blast', false); L.step(1 / 60, 62);
    const { y, o, f, r } = window.lay();
    L.view([y.x - f[0] * 3.6 + r[0] * 2.3, y.y + 1.7, y.z - f[1] * 3.6 + r[1] * 2.3], [o.x, o.y + 1.2, o.z]);
    L.step(1 / 600, 1);
  });
  await p.screenshot({ path: 'shots/cover-explosion.png' });
  await p.close();
  console.log(`shots/cover-*.png: ${W} x ${H}`);
} finally { await b.close(); }
