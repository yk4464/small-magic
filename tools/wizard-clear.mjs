// Measures how near the staff's shaft comes to the wizard's legs while he pours a spell: standing, and running each
// way, over a second and a half of each. Nearer than about 0.12 m (a thigh's half-width and the shaft's) is through him.
//   node tools/wizard-clear.mjs
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  page.on('pageerror', (e) => console.log('pageerror: ' + e.message.slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&noruin&shot&sandbox');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  console.log(await page.evaluate(() => {
    const L = window.lab, T = L.THREE, me = L.me, s = L.world.start, out = [];
    const P = (b) => b.getWorldPosition(new T.Vector3());
    // nearest two points of two stretches
    const near = (p1, q1, p2, q2) => { const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b; let u = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0, v = Math.min(1, Math.max(0, (b * u + f) / e)); u = Math.min(1, Math.max(0, (b * v - c) / a)); return p1.clone().addScaledVector(d1, u).distanceTo(p2.clone().addScaledVector(d2, v)); };
    for (const [name, x, y, sprint] of [['standing', 0, 0], ['forward', 0, 1], ['back', 0, -1], ['to his left', -1, 0], ['to his right', 1, 0], ['sprinting', 0, 1, true]]) {
      L.teleport(s.x, s.z, s.x - Math.sin(s.yaw) * 10, s.z - Math.cos(s.yaw) * 10);
      L.setInput(() => ({ move: { x, y }, walk: false, sprint: Boolean(sprint), strafe: false, jump: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }));
      L.spells.select(1); L.spells.press(); L.step(1 / 60, 40);
      let least = 9, hand = 0;
      for (let i = 0; i < 90; i++) {
        L.step(1 / 60, 1);
        const g = me.held.group; g.updateWorldMatrix(true, false);
        const top = new T.Vector3(0.008, -0.74, 0).applyMatrix4(g.matrixWorld), foot = new T.Vector3(0.012, -1.25, 0).applyMatrix4(g.matrixWorld);
        for (const side of ['Right', 'Left']) for (const [a, b] of [[`${side}UpLeg`, `${side}Leg`], [`${side}Leg`, `${side}Foot`]]) least = Math.min(least, near(top, foot, P(me.bones[a]), P(me.bones[b])));
        hand = P(me.bones.RightHand).y - me.body.position.y;
      }
      L.spells.release(); L.step(1 / 60, 30);
      out.push(`${name}: nearest ${least.toFixed(2)} m, hand ${hand.toFixed(2)} m up`);
    }
    return out.join('\n');
  }));
} finally { await browser.close(); }
