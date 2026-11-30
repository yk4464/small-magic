// Stills of the wall of stone (to shots/): coming up, standing, struck, knocked down, and going back into the ground;
// from behind your own wizard, and from a little way off to one side.
//   node tools/wall-look.mjs [rise|stand|struck|broken|down]
// Runs dist/ as served at http://127.0.0.1:5550/, headless and muted, with the clock stepped by hand.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots', { recursive: true });
const only = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
const open = async () => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 400)));
  p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
  await p.goto('http://127.0.0.1:5550/?capture&nopad&asleep');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  await p.evaluate(() => {
    const L = window.lab, D = L.duel;
    L.step(1 / 60, 120);
    // (the rival ten metres off, and the view's middle on the ground a little short of him)
    const y = D.you.feet, f = D.foe.feet, dx = f.x - y.x, dz = f.z - y.z, l = Math.hypot(dx, dz);
    f.set(y.x + dx / l * 11, 0, y.z + dz / l * 11); f.y = L.world.ground(f.x, f.z);
    L.walker.pitch = 0.2; L.step(1 / 60, 10);
    // (from one side, a little above: the whole wall and both wizards)
    window.aside = (far = 7.5, up = 2.4, along = 5) => { const mx = y.x + dx / l * along, mz = y.z + dz / l * along; L.view([mx - dz / l * far + dx / l * -3, y.y + up, mz + dx / l * far + dz / l * -3], [mx, y.y + 1.1, mz]); };
  });
  return p;
};
const steps = (p, n) => p.evaluate((n) => window.lab.step(1 / 60, n), n);
const shot = (p, name) => p.screenshot({ path: `shots/wall-${name}.jpg`, quality: 90 });
try {
  if (!only || only === 'rise') {
    for (const view of ['own', 'side']) {
      const p = await open();
      await p.evaluate(() => { window.lab.duel.press('wall', true); window.lab.step(1 / 60, 1); });
      if (view === 'side') await p.evaluate(() => window.aside());
      let at = 1;
      for (const f of [3, 6, 9, 13, 18, 26, 40]) { await steps(p, f - at); at = f; await shot(p, `rise-${view}-${String(f).padStart(2, '0')}`); }
      await p.close();
    }
  }
  if (!only || only === 'stand') {
    const p = await open();
    await p.evaluate(() => { window.lab.duel.press('wall', true); window.lab.step(1 / 60, 90); });
    await shot(p, 'stand-own');
    await p.evaluate(() => window.aside(5, 1.7, 5)); await steps(p, 2); await shot(p, 'stand-near');
    await p.evaluate(() => window.aside(11, 3.5, 5)); await steps(p, 2); await shot(p, 'stand-far');
    await p.close();
  }
  if (!only || only === 'struck') {
    const p = await open();
    // (the rival throws a full fire at you, with your wall between)
    await p.evaluate(() => { const L = window.lab, D = L.duel; D.press('wall', true); L.step(1 / 60, 60); window.aside(6, 2, 5); D.foe.wants.at.copy(D.you.chest); D.foe.hold = 1.4; D.foe.wants.bolt = false; });
    let at = 0;
    for (const f of [12, 16, 20, 26, 40]) { await steps(p, f - at); at = f; await shot(p, `struck-${String(f).padStart(2, '0')}`); }
    console.log('after one full fire:', JSON.stringify(await p.evaluate(() => { const D = window.lab.duel; return { wall: D.walls.list.filter((w) => w.on).map((w) => [w.state, w.hp]), you: D.you.hp }; })));
    await p.close();
  }
  if (!only || only === 'broken') {
    const p = await open();
    await p.evaluate(() => { const L = window.lab, D = L.duel; D.press('wall', true); L.step(1 / 60, 60); window.aside(6, 2, 5); D.foe.wants.at.copy(D.you.chest); D.foe.hold = 1.4; D.foe.wants.bolt = false; L.step(1 / 60, 60); D.foe.wait.bolt = 0; D.foe.wants.at.copy(D.you.chest); D.foe.hold = 1.4; D.foe.wants.bolt = false; });
    let at = 0;
    for (const f of [14, 18, 24, 32, 44, 60]) { await steps(p, f - at); at = f; await shot(p, `broken-${String(f).padStart(2, '0')}`); }
    console.log('after two:', JSON.stringify(await p.evaluate(() => { const D = window.lab.duel; return { wall: D.walls.list.filter((w) => w.on).map((w) => [w.state, w.hp]), you: D.you.hp }; })));
    await p.close();
  }
  if (!only || only === 'down') {
    const p = await open();
    await p.evaluate(() => { const L = window.lab, D = L.duel; D.press('wall', true); L.step(1 / 60, 60); window.aside(6, 2, 5); L.step(1 / 60, Math.round(60 * (D.rules.wall.lasts - 1)) - 2); });
    let at = 0;
    for (const f of [6, 14, 22, 32, 46]) { await steps(p, f - at); at = f; await shot(p, `down-${String(f).padStart(2, '0')}`); }
    await p.close();
  }
} finally { await b.close(); }
