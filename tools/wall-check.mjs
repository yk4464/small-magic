// Checks the wall of stone (wall.js, and its part in duel.js) against the game's own rival, with the clock stepped by
// hand: that it comes up where it is asked for and has to be waited for after; that it stops fire, lightning and frost
// and is worn down by them; that an explosion knocks it down; that nobody walks through it and that it can be stood
// on; that it goes back down by itself; and that the rival raises his own and is not held up by yours.
//   node tools/wall-check.mjs
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) bad++; };
const open = async (more = '&asleep') => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => { console.log('pageerror', e.message.slice(0, 300)); bad++; });
  await p.goto(`http://127.0.0.1:5550/?capture&nopad${more}`);
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  await p.evaluate(() => {
    const L = window.lab, D = L.duel;
    L.step(1 / 60, 120);
    // (the rival put so far off, straight ahead; the view's middle on him)
    window.rivalAt = (far) => { const y = D.you.feet, f = D.foe.feet, dx = f.x - y.x, dz = f.z - y.z, l = Math.hypot(dx, dz); f.set(y.x + dx / l * far, 0, y.z + dz / l * far); f.y = L.world.ground(f.x, f.z); L.step(1 / 60, 4); };
    window.onHim = () => {
      const cam = L.camera, dir = new L.THREE.Vector3(), to = new L.THREE.Vector3(), el = () => { L.step(1 / 600, 1); cam.getWorldDirection(dir); return Math.asin(dir.y); };
      const e0 = el(); L.walker.pitch += 0.05; const sign = Math.sign(el() - e0) || 1; L.walker.pitch -= 0.05;
      for (let k = 0; k < 8; k++) { const e = el(); to.copy(D.foe.chest).sub(cam.position); let turn = Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z); turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2; L.walker.yaw += turn; L.walker.pitch += sign * (Math.asin(to.y / to.length()) - e); }
      L.step(1 / 600, 1);
    };
    window.keys = (y, more = {}) => () => ({ move: { x: 0, y }, walk: false, sprint: false, strafe: false, jump: false, jumpHeld: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false, ...more });
    window.up = () => D.walls.list.filter((w) => w.on).map((w) => ({ state: w.state, hp: w.hp, solid: w.solid, x: w.x, z: w.z, top: w.top, who: w.who.who }));
    window.wall = () => { D.press('wall', true); L.step(1 / 60, 30); };
  });
  return p;
};
try {
  {
    const p = await open();
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel, U = D.rules.wall;
      window.rivalAt(11); window.onHim();
      D.press('wall', true); L.step(1 / 60, 1);
      const at1 = window.up(), wait = D.you.wait.wall; L.step(1 / 60, 30);
      const w = window.up()[0], far = Math.hypot(w.x - D.you.feet.x, w.z - D.you.feet.z);
      // (asked for again at once: there is none)
      D.press('wall', true); L.step(1 / 60, 10);
      const again = window.up().length;
      // his full fire, at you
      const hp = D.you.hp; D.foe.wants.at.copy(D.you.chest); D.foe.hold = 1.4; D.foe.wants.bolt = false; L.step(1 / 60, 60);
      const afterFire = window.up()[0]?.hp, took = hp - D.you.hp;
      // your lightning, at him
      const his = D.foe.hp; window.onHim(); D.press('bolt', true); L.step(1 / 60, 3); D.press('bolt', false); L.step(1 / 60, 20);
      const afterSpark = window.up()[0]?.hp, hisTook = his - D.foe.hp;
      // walked at for three seconds
      L.walker.pitch = 0.04; L.setInput(window.keys(1)); L.step(1 / 60, 180); L.setInput(window.keys(0));
      const lw = D.walls.list.find((v) => v.on), side = (D.you.feet.x - lw.x) * lw.sin + (D.you.feet.z - lw.z) * lw.cos;
      return { first: at1.length, solidAtOnce: at1[0]?.solid, wait, every: U.every, far, reach: U.reach, solid: w.solid, again, afterFire, took, afterSpark, hisTook, side, heard: D.game.heard.join(',') };
    });
    check(r.first === 1 && r.heard.includes('you wall') && Math.abs(r.far - r.reach) < 0.2, `asked for with the view on a rival 11 m off, it is raised ${r.far.toFixed(1)} m off (as far as it may be: ${r.reach})`);
    check(!r.solidAtOnce && r.solid, 'it stops nothing the instant it is asked for, and does half a second on');
    check(Math.abs(r.wait - r.every) < 0.1 && r.again === 1, `and there is not another for ${r.every} s`);
    check(r.took === 0 && r.afterFire === 24, `his full fire bursts on it: you take ${r.took}, it is left ${r.afterFire} of 60`);
    check(r.hisTook === 0 && r.afterSpark === 16, `your lightning stops at it: he takes ${r.hisTook}, it is left ${r.afterSpark}`);
    check(r.side < -0.5, `walked at for three seconds, you are still on your side of it (${r.side.toFixed(2)} m)`);
    // an explosion under it
    const e = await p.evaluate(() => {
      const L = window.lab, D = L.duel, w = D.walls.list.find((v) => v.on);
      D.you.gather = 0; D.you.circle.set(w.x, L.world.ground(w.x, w.z), w.z); D.you.feet.x -= w.sin * 6; D.you.feet.z -= w.cos * 6; L.walker.feet.copy(D.you.feet);
      L.step(1 / 60, 90);
      const mid = window.up(); L.step(1 / 60, 90);
      return { mid, after: window.up().length };
    });
    check(e.mid.length === 0 || e.mid[0].state === 'breaking', `an explosion set on it knocks it down (${e.mid[0]?.state ?? 'gone'})`);
    check(e.after === 0, 'and then there is nothing of it');
    await p.close();
  }
  {
    // left alone it goes back down; and it can be stood on
    const p = await open();
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel, U = D.rules.wall;
      window.rivalAt(11); window.onHim(); window.wall();
      const w = D.walls.list.find((v) => v.on);
      // (set down on it from above)
      L.walker.feet.set(w.x, w.top + 1.5, w.z); L.walker.grounded = false; L.walker.vel.set(0, 0, 0); L.step(1 / 60, 60);
      const stood = { y: L.walker.feet.y, top: w.top, grounded: L.walker.grounded };
      // (and walked off the end of it)
      L.walker.yaw = w.yaw + Math.PI / 2; L.setInput(window.keys(1)); L.step(1 / 60, 90); L.setInput(window.keys(0));
      const off = { y: L.walker.feet.y, ground: L.world.ground(L.walker.feet.x, L.walker.feet.z), grounded: L.walker.grounded };
      L.step(1 / 60, Math.round(60 * (U.lasts - 4)));
      const late = window.up()[0]?.state; L.step(1 / 60, 150);
      return { stood, off, late, after: window.up().length, lasts: U.lasts };
    });
    check(r.stood.grounded && Math.abs(r.stood.y - r.stood.top) < 0.05, `come down on it, you stand on its top (${(r.stood.y - r.stood.top).toFixed(2)} m off it)`);
    check(r.off.grounded && Math.abs(r.off.y - r.off.ground) < 0.05, 'walked off its end, you are on the ground again');
    check(r.late === 'up' && r.after === 0, `it stands ${r.lasts} s and goes back into the ground`);
    await p.close();
  }
  {
    // frost poured at him through it chills nobody
    const p = await open();
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel;
      window.rivalAt(8); window.onHim(); window.wall();
      const hp = D.foe.hp; D.you.wants.on.copy(D.foe.feet); D.press('frost', true); L.step(1 / 60, 90); D.press('frost', false);
      return { took: hp - D.foe.hp, chilled: D.foe.chilled };
    });
    check(r.took === 0 && !(r.chilled > 0), `frost poured at him with your wall between takes nothing (${r.took.toFixed(1)}) and does not chill him`);
    await p.close();
  }
  {
    // the rival, awake: he raises his own, his fire is stopped by yours, and yours does not hold him up
    const p = await open('&bot=0.7');
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel;
      let raised = 0, shut = 0, most = 0, last = D.foe.feet.clone(), still = 0, stillMost = 0;
      for (let s = 0; s < 60 * 60; s++) {
        if (s % 300 === 0) { D.you.hp = 100; D.foe.hp = 100; window.onHim(); D.press('wall', true); }
        L.step(1 / 60, 1);
        if (D.game.phase !== 'fight') continue;
        if (D.walls.cross(D.foe.chest, D.you.chest)) shut++;
        if (s % 30 === 0) { const moved = last.distanceTo(D.foe.feet); still = moved < 0.15 ? still + 0.5 : 0; stillMost = Math.max(stillMost, still); last.copy(D.foe.feet); }
        most = Math.max(most, D.walls.list.filter((w) => w.on).length);
      }
      raised = D.game.heard.filter((h) => h === 'foe wall').length;
      return { raised, yours: D.game.heard.filter((h) => h === 'you wall').length, shut: shut / 60, most, stillMost, phase: D.game.phase };
    });
    check(r.raised >= 2, `in a minute's fighting the rival raises walls of his own (${r.raised}; you ${r.yours}; at most ${r.most} standing at once)`);
    check(r.stillMost < 2.5, `and is never standing held up for long (${r.stillMost} s at most; a wall was between you ${r.shut.toFixed(0)} s of it)`);
    await p.close();
  }
  console.log(bad ? `${bad} FAILED` : 'all pass');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
