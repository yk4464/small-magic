// Checks the rule sets being tried (duel.js, SETS), each against the game's own rival, asleep, with the clock stepped
// by hand: that the ring is as small as its rules say and its edge is drawn; that fire held too long fades; that a
// tap is lightning where there is lightning, that it takes what it should at once and knocks the fire out of his staff.
//   node tools/rules-check.mjs        stills of the ring's edge and of a stroke go to shots/
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) bad++; };
const open = async (set, more = '') => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => { console.log('pageerror', e.message.slice(0, 300)); bad++; });
  await p.goto(`http://127.0.0.1:5550/?capture&nopad&asleep&rules=${set}${more}`);
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  // (into the round; and a way to put the middle of the view on him)
  await p.evaluate(() => {
    const L = window.lab, D = L.duel;
    L.step(1 / 60, 120);
    window.onHim = () => {
      // (the eye is behind and beside you: it is turned, a few times over, by as much as it is off him)
      const cam = L.camera, dir = new L.THREE.Vector3(), to = new L.THREE.Vector3(), el = () => { L.step(1 / 600, 1); cam.getWorldDirection(dir); return Math.asin(dir.y); };
      const e0 = el(); L.walker.pitch += 0.05; const sign = Math.sign(el() - e0) || 1; L.walker.pitch -= 0.05;
      for (let k = 0; k < 8; k++) {
        const e = el(); to.copy(D.foe.chest).sub(cam.position);
        let turn = Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z); turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
        L.walker.yaw += turn; L.walker.pitch += sign * (Math.asin(to.y / to.length()) - e);
      }
      L.step(1 / 600, 1);
      return D.you.wants.at.distanceTo(D.foe.chest);
    };
  });
  return p;
};
try {
  // as now: fire held stays as big as it gets, and a tap throws a small one
  {
    const p = await open('now');
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel;
      D.press('bolt', true); L.step(1 / 60, 240); const held = D.you.hold; D.press('bolt', false); L.step(1 / 60, 2);
      const big = D.bolts.at(-1)?.big; L.step(1 / 60, 90);
      D.press('bolt', true); L.step(1 / 60, 3); D.press('bolt', false); L.step(1 / 60, 2);
      return { name: D.game.rules, r: D.rules.arena.r, held, big, tap: D.bolts.at(-1)?.big, heard: D.game.heard.join(',') };
    });
    check(r.name === 'As now' && r.r === 26, `as now: named "${r.name}", ring ${r.r} m`);
    check(r.big === 1, `as now: fire held ${r.held.toFixed(1)} s is thrown as big as ${r.big}`);
    check(r.tap === 0 && !/spark/.test(r.heard), `as now: a tap throws a small fire (${r.tap}), no lightning`);
    await p.close();
  }
  // small ring: nobody goes further from the middle than it is wide, and its edge is drawn
  {
    const p = await open('ring');
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel, s = L.world.start, f = [Math.sin(s.yaw), Math.cos(s.yaw)], mid = { x: s.x + f[0] * 11, z: s.z + f[1] * 11 };
      // (walking away from the middle, backward, for long enough to pass the edge twice over)
      L.walker.yaw = s.yaw;
      const keys = (y) => () => ({ move: { x: 0, y }, walk: false, sprint: false, strafe: false, jump: false, jumpHeld: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false });
      L.setInput(keys(-1));
      L.step(1 / 60, 60 * 9);
      L.setInput(keys(0));
      const far = Math.hypot(D.you.feet.x - mid.x, D.you.feet.z - mid.z);
      L.walker.yaw = s.yaw + Math.PI; L.walker.pitch = 0.05; L.step(1 / 60, 30);
      let edge = null; L.scene.traverse((o) => { if (o.material?.fragmentShader?.includes('weave')) edge = o; });
      return { name: D.game.rules, r: D.rules.arena.r, far, shown: Boolean(edge?.visible), points: edge?.geometry.attributes.position?.count ?? 0 };
    });
    check(r.r === 15 && Math.abs(r.far - 15) < 0.3, `small ring: ${r.r} m; walked out for 9 s and stand ${r.far.toFixed(2)} m from the middle`);
    check(r.shown && r.points > 100, `small ring: its edge is drawn (${r.points} points)`);
    await p.screenshot({ path: 'shots/rules-ring-at-edge.jpg', quality: 88 });
    await p.evaluate(() => { const L = window.lab, D = L.duel; L.walker.yaw += Math.PI; L.step(1 / 60, 30); void D; });
    await p.screenshot({ path: 'shots/rules-ring-outward.jpg', quality: 88 });
    await p.close();
    const q = await open('ring');
    await q.screenshot({ path: 'shots/rules-ring-start.jpg', quality: 88 });
    await q.close();
  }
  // fading fire: it grows to its biggest, stays so for a moment, and sinks back to a small one
  {
    const p = await open('fade');
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel, F = D.rules.fire, seen = [];
      D.press('bolt', true);
      for (let i = 0; i < 60 * 4; i++) { L.step(1 / 60, 1); if (i % 12 === 11) seen.push([D.you.hold, D.cast.charge]); }
      D.press('bolt', false); L.step(1 / 60, 2);
      return { name: D.game.rules, top: F.free + F.full, peak: F.peak, fade: F.fade, seen, thrown: D.bolts.at(-1)?.big };
    });
    const at = (t) => r.seen.reduce((a, s) => (Math.abs(s[0] - t) < Math.abs(a[0] - t) ? s : a))[1];
    console.log(`      held, how big: ${r.seen.map(([t, c]) => `${t.toFixed(1)}:${c.toFixed(2)}`).join(' ')}`);
    check(at(r.top + r.peak * 0.5) > 0.97, `fading fire: at its biggest ${(r.top + r.peak * 0.5).toFixed(2)} s in (${at(r.top + r.peak * 0.5).toFixed(2)})`);
    check(at(r.top + r.peak + r.fade + 0.3) < 0.02 && r.thrown === 0, `fading fire: held 4 s it is a small fire again (thrown as ${r.thrown})`);
    await p.close();
  }
  // lightning: a tap is a stroke of it, there at once; it takes little, and knocks the fire out of his staff
  {
    const p = await open('spark');
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel, off = window.onHim();
      const hp0 = D.foe.hp;
      // (he is given fire to hold, to see it lost)
      D.press('bolt', true); L.step(1 / 60, 3); D.foe.hold = 0.9; D.press('bolt', false); L.step(1 / 60, 1);
      const after1 = { hp: D.foe.hp, hold: D.foe.hold, wait: D.you.wait.bolt, bolts: D.bolts.length, heard: D.game.heard.slice(-4).join(',') };
      return { name: D.game.rules, off, hp0, after1, dmg: D.rules.spark.damage };
    });
    check(r.off < 0.5, `lightning: the view's middle is on him (${r.off.toFixed(2)} m off)`);
    check(r.after1.hp === r.hp0 - r.dmg && r.after1.bolts === 0, `lightning: a tap took ${r.hp0 - r.after1.hp} from him at once, and threw no fire (${r.after1.heard})`);
    check(r.after1.hold < 0, 'lightning: the fire he held is lost');
    await p.screenshot({ path: 'shots/rules-spark-stroke.jpg', quality: 88 });
    const r2 = await p.evaluate(() => {
      const L = window.lab, D = L.duel;
      L.step(1 / 60, 90);
      // a miss: aimed well over him; and held longer, it is fire as before
      L.walker.pitch -= 0.35; L.step(1 / 60, 1);
      const hp = D.foe.hp;
      D.press('bolt', true); L.step(1 / 60, 3); D.press('bolt', false); L.step(1 / 60, 1);
      const missed = D.foe.hp === hp;
      L.step(1 / 60, 90);
      D.press('bolt', true); L.step(1 / 60, 40); D.press('bolt', false); L.step(1 / 60, 2);
      // his ward stops it
      const fire = D.bolts.length; L.step(1 / 60, 200);
      window.onHim(); D.foe.ward = 0.3; const hp2 = D.foe.hp;
      D.press('bolt', true); L.step(1 / 60, 3); D.foe.ward = 0.3; D.press('bolt', false); L.step(1 / 60, 1);
      return { missed, fire, warded: D.foe.hp === hp2, heard: D.game.heard.slice(-3).join(',') };
    });
    check(r2.missed, 'lightning: aimed over him, it takes nothing');
    check(r2.fire === 1, 'lightning: held longer, the left button throws fire as before');
    check(r2.warded && /blocked/.test(r2.heard), `lightning: his ward stops it (${r2.heard})`);
    await p.close();
    // (and he casts it too: a minute of a round against him awake)
    const q = await b.newPage({ viewport: { width: 640, height: 360 } });
    q.on('pageerror', (e) => { console.log('pageerror', e.message.slice(0, 300)); bad++; });
    await q.goto('http://127.0.0.1:5550/?capture&nopad&rules=spark&bot=0.6');
    await q.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
    const r3 = await q.evaluate(() => { const L = window.lab, D = L.duel; L.step(1 / 60, 60 * 60); const h = D.game.heard; return { sparks: h.filter((x) => x.startsWith('foe spark')).length, on: h.filter((x) => x === 'foe spark on').length, round: D.game.round, won: `${D.game.won.you}-${D.game.won.foe}` }; });
    check(r3.sparks > 0, `lightning: the rival casts it too (${r3.sparks} of the last things heard, ${r3.on} struck; rounds ${r3.won})`);
    await q.close();
  }
  // big blast: set under a rival who only walks, it catches him where the one as now does not; and whoever set it
  // keeps their pace and may grow fire meanwhile
  for (const set of ['now', 'blast']) {
    const p = await open(set, '&calm');
    const r = await p.evaluate(() => {
      const L = window.lab, D = L.duel, B = D.rules.blast;
      D.mind.asleep = false; D.mind.calm = true; L.step(1 / 60, 30);
      const hp = D.foe.hp;
      // (set under his feet, as a press would with the view's middle there)
      D.you.gather = 0; D.you.circle.copy(D.foe.feet); D.you.circle.y = L.world.ground(D.foe.feet.x, D.foe.feet.z);
      D.press('bolt', true); L.step(1 / 60, 30);
      const held = D.you.hold, gathering = D.you.gather >= 0;
      L.step(1 / 60, 70); D.press('bolt', false); L.step(1 / 60, 2);
      return { name: D.game.rules, radius: B.radius, gather: B.gather, took: hp - D.foe.hp, held, gathering };
    });
    if (set === 'now') { check(r.took === 0, `as now: a rival who only walks gets out of an explosion set under him (took ${r.took.toFixed(0)})`); check(r.held < 0, 'as now: no fire is held while one is gathered'); }
    else { check(r.name === 'Big blast' && r.took > 0, `big blast (${r.radius} m, ${r.gather} s): he does not get out by walking (took ${r.took.toFixed(0)})`); check(r.gathering && r.held > 0.3, `big blast: fire is grown while it gathers (held ${r.held.toFixed(2)} s)`); }
    await p.close();
  }
  console.log(bad ? `${bad} FAILED` : 'all pass');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
