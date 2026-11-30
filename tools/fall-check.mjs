// Checks a fallen wizard and his staff, from the blow that fells him until the next round, for the rival and for you:
// that he lies facing as he fell however his player looks about after, that his arm is not rolled to stand the staff
// up, and how far the staff turns from one frame to the next (it goes down with his hand: it should not be thrown about).
//   node tools/fall-check.mjs [--stills]
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted. Stills go to shots/fall-*.jpg.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const stills = process.argv.includes('--stills');
if (stills) mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) bad++; };
// (felled by a real blow: left one point of health, and struck: the rival by your lightning, you by his fire)
const FELL = `window.fell = (who) => {
  const L = window.lab, D = L.duel, w = D[who];
  w.hp = 1;
  if (who === 'you') { D.foe.wants.at.copy(D.you.chest); D.foe.hold = 1.4; D.foe.wants.bolt = false; }
  else {
    const cam = L.camera, dir = new L.THREE.Vector3(), to = new L.THREE.Vector3(), el = () => { L.step(1 / 600, 1); cam.getWorldDirection(dir); return Math.asin(dir.y); };
    const e0 = el(); L.walker.pitch += 0.05; const sign = Math.sign(el() - e0) || 1; L.walker.pitch -= 0.05;
    for (let k = 0; k < 8; k++) { const e = el(); to.copy(D.foe.chest).sub(cam.position); let turn = Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z); turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2; L.walker.yaw += turn; L.walker.pitch += sign * (Math.asin(to.y / to.length()) - e); }
    D.press('bolt', true); L.step(1 / 60, 2); D.press('bolt', false);
  }
  for (let s = 0; s < 90 && !w.dead; s++) L.step(1 / 60, 1);
  return w.dead;
};`;
try {
  for (const who of ['foe', 'you']) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    p.on('pageerror', (e) => { console.log('pageerror', e.message.slice(0, 300)); bad++; });
    await p.goto('http://127.0.0.1:5550/?capture&nopad&asleep');
    await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
    await p.evaluate(FELL);
    const R = await p.evaluate((who) => {
      const L = window.lab, D = L.duel, T = L.THREE;
      L.step(1 / 60, 120);
      const w = D[who], g = w.figure.held.group;
      window.fell(who);
      const q = new T.Quaternion(), was = new T.Quaternion(), rows = [];
      g.getWorldQuaternion(was);
      // (while he lies there the view is turned, as a player's is who looks about)
      for (let s = 0; s < 400 && D.game.phase === 'over'; s++) {
        if (who === 'you') L.walker.yaw += 0.2 * Math.sin(s * 0.3);
        L.step(1 / 60, 1);
        if (!w.dead) break;
        g.getWorldQuaternion(q);
        rows.push({ s, turned: q.angleTo(was) * 57.3, roll: w.figure.carry.roll * 57.3, faces: w.figure.body.rotation.y * 57.3 });
        was.copy(q);
      }
      return { rows, clip: w.figure.acts.death.seconds };
    }, who), r = R.rows;
    const fall = Math.max(...r.map((x) => x.turned)), span = (k) => Math.max(...r.map((x) => x[k])) - Math.min(...r.map((x) => x[k]));
    console.log(`${who}: the fall is ${R.clip.toFixed(2)} s long, and he is down ${(r.length / 60).toFixed(2)} s before the next round`);
    if (process.argv.includes('--rows')) console.log(r.filter((x) => x.s % 3 === 0).map((x) => `${x.s}:${x.turned.toFixed(1)}/${x.roll.toFixed(0)}`).join(' '));
    check(span('faces') < 0.01, `${who}: he lies facing as he fell (turned ${span('faces').toFixed(1)} degrees while down)`);
    check(span('roll') < 0.5, `${who}: his arm is not rolled to stand the staff up (${span('roll').toFixed(1)} degrees)`);
    check(fall < 22, `${who}: the staff goes down with his hand, never more than 22 degrees in a frame (${fall.toFixed(1)})`);
    if (stills) {
      const q = await b.newPage({ viewport: { width: 1280, height: 720 } });
      await q.goto('http://127.0.0.1:5550/?capture&nopad&asleep');
      await q.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
      await q.evaluate(FELL); await q.evaluate((who) => { const L = window.lab, D = L.duel; L.step(1 / 60, 120); const w = D[who], f = w.feet; window.fell(who); L.view([f.x + 1.9, f.y + 1.3, f.z + 1.6], [f.x, f.y + 0.4, f.z]); }, who);
      let at = 0;
      for (const f of [20, 45, 70, 100, 125, 132, 136, 140, 144, 148, 156, 165]) { await q.evaluate((n) => window.lab.step(1 / 60, n), f - at); at = f; await q.screenshot({ path: `shots/fall-${who}-${String(f).padStart(3, '0')}.jpg`, quality: 88 }); }
      await q.close();
    }
    await p.close();
  }
  console.log(bad ? `${bad} FAILED` : 'all pass');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
