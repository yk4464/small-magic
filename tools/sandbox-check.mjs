// The sandbox played through, as a player gets to it: the title, Sandbox chosen from its menu, the meadow begun with
// a click, each of the eight spells cast in turn at the keep, a walk, a jump, the pause and its menu, and Leave to
// the title. Says for each what the page reported, counts errors, and takes a still after each spell.
//   node tools/sandbox-check.mjs [--stills] [url]
// Runs dist/ as served at http://127.0.0.1:5550/ (or the url given, e.g. the rig's play page), headless and muted.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const stills = process.argv.includes('--stills'), url = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5550/';
if (stills) mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--enable-unsafe-webgpu'] });
let bad = 0;
const check = (ok, what, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? `: ${detail}` : ''}`); if (!ok) bad++; };
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const said = [];
  p.on('pageerror', (e) => said.push('pageerror: ' + e.message.slice(0, 240)));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|GPU stall|AudioContext|Content-Security-Policy directive/.test(m.text())) said.push(m.text().slice(0, 240)); });
  await p.goto(`${url}${url.includes('?') ? '&' : '?'}nopad&nomusic`);
  // (on Patch's play page, and the rig's stand-in for it, the game is in a frame)
  const game = async () => { for (let i = 0; i < 200; i++) { for (const f of p.frames()) { if (await f.evaluate(() => Boolean(window.lab?.ready)).catch(() => false)) return f; } await p.waitForTimeout(300); } throw new Error('the game never said it was ready'); };
  let f = await game();
  await f.waitForSelector('#lobby button[data-do="sandbox"]', { timeout: 60000 });
  await p.waitForTimeout(800);
  const framed = f !== p.mainFrame();
  await f.click('#lobby button[data-do="sandbox"]');
  await p.waitForTimeout(1500);
  f = await (async () => { for (let i = 0; i < 200; i++) { for (const x of p.frames()) { if (await x.evaluate(() => Boolean(window.lab?.ready && !window.lab.duel && window.lab.spells)).catch(() => false)) return x; } await p.waitForTimeout(300); } throw new Error('the sandbox never loaded'); })();
  const first = await f.evaluate(() => ({ spells: Boolean(window.lab.spells), buildings: Boolean(window.lab.ruin), patch: Boolean(window.patch), note: document.getElementById('note')?.hidden === false ? document.getElementById('note').textContent : null, search: location.search }));
  check(first.spells && first.buildings && !first.note, 'Sandbox, chosen from the title, loads with its spells and its buildings', JSON.stringify(first));
  if (framed) check(first.patch, 'and on the play page it still has Patch to talk to');
  const box = framed ? await (await p.$('iframe')).boundingBox() : { x: 0, y: 0, width: 1600, height: 900 };
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await p.mouse.click(cx, cy); await p.waitForTimeout(1500);
  const begun = await f.evaluate(() => { const t = document.getElementById('title'); return t.hidden || t.classList.contains('gone'); });
  check(begun, 'a click begins it');
  const now = () => f.evaluate(() => { const L = window.lab, s = L.spells; return { key: s.cast?.key, holding: s.cast?.holding, charge: s.cast?.charge ?? 0, pour: Boolean(s.cast?.pour), x: L.walker.feet.x, z: L.walker.feet.z, grounded: L.walker.grounded, big: { explosion: L.blast.phase, singularity: L.hole.phase, tornado: L.twister.phase }, t: L.air.uniforms.uNow.value }; });
  // each spell: chosen by its number, held, let go, and what it did given time
  const SPELLS = [['fire', 900, 2500], ['frost', 1500, 800], ['wind', 900, 1500], ['growth', 1500, 800], ['explosion', 5200, 5000], ['singularity', 3500, 3000], ['tornado', 4500, 2500], ['time', 250, 1200]];
  for (const [i, [name, hold, after]] of SPELLS.entries()) {
    await p.keyboard.press(`Digit${i + 1}`); await p.waitForTimeout(250);
    await p.mouse.move(cx, cy - (i < 4 ? 20 : 60));
    await p.mouse.down(); await p.waitForTimeout(Math.min(hold, 700));
    const mid = await now();
    await p.waitForTimeout(Math.max(0, hold - 700));
    await p.mouse.up(); await p.waitForTimeout(after);
    if (name === 'time') { const t0 = (await now()).t; await p.waitForTimeout(500); const t1 = (await now()).t; check(Math.abs(t1 - t0) < 0.01, 'time: a press stops the world', `${(t1 - t0).toFixed(3)} s went by in half a second`); await p.mouse.down(); await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(700); const t2 = (await now()).t; await p.waitForTimeout(500); const t3 = (await now()).t; check(t3 - t2 > 0.2, 'time: and a press lets it go again', `${(t3 - t2).toFixed(2)} s went by`); }
    // (the three great spells are things of their own: each says what it is doing)
    else if (mid.big[name]) check(mid.key === name && mid.big[name] !== 'idle', `${name}: chosen with ${i + 1}, and under way while the button is held`, mid.big[name]);
    else check(mid.key === name && (mid.holding || mid.pour || mid.charge > 0), `${name}: chosen with ${i + 1}, and cast while the button is held`, JSON.stringify({ key: mid.key, holding: mid.holding, charge: Number(mid.charge.toFixed?.(2) ?? mid.charge) }));
    if (stills) await p.screenshot({ path: `shots/sandbox-${i + 1}-${name}.jpg`, quality: 82 });
  }
  const a = await now();
  await p.keyboard.down('KeyW'); await p.waitForTimeout(1200); await p.keyboard.up('KeyW');
  const c = await now();
  check(Math.hypot(c.x - a.x, c.z - a.z) > 2, 'W walks', `${Math.hypot(c.x - a.x, c.z - a.z).toFixed(1)} m`);
  await p.keyboard.press('Space'); await p.waitForTimeout(160);
  check(!(await now()).grounded, 'Space jumps');
  await p.waitForTimeout(900);
  await f.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true })));
  await p.waitForTimeout(600);
  const menu = await f.evaluate(() => { const l = document.getElementById('lobby'); return l.hidden || l.classList.contains('gone') ? null : [...l.querySelectorAll('button')].map((x) => x.textContent).join(' | '); });
  check(menu === 'Resume | Controls | Settings | Leave to the title', 'P stops it, with its menu', menu ?? 'no menu');
  await f.click('#lobby button[data-do="leave"]');
  await p.waitForTimeout(1500);
  f = await (async () => { for (let i = 0; i < 200; i++) { for (const x of p.frames()) { if (await x.evaluate(() => Boolean(window.lab?.ready && window.lab.duel && document.querySelector('#lobby button[data-do="practise"]'))).catch(() => false)) return x; } await p.waitForTimeout(300); } throw new Error('the title never came back'); })();
  const back = await f.evaluate(() => ({ titled: document.body.classList.contains('titled'), quick: !document.querySelector('#lobby button[data-do="quick"]').disabled, patch: Boolean(window.patch) }));
  check(back.titled, 'Leave to the title is the title again');
  if (framed) check(back.quick && back.patch, 'with a friend and a quick match still on offer there', JSON.stringify(back));
  check(said.length === 0, 'no errors', [...new Set(said)].slice(0, 4).join(' ; '));
  console.log(bad ? `${bad} FAILED` : 'all pass');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
