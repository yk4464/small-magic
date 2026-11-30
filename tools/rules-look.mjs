// Stills of what the rule sets being tried add to the view (to shots/): the edge of the small ring, from its middle
// and from near it; and a stroke of lightning, from behind your own wizard and from the side, frame by frame.
//   node tools/rules-look.mjs [ring|spark]
// Runs dist/ as served at http://127.0.0.1:5550/, headless and muted, with the clock stepped by hand.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots', { recursive: true });
const only = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
const open = async (set) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
  await p.goto(`http://127.0.0.1:5550/?capture&nopad&asleep&rules=${set}`);
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  await p.evaluate(() => {
    const L = window.lab, D = L.duel;
    L.step(1 / 60, 120);
    window.keys = (y) => () => ({ move: { x: 0, y }, walk: false, sprint: false, strafe: false, jump: false, jumpHeld: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false });
    window.onHim = () => {
      const cam = L.camera, dir = new L.THREE.Vector3(), to = new L.THREE.Vector3(), el = () => { L.step(1 / 600, 1); cam.getWorldDirection(dir); return Math.asin(dir.y); };
      const e0 = el(); L.walker.pitch += 0.05; const sign = Math.sign(el() - e0) || 1; L.walker.pitch -= 0.05;
      for (let k = 0; k < 8; k++) { const e = el(); to.copy(D.foe.chest).sub(cam.position); let turn = Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z); turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2; L.walker.yaw += turn; L.walker.pitch += sign * (Math.asin(to.y / to.length()) - e); }
      L.step(1 / 600, 1);
    };
  });
  return p;
};
try {
  if (!only || only === 'ring') {
    const p = await open('ring');
    await p.screenshot({ path: 'shots/look-ring-start.jpg', quality: 90 });
    // (walked back toward the edge behind you for a while, then turned to face it; and right up to it)
    for (const [name, secs] of [['near', 0.9], ['at', 3]]) {
      await p.evaluate((secs) => { const L = window.lab, s = L.world.start; L.walker.yaw = s.yaw; L.setInput(window.keys(-1)); L.step(1 / 60, Math.round(60 * secs)); L.setInput(window.keys(0)); L.walker.yaw = s.yaw + Math.PI; L.walker.pitch = 0.04; L.step(1 / 60, 40); }, secs);
      await p.screenshot({ path: `shots/look-ring-${name}.jpg`, quality: 90 });
    }
    await p.close();
  }
  if (!only || only === 'spark') {
    const p = await open('spark');
    await p.evaluate(() => { window.onHim(); const D = window.lab.duel; D.press('bolt', true); window.lab.step(1 / 60, 3); D.press('bolt', false); });
    for (const f of [1, 3, 6, 9, 13]) {
      await p.evaluate((n) => window.lab.step(1 / 60, n), f === 1 ? 1 : f - [1, 3, 6, 9, 13][[1, 3, 6, 9, 13].indexOf(f) - 1]);
      await p.screenshot({ path: `shots/look-spark-behind-${f}.jpg`, quality: 90, clip: { x: 320, y: 180, width: 640, height: 360 } });
    }
    // from the side: the whole stroke across the view
    await p.evaluate(() => {
      const L = window.lab, D = L.duel; L.step(1 / 60, 90);
      const y = D.you.feet, f = D.foe.feet, mx = (y.x + f.x) / 2, mz = (y.z + f.z) / 2, dx = f.x - y.x, dz = f.z - y.z, l = Math.hypot(dx, dz);
      // (cast as you see it, then looked at from the side: the aim is the eye's)
      window.onHim(); D.press('bolt', true); L.step(1 / 60, 3); D.press('bolt', false); L.step(1 / 60, 1);
      L.view([mx - dz / l * 15, y.y + 2.2, mz + dx / l * 15], [mx, y.y + 1.3, mz]);
    });
    for (const f of [2, 5, 9]) {
      await p.evaluate((n) => window.lab.step(1 / 60, n), f === 2 ? 1 : f === 5 ? 3 : 4);
      await p.screenshot({ path: `shots/look-spark-side-${f}.jpg`, quality: 90 });
    }
    await p.close();
  }
  // lightning as it is in a fight in the ring: from behind your own wizard with the rival eight metres off, a stroke
  // that strikes him; and one let go into the ground beside him
  if (!only || only === 'near') {
    for (const [name, miss] of [['hit', 0], ['miss', 1]]) {
      const p = await open('duel');
      await p.evaluate((miss) => {
        const L = window.lab, D = L.duel, y = D.you.feet, f = D.foe.feet, dx = f.x - y.x, dz = f.z - y.z, l = Math.hypot(dx, dz);
        f.set(y.x + dx / l * 8, 0, y.z + dz / l * 8); f.y = L.world.ground(f.x, f.z); L.step(1 / 60, 20);
        window.onHim();
        if (miss) { L.walker.yaw += 0.16; L.walker.pitch -= 0.03; L.step(1 / 60, 2); }
        D.press('bolt', true); L.step(1 / 60, 3); D.press('bolt', false);
      }, miss);
      for (const f of [1, 3, 7, 11, 16, 22]) {
        await p.evaluate((n) => window.lab.step(1 / 60, n), f === 1 ? 1 : f - [1, 3, 7, 11, 16, 22][[1, 3, 7, 11, 16, 22].indexOf(f) - 1]);
        await p.screenshot({ path: `shots/look-near-${name}-${f}.jpg`, quality: 90 });
      }
      await p.close();
    }
  }
  // the rival's lightning, striking you: as you see it
  if (!only || only === 'struck') {
    const p = await open('duel');
    await p.evaluate(() => {
      const L = window.lab, D = L.duel, y = D.you.feet, f = D.foe.feet, dx = f.x - y.x, dz = f.z - y.z, l = Math.hypot(dx, dz);
      f.set(y.x + dx / l * 9, 0, y.z + dz / l * 9); f.y = L.world.ground(f.x, f.z); L.step(1 / 60, 20);
      window.onHim(); L.step(1 / 60, 2);
      D.foe.wants.at.copy(D.you.chest); D.foe.hold = 0.05; D.foe.wants.bolt = false; L.step(1 / 60, 1);
    });
    for (const f of [1, 3, 7, 11, 16]) {
      await p.screenshot({ path: `shots/look-struck-${f}.jpg`, quality: 90 });
      await p.evaluate(() => window.lab.step(1 / 60, 3));
    }
    await p.close();
  }
} finally { await b.close(); }
