// Two players in the duel, each in a browser of their own, through Patch's rooms on this PC: checks that they find
// each other, that each sees the other where the other is, that what one throws takes from the other as the other's
// page judges it and both pages agree on it, that a ward's stop is told, that a round ends and the next begins on both,
// and that one leaving is known to the other. With stills from both players' eyes.
//   node tools/duel-net-check.mjs [http://localhost:5551/duel/] [--size 720x450]
// Needs Patch's game host and the stand-in play page running, and the built game copied to the game host's store as
// the site `duel` (tools/rooms-check.mjs says how). Headless and muted; both pages run on their own clocks, as played.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), out = resolve(here, 'shots/work');
const args = process.argv.slice(2), flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5551/duel/', [W, H] = flag('size', '720x450').split('x').map(Number), files = [];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const say = (what, v) => console.log(`${what}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };
try {
  const open = async (at = url) => {
    const p = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
    const problems = [];
    p.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300) + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' | ').slice(0, 300)));
    p.on('console', (m) => { if (m.type() === 'error' && !/404|GPU stall/.test(m.text())) problems.push(m.text().slice(0, 300)); });
    await p.goto(`${at}${at.includes("?") ? "&" : "?"}nopad&dev`);
    await p.waitForFunction(() => document.querySelector('iframe')?.src);
    const f = p.frames().find((x) => x !== p.mainFrame());
    await f.waitForFunction(() => window.lab?.ready, null, { timeout: 120000 });
    return { p, f, problems };
  };
  const [A, B] = await Promise.all([open(), open()]);
  const shot = async (who, label) => { const f = resolve(out, `.net-${files.length}.png`); await who.p.screenshot({ path: f }); files.push(f); console.log(`  still ${files.length}: ${label}`); };
  // what each page says of the duel
  const tell = (x) => x.f.evaluate(() => { const D = window.lab.duel, N = window.lab.net; return { net: N.state.phase, rival: N.state.rival, direct: N.state.direct, phase: D.game.phase, round: D.game.round, won: `${D.game.won.you}-${D.game.won.foe}`, you: { hp: Math.round(D.you.hp), at: [D.you.feet.x, D.you.feet.z].map((v) => +v.toFixed(1)) }, foe: { hp: Math.round(D.foe.hp), at: [D.foe.feet.x, D.foe.feet.z].map((v) => +v.toFixed(1)) }, heard: D.game.heard.slice(-6) }; });
  const until = async (x, fn, ms = 15000) => { try { await x.f.waitForFunction(fn, null, { timeout: ms }); return true; } catch { return false; } };

  say('the title offers, on A', await A.f.evaluate(() => [...document.querySelectorAll('#lobby button')].map((b) => b.textContent).join(' | ')));
  await shot(A, 'A: the title, with the ways in');
  // A makes a duel for a friend; B opens the link
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=friend]').click());
  check('A is waiting in a room', await until(A, () => window.lab.net.state.phase === 'waiting'), await A.f.evaluate(() => window.lab.net.state.code));
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=copy]').click());
  check('the rules a room is made with, unless others are picked: the ring, with lightning', await A.f.evaluate(() => window.lab.net.rules === 'duel' && window.lab.duel.game.rules === 'Ring + lightning' && window.lab.net.state.phase === 'waiting'));
  // (what follows was written for fire that a tap throws: A picks the rules with no lightning in them, before B is in)
  // (the rules are a page of the menu, off its first page: A goes back there for them, and makes the room again)
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=back]').click());
  await until(A, () => window.lab.net.state.phase === 'idle');
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=rules]').click());
  check('the rules in force are marked in the menu: the ring, with lightning', await A.f.evaluate(() => document.querySelector('#lobby button[data-rules].on')?.dataset.rules === 'duel'));
  await A.f.evaluate(() => document.querySelector('#lobby button[data-rules=now]').click());
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=back]').click());
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=friend]').click());
  await until(A, () => window.lab.net.state.phase === 'waiting');
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=copy]').click());
  await sleep(400);
  await shot(A, 'A: waiting for a friend');
  const link = await A.f.evaluate(async () => (await window.lab.net.invite()).link);
  say('the invite link', link);
  const B2 = await open(link);
  await B.p.context().close();
  check('B, opening the link, is in the duel', await until(B2, () => window.lab.net.state.phase === 'playing'));
  check('A is in the duel', await until(A, () => window.lab.net.state.phase === 'playing'));
  // (no hands on either: each is told what its player does)
  for (const x of [A, B2]) await x.f.evaluate(() => {
    const L = window.lab, D = L.duel;
    window.inp = { x: 0, y: 0 };
    L.setInput(() => ({ move: { x: window.inp.x, y: window.inp.y }, walk: false, sprint: false, strafe: false, jump: false, jumpHeld: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false }));
    // (looks at the ground under the other's feet: found by trying, a frame at a time, since the eye is behind and above your own wizard and the ground is not level)
    window.feet = async () => {
      const y = D.you.feet, f = D.foe.feet, far = Math.hypot(f.x - y.x, f.z - y.z), frames = (n) => new Promise((r) => { const go = () => (n-- > 0 ? requestAnimationFrame(go) : r()); go(); });
      L.walker.yaw = Math.atan2(f.x - y.x, f.z - y.z);
      let low = 0.02, high = 1.2;
      for (let k = 0; k < 14; k++) { L.walker.pitch = (low + high) / 2; await frames(2); const on = D.you.wants.on; if (Math.hypot(on.x - y.x, on.z - y.z) > far) low = L.walker.pitch; else high = L.walker.pitch; }
    };
    window.face = (down = 0) => { const y = D.you.feet, f = D.foe.feet, dx = f.x - y.x, dz = f.z - y.z, d = Math.hypot(dx, dz); L.walker.yaw = Math.atan2(dx, dz); L.walker.pitch = Math.atan2(0.5 + (y.y - f.y), d) + 0.05 + down; };
  });
  check('both begin the round', (await until(A, () => window.lab.duel.game.phase === 'fight')) && (await until(B2, () => window.lab.duel.game.phase === 'fight')));
  let a = await tell(A), b = await tell(B2);
  say('A', a); say('B', b);
  check('each has the other as their rival, at the other end', Math.hypot(a.foe.at[0] - b.you.at[0], a.foe.at[1] - b.you.at[1]) < 0.5 && Math.hypot(b.foe.at[0] - a.you.at[0], b.foe.at[1] - a.you.at[1]) < 0.5 && Math.hypot(a.you.at[0] - b.you.at[0], a.you.at[1] - b.you.at[1]) > 10);
  await shot(A, 'A: the round begun'); await shot(B2, 'B: the round begun');

  // A runs to one side for a second and a half: B sees A go
  await A.f.evaluate(() => { window.face(); window.inp.x = 1; });
  await sleep(900);
  const [am, bm] = [await tell(A), await tell(B2)];
  await sleep(600);
  await A.f.evaluate(() => { window.inp.x = 0; });
  await sleep(500);
  a = await tell(A); b = await tell(B2);
  check('B sees A where A is, once A has stopped', Math.hypot(b.foe.at[0] - a.you.at[0], b.foe.at[1] - a.you.at[1]) < 0.3, `${Math.hypot(b.foe.at[0] - a.you.at[0], b.foe.at[1] - a.you.at[1]).toFixed(2)} m apart; while running ${Math.hypot(bm.foe.at[0] - am.you.at[0], bm.foe.at[1] - am.you.at[1]).toFixed(2)} m (asked a moment apart)`);

  // A throws fire at B
  await A.f.evaluate(() => { window.face(); window.lab.duel.press('bolt', true); });
  await sleep(60);
  await A.f.evaluate(() => window.lab.duel.press('bolt', false));
  await sleep(350); await shot(B2, "B: A's fire coming");
  await sleep(1200);
  a = await tell(A); b = await tell(B2);
  check("A's fire took from B, and both pages say the same", b.you.hp < 100 && a.foe.hp === b.you.hp, `B has ${b.you.hp}; A thinks B has ${a.foe.hp}`);
  check('A was told of the hit', a.heard.some((h) => h.startsWith('hit')), a.heard.join(', '));
  check('B felt it', b.heard.some((h) => h.startsWith('struck')), b.heard.join(', '));

  // B wards A's next fire
  await sleep(700);
  const flight = await A.f.evaluate(() => { const D = window.lab.duel; window.face(); D.press('bolt', true); return D.you.feet.distanceTo(D.foe.feet) / D.rules.fire.speed[0]; });
  await sleep(50);
  await A.f.evaluate(() => window.lab.duel.press('bolt', false));
  await sleep(Math.max(0, flight * 1000 - 330));
  await B2.f.evaluate(() => window.lab.duel.press('ward', true));
  await sleep(250); await shot(A, "A: B's ward up, as A sees it");
  await sleep(500);
  await B2.f.evaluate(() => window.lab.duel.press('ward', false));
  await sleep(500);
  const hpWas = b.you.hp;
  a = await tell(A); b = await tell(B2);
  check("B's ward stopped it, and A was told", b.you.hp === hpWas && a.heard.some((h) => h === 'blocked' || h === 'turned'), `B has ${b.you.hp} (had ${hpWas}); A heard ${a.heard.join(', ')}`);
  check("A saw B's ward go up", a.heard.includes('foe ward up') || (await A.f.evaluate(() => window.lab.duel.game.heard.includes('foe ward up'))));

  // B sets an explosion on A; A stands in it
  await sleep(1500);
  await B2.f.evaluate(async () => { await window.feet(); window.lab.duel.press('blast', true); });
  await sleep(700); await shot(A, "A: B's explosion gathering on A");
  await sleep(1400);
  const aWas = a.you.hp;
  a = await tell(A); b = await tell(B2);
  check("B's explosion took from A, and both pages say the same", a.you.hp < aWas && b.foe.hp === a.you.hp, `A has ${a.you.hp} (had ${aWas}); B thinks A has ${b.foe.hp}`);

  // B, nearly gone, is finished by A: the round ends on both, and the next begins on both
  await B2.f.evaluate(() => { window.lab.duel.you.hp = 6; });
  await sleep(300);
  await A.f.evaluate(() => { window.face(); window.lab.duel.press('bolt', true); });
  await sleep(60);
  await A.f.evaluate(() => window.lab.duel.press('bolt', false));
  check('the round ends on both', (await until(A, () => window.lab.duel.game.phase === 'over', 6000)) && (await until(B2, () => window.lab.duel.game.phase === 'over', 6000)));
  a = await tell(A); b = await tell(B2);
  check('A has the round, on both pages', a.won === '1-0' && b.won === '0-1', `A says ${a.won}, B says ${b.won}`);
  await sleep(400); await shot(A, 'A: round won'); await shot(B2, 'B: round lost');
  check('the next round begins on both', (await until(A, () => window.lab.duel.game.phase === 'fight' && window.lab.duel.game.round === 2, 9000)) && (await until(B2, () => window.lab.duel.game.phase === 'fight' && window.lab.duel.game.round === 2, 9000)));
  a = await tell(A); b = await tell(B2);
  check('both are whole again, at their ends', a.you.hp === 100 && b.you.hp === 100 && a.foe.hp === 100 && b.foe.hp === 100 && Math.hypot(a.you.at[0] - b.you.at[0], a.you.at[1] - b.you.at[1]) > 10);

  // A dashes: B sees the gust
  await A.f.evaluate(() => { window.inp.x = 1; });
  await sleep(120);
  await A.f.evaluate(() => window.lab.duel.press('dash'));
  check("B sees A's dash", await until(B2, () => window.lab.duel.foe.dash > 0, 2000));
  await A.f.evaluate(() => { window.inp.x = 0; });
  await sleep(900);
  a = await tell(A); b = await tell(B2);
  check('and A where the dash set A down', Math.hypot(b.foe.at[0] - a.you.at[0], b.foe.at[1] - a.you.at[1]) < 0.4, `${Math.hypot(b.foe.at[0] - a.you.at[0], b.foe.at[1] - a.you.at[1]).toFixed(2)} m apart`);
  // A goes near B and pours frost on B
  await A.f.evaluate(() => { const L = window.lab, D = L.duel, f = D.foe.feet, y = D.you.feet, dx = y.x - f.x, dz = y.z - f.z, d = Math.hypot(dx, dz); L.walker.place(f.x + dx / d * 9, f.z + dz / d * 9, Math.atan2(-dx, -dz)); });
  await sleep(500);
  await A.f.evaluate(async () => { await window.feet(); window.lab.duel.press('frost', true); });
  await sleep(1300); await shot(B2, "B: A's frost on B"); await shot(A, 'A: pouring frost on B');
  await A.f.evaluate(() => window.lab.duel.press('frost', false));
  await sleep(300);
  a = await tell(A); b = await tell(B2);
  check("A's frost wore B down, and both pages say the same", b.you.hp < 100 && Math.abs(a.foe.hp - b.you.hp) <= 1, `B has ${b.you.hp}; A thinks B has ${a.foe.hp}`);
  check('A was told it was biting', await A.f.evaluate(() => window.lab.duel.game.heard.includes('bite on')));
  check('B was chilled', await B2.f.evaluate(() => window.lab.duel.you.chilled > 0));
  // The rules being tried: the room's maker (A) changes them with a key, and the match begins again for both by the
  // new ones; the other player's keys change nothing. Then lightning, across the two pages.
  const rulesOf = (x) => x.f.evaluate(() => { const D = window.lab.duel; return { name: D.game.rules, round: D.game.round, won: `${D.game.won.you}-${D.game.won.foe}`, phase: D.game.phase, hp: [D.you.hp, D.foe.hp], lightning: D.rules.spark.on, maker: window.lab.net.state.maker }; });
  let ra = await rulesOf(A), rb = await rulesOf(B2);
  check('both began by the same rules, and only A made the room', ra.name === 'As now' && rb.name === 'As now' && ra.maker && !rb.maker, `A: ${ra.name}, B: ${rb.name}`);
  await B2.f.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit8' })));
  await sleep(500);
  ra = await rulesOf(A); rb = await rulesOf(B2);
  check("B's key changes nothing", ra.name === 'As now' && rb.name === 'As now' && ra.round === 2 && rb.round === 2);
  await A.f.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit0' })));
  await sleep(700);
  ra = await rulesOf(A); rb = await rulesOf(B2);
  check("A's key begins the match again for both, by the new rules", ra.name === 'Lightning' && rb.name === 'Lightning' && ra.round === 1 && rb.round === 1 && ra.won === '0-0' && rb.won === '0-0' && ra.phase === 'ready' && rb.phase === 'ready' && ra.lightning && rb.lightning, `A: ${JSON.stringify(ra)}; B: ${JSON.stringify(rb)}`);
  await shot(B2, 'B: the match begun again, by other rules');
  check('and its first round begins on both, both whole', (await until(A, () => window.lab.duel.game.phase === 'fight', 6000)) && (await until(B2, () => window.lab.duel.game.phase === 'fight', 6000)) && (await rulesOf(A)).hp.join() === '100,100' && (await rulesOf(B2)).hp.join() === '100,100');
  await sleep(600);
  // (the middle of A's view is put on B: turned, a few times over, by as much as it is off)
  const off = await A.f.evaluate(async () => {
    const L = window.lab, D = L.duel, cam = L.camera, dir = new L.THREE.Vector3(), to = new L.THREE.Vector3();
    const frames = (n) => new Promise((r) => { const go = () => (n-- > 0 ? requestAnimationFrame(go) : r()); go(); });
    const el = async () => { await frames(2); cam.getWorldDirection(dir); return Math.asin(dir.y); };
    const e0 = await el(); L.walker.pitch += 0.05; const sign = Math.sign((await el()) - e0) || 1; L.walker.pitch -= 0.05;
    for (let k = 0; k < 8; k++) { const e = await el(); to.copy(D.foe.chest).sub(cam.position); let turn = Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z); turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2; L.walker.yaw += turn; L.walker.pitch += sign * (Math.asin(to.y / to.length()) - e); }
    await frames(2);
    return D.you.wants.at.distanceTo(D.foe.chest);
  });
  // B holds fire; A's tap is lightning
  await B2.f.evaluate(() => window.lab.duel.press('bolt', true));
  await sleep(700);
  await A.f.evaluate(() => window.lab.duel.press('bolt', true));
  await sleep(60);
  await A.f.evaluate(() => window.lab.duel.press('bolt', false));
  await sleep(120); await shot(B2, "B: A's lightning");
  await sleep(500);
  const heldAfter = await B2.f.evaluate(() => { const D = window.lab.duel, h = D.you.hold; D.press('bolt', false); return h; });
  a = await tell(A); b = await tell(B2);
  check("A's lightning took from B at once, and both pages say the same", b.you.hp === 92 && a.foe.hp === 92, `B has ${b.you.hp}; A thinks B has ${a.foe.hp}; A's aim was ${off.toFixed(2)} m off B`);
  check('A was told of the hit, and B saw the stroke and felt it', a.heard.some((h) => h.startsWith('hit')) && a.heard.includes('you spark on') && b.heard.includes('foe spark on') && b.heard.some((h) => h.startsWith('struck')), `A: ${a.heard.join(', ')} | B: ${b.heard.join(', ')}`);
  // (B's button is still down, so a new fire has begun since: but not the one that had been growing for 0.7 s and more)
  check('and the fire B held was lost', heldAfter < 0.5, `B's fire has been held ${heldAfter.toFixed(2)} s, not the 1.4 s it would have been`);
  await sleep(1200);
  // A wall of stone: raised by A, it stands on B's page too; B's lightning at A stops at it, and both pages agree on
  // what the wall has left (it is A's page that says)
  const wallsOf = (x) => x.f.evaluate(() => window.lab.duel.walls.list.filter((w) => w.on).map((w) => ({ id: w.id, hp: w.hp, who: w.who.who, solid: w.solid })));
  await A.f.evaluate(() => window.lab.duel.press('wall', true));
  await sleep(700);
  let wa = await wallsOf(A), wb = await wallsOf(B2);
  check('A raises a wall, and B has it too', wa.length === 1 && wb.length === 1 && wa[0].id === wb[0].id && wa[0].who === 'you' && wb[0].who === 'foe' && wb[0].solid, `A: ${JSON.stringify(wa)}; B: ${JSON.stringify(wb)}`);
  await B2.f.evaluate(async () => {
    const L = window.lab, D = L.duel, cam = L.camera, dir = new L.THREE.Vector3(), to = new L.THREE.Vector3();
    const frames = (n) => new Promise((r) => { const go = () => (n-- > 0 ? requestAnimationFrame(go) : r()); go(); });
    const el = async () => { await frames(2); cam.getWorldDirection(dir); return Math.asin(dir.y); };
    const e0 = await el(); L.walker.pitch += 0.05; const sign = Math.sign((await el()) - e0) || 1; L.walker.pitch -= 0.05;
    for (let k = 0; k < 8; k++) { const e = await el(); to.copy(D.foe.chest).sub(cam.position); let turn = Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z); turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2; L.walker.yaw += turn; L.walker.pitch += sign * (Math.asin(to.y / to.length()) - e); }
    await frames(2);
  });
  const hpA = (await tell(A)).you.hp;
  await B2.f.evaluate(() => window.lab.duel.press('bolt', true));
  await sleep(60);
  await B2.f.evaluate(() => window.lab.duel.press('bolt', false));
  await sleep(600);
  wa = await wallsOf(A); wb = await wallsOf(B2);
  check("B's lightning stops at it: A takes nothing, and both pages say what the wall has left", (await tell(A)).you.hp === hpA && wa[0]?.hp === 52 && wb[0]?.hp === 52, `A had ${hpA}, has ${(await tell(A)).you.hp}; the wall, on A: ${wa[0]?.hp}, on B: ${wb[0]?.hp}`);
  await shot(B2, "B: A's wall, struck by B's lightning");
  // (and key 5 is the ring with lightning, for both)
  await A.f.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit5' })));
  await sleep(700);
  ra = await rulesOf(A); rb = await rulesOf(B2);
  const ringOf = (x) => x.f.evaluate(() => window.lab.duel.rules.arena.r);
  check("A's key 5: the ring with lightning, on both", ra.name === 'Ring + lightning' && rb.name === 'Ring + lightning' && ra.lightning && rb.lightning && (await ringOf(A)) === 15 && (await ringOf(B2)) === 15 && ra.round === 1 && rb.round === 1, `A: ${JSON.stringify(ra)}; B: ${JSON.stringify(rb)}`);
  // B leaves: A is told, and is back at the title
  // A lets the mouse go in the middle of the duel (P, as Esc does): the menu is over the fight, and the fight goes on
  const key = (x, code) => x.f.evaluate((code) => dispatchEvent(new KeyboardEvent('keydown', { code })), code);
  const menuOf = (x) => x.f.evaluate(() => (document.querySelector('#lobby').hidden || document.querySelector('#lobby').classList.contains('gone') ? '' : [...document.querySelectorAll('#lobby button')].map((b) => b.textContent).join(' | ')));
  await key(A, 'KeyP'); await sleep(300);
  const t0 = await A.f.evaluate(() => ({ now: window.lab.air.uniforms.uNow.value * 1000 }));
  await sleep(700);
  const t1 = await A.f.evaluate(() => ({ now: window.lab.air.uniforms.uNow.value * 1000, phase: window.lab.net.state.phase, at: [window.lab.duel.you.feet.x, window.lab.duel.you.feet.z] }));
  check('A opens the menu in the duel: it offers a way out, and the duel goes on for both', (await menuOf(A)) === 'Resume | Controls | Settings | Leave the duel' && t1.phase === 'playing' && t1.now - t0.now > 500 && (await tell(B2)).net === 'playing', `${await menuOf(A)}; ${Math.round(t1.now - t0.now)} ms of the game went by on A`);
  // (what A types with the menu up is the menu's: no explosion is set, no wall raised, and he does not walk)
  for (const code of ['KeyQ', 'KeyF', 'ShiftLeft']) await key(A, code);
  await sleep(400);
  const typed = await A.f.evaluate(() => { const D = window.lab.duel; return { gather: D.you.gather, walls: D.walls.list.filter((w) => w.on && w.who === D.you).length, dash: D.you.dash, at: [D.you.feet.x, D.you.feet.z] }; });
  check('with the menu up, the keys cast nothing', typed.gather < 0 && typed.dash <= 0 && Math.hypot(typed.at[0] - t1.at[0], typed.at[1] - t1.at[1]) < 0.05, JSON.stringify(typed));
  await A.f.evaluate(() => document.querySelector('#lobby button[data-do=resume]').click()); await sleep(900);
  check('A carries on: the menu goes', (await menuOf(A)) === '' && (await tell(A)).net === 'playing');
  await B2.p.context().close();
  check('A is told B has left', await until(A, () => window.lab.net.state.phase === 'idle' && window.lab.net.state.why === 'left', 8000), JSON.stringify((await tell(A)).net));
  await sleep(600); await shot(A, 'A: back at the title, told why');
  // two strangers ask for a quick match: they meet
  const [C, D] = await Promise.all([open(), open()]);
  await C.f.evaluate(() => document.querySelector('#lobby button[data-do=quick]').click());
  await sleep(700); await shot(C, 'C: looking for a rival');
  await D.f.evaluate(() => document.querySelector('#lobby button[data-do=quick]').click());
  check('two asking for a quick match meet', (await until(C, () => window.lab.net.state.phase === 'playing')) && (await until(D, () => window.lab.net.state.phase === 'playing')), `${await C.f.evaluate(() => window.lab.net.state.code)} and ${await D.f.evaluate(() => window.lab.net.state.code)}`);
  // one of them leaves through the menu: he is at the title, and the other is told
  await C.f.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))); await sleep(300);
  await C.f.evaluate(() => document.querySelector('#lobby button[data-do=leave]').click());
  check('C leaves the duel through the menu: he is at the title, and D is told he left',
    (await until(C, () => window.lab.net.state.phase === 'idle' && document.body.classList.contains('titled') && Boolean(document.querySelector('#lobby button[data-do=practise]')))) && (await until(D, () => window.lab.net.state.phase === 'idle' && window.lab.net.state.why === 'left' && document.body.classList.contains('titled'), 8000)),
    await D.f.evaluate(() => document.querySelector('#lobby p')?.textContent ?? ''));
  for (const x of [C, D]) await x.p.context().close();
  for (const [n, x] of [['A', A], ['B', B2]]) if (x.problems.length) console.log(`problems on ${n}:\n` + [...new Set(x.problems)].slice(0, 8).join('\n'));
} finally { await browser.close(); }
if (files.length) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % 3) * W}_${Math.floor(i / 3) * H}`).join('|')}:fill=black`, resolve(out, 'net.png')]);
console.log(fails ? `${fails} FAILED` : 'all passed');
