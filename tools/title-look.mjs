// Stills of the title and its menu, as the game is opened (not stepped by hand: the title runs by itself), to
// shots/title-*.jpg: the first page, a choice moved to by the keys, and each of the other pages.
//   node tools/title-look.mjs [width] [url]
// Runs dist/ as served at http://127.0.0.1:5550/, headless and muted.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots', { recursive: true });
const W = Number(process.argv[2] ?? 1920), H = Math.round(W * 9 / 16), url = process.argv[3] ?? 'http://127.0.0.1:5550/?nopad';
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 400)));
p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
try {
  await p.goto(url);
  await p.waitForFunction(() => window.lab?.ready && document.querySelector('#lobby button'), null, { timeout: 120000 });
  const shot = async (name, wait = 900) => { await p.waitForTimeout(wait); await p.screenshot({ path: `shots/title-${name}.jpg`, quality: 90 }); };
  const click = (what) => p.evaluate((what) => document.querySelector(`#lobby button[data-do=${what}]`).click(), what);
  await shot('1-main', 2600);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
  await shot('2-moved', 500);
  for (const [n, page] of [['3', 'controls'], ['4', 'settings'], ['5', 'credits'], ['6', 'rules']]) { await click(page); await shot(`${n}-${page}`); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  console.log('what the first page offers:', await p.evaluate(() => [...document.querySelectorAll('#lobby button')].map((x) => x.textContent + (x.disabled ? ' (off)' : '')).join(' | ')));
  // into a duel against the game's own rival, and what is on the screen then
  await click('practise');
  await shot('7-practise', 2600);
  console.log('begun:', await p.evaluate(() => ({ titled: document.body.classList.contains('titled'), menu: document.querySelector('#lobby').hidden, phase: window.lab.duel.game.phase, held: window.lab.duel.held })));
  // stopped: the same menu, with a way out; and out
  const heard = await p.evaluate(() => { const S = window.lab.sound; window.cues = []; if (S) { const c = S.cue; S.cue = (w, o) => { if (w === 'menu') window.cues.push(o.what); return c(w, o); }; } return S ? ['page', 'leaf', 'click', 'bubbles', 'balafon'].map((n) => `${n}:${S.has(n)}`).join(' ') : 'no sound'; });
  await p.keyboard.press('KeyP');
  await shot('8-paused');
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  await shot('9-paused-controls', 600);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  console.log('stopped:', await p.evaluate(() => [...document.querySelectorAll('#lobby button')].map((x) => x.textContent).join(' | ')));
  await click('leave');
  await p.waitForTimeout(1200);
  console.log('left:', await p.evaluate(() => ({ titled: document.body.classList.contains('titled'), page: [...document.querySelectorAll('#lobby button')].length, held: window.lab.duel.held, phase: window.lab.duel.game.phase })), '| recordings', heard, '| menu sounds asked for:', await p.evaluate(() => window.cues.join(',')));
  // the sandbox: stopped, it has the same menu, and its way out is the title
  if (!process.argv.includes('--nosandbox')) {
    await click('sandbox');
    await p.waitForFunction(() => window.lab?.ready && !window.lab.duel, null, { timeout: 180000 });
    await p.waitForTimeout(1500);
    await p.mouse.click(W / 2, H / 2); await p.waitForTimeout(2500);
    await p.keyboard.press('KeyP');
    await shot('10-sandbox-paused');
    console.log('sandbox, stopped:', await p.evaluate(() => [...document.querySelectorAll('#lobby button')].map((x) => x.textContent).join(' | ')));
    await click('leave');
    await p.waitForFunction(() => window.lab?.ready && window.lab.duel && document.querySelector('#lobby button[data-do=practise]'), null, { timeout: 180000 });
    console.log('sandbox left: back at the title');
  }
} finally { await b.close(); }
