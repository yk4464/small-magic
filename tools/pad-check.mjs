// Checks the game on a controller, with a pretend one (the page is given a pad that this tool holds the buttons of):
// that the menus are moved and chosen in by it; that every spell and move of a duel is on it; that Start stops the
// game and the menu gives a way out; that buttons held as a menu goes do nothing; and that what is shown is the pad's
// own marks (a PlayStation pad's shapes, another's letters) and goes back to the keys' when a key is struck.
//   node tools/pad-check.mjs [--stills]
// Runs dist/ as served at http://127.0.0.1:5550/, headless and muted. Stills go to shots/pad-*.jpg.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const stills = process.argv.includes('--stills');
if (stills) mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) bad++; };
const B = { south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: 6, r2: 7, start: 9, l3: 10, r3: 11, up: 12, down: 13 };
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => { console.log('pageerror', e.message.slice(0, 300)); bad++; });
  await p.addInitScript(() => {
    const pad = { id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.pretend = pad;
    navigator.getGamepads = () => [pad, null, null, null];
  });
  const hold = (name, down = true) => p.evaluate(([i, down]) => { const x = window.pretend.buttons[i]; x.pressed = down; x.touched = down; x.value = down ? 1 : 0; }, [B[name], down]);
  const press = async (name, ms = 90) => { await hold(name, true); await p.waitForTimeout(ms); await hold(name, false); await p.waitForTimeout(90); };
  const stick = (axes) => p.evaluate((axes) => { window.pretend.axes = axes; }, axes);
  const menu = () => p.evaluate(() => { const l = document.querySelector('#lobby'); return l.hidden || l.classList.contains('gone') ? null : { at: document.querySelector('#lobby button.at')?.textContent ?? '', all: [...document.querySelectorAll('#lobby button')].map((x) => x.textContent), page: document.querySelector('#lobby .page').textContent, foot: document.querySelector('#lobby .foot').innerHTML }; });
  const you = () => p.evaluate(() => { const D = window.lab.duel, y = D.you; return { hold: y.hold, ward: y.ward, gather: y.gather, frost: y.frost, dash: y.dash, bolt: y.wait.bolt, walls: D.walls.list.filter((w) => w.on).length, grounded: window.lab.walker.grounded, at: [y.feet.x, y.feet.z], phase: D.game.phase, third: window.lab.third, heard: D.game.heard.join(',') }; });
  const shot = async (name) => { if (stills) await p.screenshot({ path: `shots/pad-${name}.jpg`, quality: 90 }); };
  await p.goto('http://127.0.0.1:5550/?asleep&nomusic');
  await p.waitForFunction(() => window.lab?.ready && document.querySelector('#lobby button'), null, { timeout: 120000 });
  await p.waitForTimeout(1500);

  // --- the title, by the pad ---
  let m = await menu();
  const first = m.at;
  await press('down');
  m = await menu();
  check(m.at !== first && m.foot.includes('pb'), `the d-pad moves the choice (${first} to ${m.at}), and the menu's foot shows the pad's marks`);
  check(m.foot.includes('<svg'), 'a PlayStation pad is shown by its shapes');
  await shot('1-title');
  // (the stick held: it goes on stepping, after a moment)
  const seen = new Set([m.at]);
  await stick([0, 1, 0, 0]);
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(100); seen.add((await menu()).at); }
  await stick([0, 0, 0, 0]); await p.waitForTimeout(150);
  check(seen.size >= 4, `the left stick held down goes on stepping (${seen.size} choices passed in 1.2 s)`);
  for (let i = 0; i < 9 && (await menu()).at !== 'Controls'; i++) await press('up');
  m = await menu();
  check(m.at === 'Controls', `and the d-pad goes up to Controls (${m.at})`);
  await press('south'); await p.waitForTimeout(500);
  m = await menu();
  const text = await p.evaluate(() => document.querySelector('#lobby .keys')?.innerHTML ?? '');
  check(m.page === 'Controls' && text.includes('pb') && text.includes('Lightning') && !text.includes('W A S D'), 'the bottom button chooses; the Controls page is the pad\'s');
  await shot('2-controls');
  await press('east'); await p.waitForTimeout(400);
  m = await menu();
  check(m.page === '' && m.all.includes('Practise'), 'the right button goes back');

  // --- into a duel ---
  for (let i = 0; i < 9 && (await menu()).at !== 'Practise'; i++) await press('up');
  await hold('south', true); await p.waitForTimeout(900);
  let y = await you();
  check((await menu()) === null && y.grounded, 'the bottom button begins a duel, and held from the menu it is not a jump');
  await hold('south', false);
  await p.waitForFunction(() => window.lab.duel.game.phase === 'fight', null, { timeout: 10000 });
  await p.waitForTimeout(300);
  const caps = await p.evaluate(() => ({ marks: document.querySelectorAll('#duel .set.over .pb').length, mice: document.querySelectorAll('#duel .set.over i svg[viewBox="0 0 14 20"]').length, hint: document.querySelector('#hint').innerHTML.includes('pb'), grab: document.querySelector('#grab').hidden }));
  check(caps.marks === 7 && caps.mice === 0 && caps.hint && caps.grab, `in the duel every spell is shown by its pad button (${caps.marks} of 7), the line of controls too, and nothing asks for a click`);
  await shot('3-duel-ps');

  // --- every spell and move ---
  const from = (await you()).at;
  await stick([0, -1, 0, 0]); await p.waitForTimeout(600); await stick([0, 0, 0, 0]);
  y = await you();
  check(Math.hypot(y.at[0] - from[0], y.at[1] - from[1]) > 1, `the left stick walks him (${Math.hypot(y.at[0] - from[0], y.at[1] - from[1]).toFixed(1)} m)`);
  const yaw0 = await p.evaluate(() => window.lab.walker.yaw);
  await stick([0, 0, 1, 0]); await p.waitForTimeout(400); await stick([0, 0, 0, 0]);
  check(Math.abs((await p.evaluate(() => window.lab.walker.yaw)) - yaw0) > 0.3, 'the right stick turns the view');
  await press('r1', 80); await p.waitForTimeout(200);
  y = await you();
  check(y.bolt > 0 && y.heard.includes('you spark'), 'the right shoulder tapped is lightning');
  await p.waitForTimeout(1300);
  await hold('r1', true); await p.waitForTimeout(700);
  y = await you();
  check(y.hold > 0.4, `held, it is fire growing in hand (${y.hold.toFixed(2)} s)`);
  await hold('r1', false); await p.waitForTimeout(1100);
  await hold('l2', true); await p.waitForTimeout(200);
  check((await you()).ward >= 0, 'the left trigger is the ward');
  await hold('l2', false); await p.waitForTimeout(400);
  await press('west'); await p.waitForTimeout(300);
  check((await you()).walls === 1, 'the left of the four raises a wall');
  await press('north'); await p.waitForTimeout(200);
  check((await you()).gather >= 0, 'the top of the four sets an explosion');
  await p.waitForTimeout(1600);
  await hold('l1', true); await p.waitForTimeout(350);
  check((await you()).frost >= 0, 'the left shoulder held pours frost');
  await hold('l1', false); await p.waitForTimeout(300);
  await hold('r2', true); await p.waitForTimeout(120);
  check((await you()).dash > 0, 'the right trigger is a dash');
  await hold('r2', false); await p.waitForTimeout(900);
  await hold('south', true); await p.waitForTimeout(140);
  check(!(await you()).grounded, 'the bottom button jumps');
  await hold('south', false); await p.waitForTimeout(900);
  const third = (await you()).third;
  await press('r3');
  check((await you()).third !== third, 'the right stick pressed changes the view');
  await press('r3');

  // --- stopped, and out ---
  await press('start'); await p.waitForTimeout(500);
  m = await menu();
  check(m?.all.join(' | ') === 'Resume | Controls | Settings | Leave to the title' && m.foot.includes('pb'), `Start stops the game: ${m?.all.join(' | ')}`);
  await shot('4-paused');
  const t0 = await p.evaluate(() => window.lab.air.uniforms.uNow.value);
  await p.waitForTimeout(400);
  check((await p.evaluate(() => window.lab.air.uniforms.uNow.value)) === t0, 'and it really is stopped');
  await press('start'); await p.waitForTimeout(500);
  check((await menu()) === null && (await you()).phase !== undefined, 'Start again carries on');
  // (an Xbox pad: letters, not shapes)
  await p.evaluate(() => { window.pretend.id = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)'; });
  await press('l3'); await p.waitForTimeout(300);
  const x = await p.evaluate(() => ({ shapes: document.querySelectorAll('#duel .set.over .pb svg').length, text: [...document.querySelectorAll('#duel .set.over .pb')].map((e) => e.textContent).join(' ') }));
  check(x.shapes === 0 && x.text === 'RB RB LT X Y LB RT', `another pad is shown by its letters (${x.text})`);
  await shot('5-duel-xbox');
  // (a key struck: the keys' marks again)
  await p.keyboard.press('KeyH'); await p.waitForTimeout(300);
  const k = await p.evaluate(() => ({ marks: document.querySelectorAll('#duel .set.over .pb').length, mice: document.querySelectorAll('#duel .set.over i svg[viewBox="0 0 14 20"]').length }));
  check(k.marks === 0 && k.mice === 3, 'a key struck, and the spells are shown by the keys and the mouse again');
  await p.keyboard.press('KeyH');
  // (and out through the menu, by the pad)
  await press('start'); await p.waitForTimeout(400);
  await press('down'); await press('down'); await press('down');
  await press('south'); await p.waitForTimeout(1200);
  m = await menu();
  check(m?.all.includes('Practise') && (await p.evaluate(() => document.body.classList.contains('titled'))), 'Leave to the title, chosen by the pad, is the title');
  // (shown as a PlayStation pad whatever it calls itself)
  for (let i = 0; i < 9 && (await menu()).at !== 'Settings'; i++) await press('down');
  await press('south'); await p.waitForTimeout(300);
  for (let i = 0; i < 9 && !(await menu()).at.startsWith('Controller shown as'); i++) await press('down');
  await press('south'); await p.waitForTimeout(300);
  m = await menu();
  check(m.at === 'Controller shown asPlayStation' && m.foot.includes('<svg'), `Settings can say how a pad is shown (${m.at})`);
  console.log(bad ? `${bad} FAILED` : 'all pass');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
