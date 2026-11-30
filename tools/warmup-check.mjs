// A quick match's wait spent practising, with two browsers through Patch's rooms on this PC: one player looks for a
// rival and chooses to practise meanwhile; the game's own rival fights them, and the page says a rival is looked for;
// a second player looks too, and the match begins over the practice for both, from its first round. Then again with
// the practice stopped and a menu up when the rival comes, and with the one waiting leaving before anyone comes.
//   node tools/warmup-check.mjs [http://localhost:5551/duel/]
// Needs tools/rig.mjs running on a fresh build. Headless and muted.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const url = process.argv[2] ?? 'http://localhost:5551/duel/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
let fails = 0;
const check = (ok, name, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };
try {
  const open = async () => {
    const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
    const problems = [];
    p.on('pageerror', (e) => problems.push(e.message.slice(0, 200)));
    await p.goto(`${url}?nopad&nomusic`);
    await p.waitForFunction(() => document.querySelector('iframe')?.src);
    const f = p.frames().find((x) => x !== p.mainFrame());
    await f.waitForFunction(() => window.lab?.ready && document.querySelector('#lobby button[data-do="quick"]'), null, { timeout: 120000 });
    await p.waitForTimeout(600);
    return { p, f, problems };
  };
  const tell = (x) => x.f.evaluate(() => { const D = window.lab.duel, N = window.lab.net, s = document.getElementById('seek'), l = document.getElementById('lobby'); return { net: N.state.phase, phase: D.game.phase, round: D.game.round, remote: D.foe.remote === true, rival: D.game.rival, seek: s.hidden ? null : s.textContent, titled: document.body.classList.contains('titled'), menu: l.hidden || l.classList.contains('gone') ? null : [...l.querySelectorAll('button')].map((b) => b.textContent).join(' | '), hp: Math.round(D.you.hp) }; });
  const click = (x, what) => x.f.click(`#lobby button[data-do="${what}"]`);

  // --- a rival comes while the wait is spent practising
  let [A, B] = await Promise.all([open(), open()]);
  await click(A, 'quick');
  await A.f.waitForFunction(() => window.lab.net.state.phase === 'waiting' && document.querySelector('#lobby button[data-do="warmup"]'), null, { timeout: 20000 });
  let a = await tell(A);
  check(a.menu === 'Practise while you wait | Back', 'looking for a rival, the wait can be spent practising', a.menu);
  await click(A, 'warmup');
  await A.f.waitForFunction(() => window.lab.duel.game.phase === 'fight', null, { timeout: 20000 });
  a = await tell(A);
  check(a.net === 'waiting' && !a.remote && !a.titled && a.seek === 'Looking for a rival', 'the practice begins against the game\'s own rival, still looking, and says so', JSON.stringify(a));
  await A.p.waitForTimeout(2500);
  await click(B, 'quick');
  await Promise.all([A, B].map((x) => x.f.waitForFunction(() => window.lab.net.state.phase === 'playing', null, { timeout: 20000 })));
  await A.p.waitForTimeout(400);
  a = await tell(A); let b = await tell(B);
  check(a.remote && a.round === 1 && a.phase === 'ready' && a.hp === 100 && a.seek === 'Your rival is here', 'a rival comes: the match begins over the practice, from its first round, and the page says so', JSON.stringify(a));
  check(b.remote && b.round === 1 && !b.titled, 'and for the one who came, as any match', JSON.stringify(b));
  await Promise.all([A, B].map((x) => x.f.waitForFunction(() => window.lab.duel.game.phase === 'fight', null, { timeout: 20000 })));
  await A.p.waitForTimeout(3500);
  a = await tell(A);
  check(a.phase === 'fight' && a.seek === null, 'the round begins for both, and the line is gone', JSON.stringify(a));
  check(A.problems.length + B.problems.length === 0, 'no errors on either page', [...A.problems, ...B.problems].join(' ; '));
  await Promise.all([A.p.context().close(), B.p.context().close()]);

  // --- the same, with the practice stopped and its menu up when the rival comes
  [A, B] = await Promise.all([open(), open()]);
  await click(A, 'quick');
  await A.f.waitForSelector('#lobby button[data-do="warmup"]');
  await click(A, 'warmup');
  await A.f.waitForFunction(() => window.lab.duel.game.phase === 'fight', null, { timeout: 20000 });
  await A.f.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true })));
  await A.p.waitForTimeout(500);
  a = await tell(A);
  check(a.menu?.startsWith('Resume'), 'the practice can be stopped while looking', a.menu ?? 'no menu');
  await click(B, 'quick');
  await Promise.all([A, B].map((x) => x.f.waitForFunction(() => window.lab.net.state.phase === 'playing', null, { timeout: 20000 })));
  await A.f.waitForFunction(() => window.lab.duel.game.phase === 'fight', null, { timeout: 20000 }).catch(() => {});
  a = await tell(A);
  check(a.menu === null && a.remote && a.phase === 'fight', 'a rival comes: the menu goes and the game runs', JSON.stringify(a));
  await Promise.all([A.p.context().close(), B.p.context().close()]);

  // --- leaving the practice before anyone comes: no longer looking; another who looks then is not matched with them
  [A, B] = await Promise.all([open(), open()]);
  await click(A, 'quick');
  await A.f.waitForSelector('#lobby button[data-do="warmup"]');
  await click(A, 'warmup');
  await A.f.waitForFunction(() => window.lab.duel.game.phase === 'fight', null, { timeout: 20000 });
  await A.f.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true })));
  await A.f.waitForSelector('#lobby button[data-do="leave"]');
  await click(A, 'leave');
  await A.p.waitForTimeout(1200);
  a = await tell(A);
  check(a.titled && a.net === 'idle' && a.seek === null && a.menu?.includes('Quick match'), 'leaving the practice is leaving the looking: back at the title', JSON.stringify(a));
  await click(B, 'quick');
  await B.p.waitForTimeout(3000);
  a = await tell(A); b = await tell(B);
  check(b.net === 'waiting' && a.net === 'idle' && !a.remote, 'and one who looks afterwards waits by themselves', `${a.net} / ${b.net}`);
  console.log(fails ? `${fails} FAILED` : 'all pass');
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
