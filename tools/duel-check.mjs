// Plays the duel with no hands, to see that its rules hold, and writes down what happened; with stills of it.
//   1. you throw fire at him as he stands, at once and then held: it must land, and take his life down;
//   2. you hold up a ward as his bolt arrives: it must not hurt you;
//   3. you set an explosion on him with one press; 4. you dash, and pour frost on him; 5. you stand still and he fights you till a round ends.
//   node tools/duel-check.mjs [--bot 0.5] [--size 800x500]
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), out = resolve(here, 'shots/work');
const args = process.argv.slice(2), flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const [W, H] = flag('size', '800x500').split('x').map(Number), bot = flag('bot', '0.5'), files = [];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const problems = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/404|GPU stall/.test(m.text())) problems.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 300) + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' | ').slice(0, 300)));
  await page.goto(`http://127.0.0.1:5550/?capture&nopad&fight&bot=${bot}`);
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  const shot = async (label) => { const f = resolve(out, `.duel-${files.length}.png`); await page.screenshot({ path: f }); files.push(f); console.log(`still ${files.length}: ${label}`); };
  await page.evaluate(() => {
    const L = window.lab, D = L.duel;
    const still = () => ({ move: { x: 0, y: 0 }, walk: false, sprint: false, strafe: false, jump: false, look: { x: 0, y: 0 }, zoom: 0, device: 'keyboard', cast: null, spell: 0, pause: false, any: false });
    window.__inp = still(); L.setInput(() => ({ ...window.__inp, move: { ...window.__inp.move }, look: { x: 0, y: 0 } }));
    // (turns you to look at his chest)
    window.__face = () => { const y = D.you.feet, f = D.foe.feet, dx = f.x - y.x, dz = f.z - y.z, d = Math.hypot(dx, dz); L.walker.yaw = Math.atan2(dx, dz); L.walker.pitch = Math.atan2(1.66 - 1.1 + (y.y - f.y), d) + 0.05; };
    window.__say = () => `phase ${D.game.phase} round ${D.game.round} score ${D.game.won.you}-${D.game.won.foe} | you ${D.you.hp.toFixed(0)} foe ${D.foe.hp.toFixed(0)} | bolts ${D.bolts.length} | apart ${D.you.feet.distanceTo(D.foe.feet).toFixed(1)} m`;
  });
  const step = (seconds, each) => page.evaluate(([seconds, each]) => { const L = window.lab; for (let i = 0; i < Math.round(seconds * 60); i++) { if (each) window[each](); L.step(1 / 60, 1); } return window.__say(); }, [seconds, each]);
  console.log('start:', await step(0.1));
  await shot('the start of a round');
  // 1. bolts at him while he may not move yet, and for his first second
  await page.evaluate(() => { window.lab.duel.mind.asleep = true; window.lab.duel.mind.bolt = 99; window.lab.duel.mind.blast = 99; });
  await step(1.45);
  await page.evaluate(() => { window.__face(); window.lab.duel.press('bolt', true); });
  await step(0.03, '__face');
  await page.evaluate(() => window.lab.duel.press('bolt', false));
  await step(0.25, '__face'); await shot('fire thrown at once, in the air');
  console.log('1. fire thrown at once, 1 s on:', await step(0.75, '__face'));
  await page.evaluate(() => window.lab.duel.press('bolt', true));
  await step(1.4, '__face'); await shot('fire held 1.4 s');
  await page.evaluate(() => window.lab.duel.press('bolt', false));
  await step(0.35, '__face'); await shot('the big one in the air');
  console.log('   fire held 1.4 s and thrown, 1.2 s on:', await step(0.85, '__face'));
  await shot('where it landed');
  // 1b. the rune where your fire would land, aimed at the ground eight metres off: as it waits, and as fire is held
  await page.evaluate(() => { window.lab.walker.pitch = 0.3; });
  await step(0.9); await shot('the rune where fire would land, waiting');
  await page.evaluate(() => window.lab.duel.press('bolt', true));
  await step(0.9); await shot('the same with fire held 0.9 s');
  await page.evaluate(() => window.lab.duel.press('bolt', false));
  await step(0.12); await shot('thrown: the rune where it is going');
  await step(1.2);
  // 2. his bolt, into your ward
  await page.evaluate(() => { window.lab.duel.mind.asleep = false; });
  const before = await page.evaluate(() => { const D = window.lab.duel; D.mind.bolt = 99; D.mind.holdFor = 0.05; return D.you.hp; });
  await step(0.05);
  const flight = await page.evaluate(() => { const D = window.lab.duel; return D.you.feet.distanceTo(D.foe.feet) / D.rules.fire.speed[0]; });
  await step(Math.max(0, flight - 0.14));
  await page.evaluate(() => { window.lab.duel.press('ward', true); });
  await step(0.1); await shot('your ward up');
  console.log(`2. his bolt into your ward (you had ${before}):`, await step(0.6));
  await page.evaluate(() => window.lab.duel.press('ward', false));
  // 3. an explosion gathered on him, as he stands
  await page.evaluate(() => { const L = window.lab, D = L.duel; D.mind.asleep = true; window.__face(); L.walker.pitch += 0.09; D.press('blast', true); });
  // (pressed once and let go at once: it must gather and go off by itself)
  await step(0.03);
  await page.evaluate(() => window.lab.duel.press('blast', false));
  await step(0.67); await shot('gathering an explosion, 0.7 s in');
  console.log('3. the explosion, 0.75 s after it went off:', await step(1.3));
  await shot('just after it went off');
  await page.evaluate(() => { window.lab.duel.press('blast', false); window.lab.duel.mind.asleep = false; });
  // 4. a dash
  await page.evaluate(() => { const D = window.lab.duel; window.__p0 = D.you.feet.clone(); window.__inp.move.x = 1; window.lab.step(1 / 60, 3); D.press('dash'); window.lab.step(1 / 60, 7); });
  await shot('in the middle of a dash');
  const at = await page.evaluate(() => { const D = window.lab.duel; window.lab.step(1 / 60, 14); window.__inp.move.x = 0; return D.you.feet.distanceTo(window.__p0); });
  console.log(`4. a dash took you ${at.toFixed(1)} m in 0.4 s`);
  await shot('after the dash');
  // 4b. frost poured on him from nine metres, as he stands
  await step(0.6);
  await page.evaluate(() => { const L = window.lab, D = L.duel, f = D.foe.feet, y = D.you.feet, dx = y.x - f.x, dz = y.z - f.z, d = Math.hypot(dx, dz); D.mind.asleep = true; L.teleport(f.x + dx / d * 9, f.z + dz / d * 9, f.x, f.z); window.__face(); L.walker.pitch += 0.12; D.press('frost', true); });
  await step(1.0); await shot('frost poured on him, 1 s in');
  const cold = await page.evaluate(() => { const D = window.lab.duel; window.lab.step(1 / 60, 30); D.press('frost', false); return `foe ${D.foe.hp.toFixed(0)}, chilled for ${D.foe.chilled.toFixed(1)} s more, at ${(D.rules.frost.slow * 100).toFixed(0)}% of his pace`; });
  console.log('4b. frost for 1.5 s:', cold);
  await page.evaluate(() => { window.lab.duel.mind.asleep = false; });
  console.log('   heard so far:', await page.evaluate(() => window.lab.duel.game.heard.join(', ')));
  // 5. he fights; you stand
  await page.evaluate(() => { window.lab.duel.mind.bolt = 0.5; window.lab.duel.mind.blast = 2.5; });
  for (let k = 0; k < 14; k++) {
    const s = await step(2);
    console.log(`5. ${(k + 1) * 2} s of him fighting:`, s);
    if (k === 1 || k === 3) await shot(`him fighting, ${(k + 1) * 2} s`);
    if (/phase (over|ready)/.test(s)) { await shot('a round over'); break; }
  }
  console.log('   heard in all:', await page.evaluate(() => window.lab.duel.game.heard.join(', ')));
  if (problems.length) console.log('problems:\n' + [...new Set(problems)].slice(0, 10).join('\n'));
} finally { await browser.close(); }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % 3) * W}_${Math.floor(i / 3) * H}`).join('|')}:fill=black`, resolve(out, 'duel.png')]);
console.log(`duel.png: ${files.length} stills`);
