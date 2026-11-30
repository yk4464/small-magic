// Stills of the duel's two lives in the states they can be in, to judge their look: full; just struck (the pale
// part showing); part gone with a round won; and nearly gone (the red burning). The top of the view of each, one
// under another, at two sizes of window: shots/work/lives-<width>.png. And one whole view: shots/work/lives-whole.png.
//   node tools/lives-look.mjs
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted, with the clock stepped by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), out = resolve(here, 'shots/work');
mkdirSync(out, { recursive: true });
const ffmpeg = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  for (const [W, H] of [[1600, 900], [1100, 620]]) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => console.log('pageerror: ' + e.message.slice(0, 300)));
    await page.goto('http://127.0.0.1:5550/?capture&nopad&asleep');
    await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
    await page.evaluate(() => window.lab.step(1 / 60, 100));
    const files = [];
    // each: your life, his, rounds won (you, him), the round, and how long after a blow of `struck` on you it is seen
    for (const [you, foe, wy, wf, round, struck, wait] of [[100, 100, 0, 0, 1, 0, 0.5], [100, 100, 0, 0, 1, 28, 0.12], [48, 31, 1, 0, 2, 0, 1.2], [18, 9, 1, 1, 3, 0, 1.25]]) {
      await page.evaluate(([you, foe, wy, wf, round, struck, wait]) => {
        const L = window.lab, D = L.duel;
        D.you.hp = you; D.foe.hp = foe; D.game.won.you = wy; D.game.won.foe = wf; D.game.round = round;
        L.step(1 / 60, 90);
        if (struck) D.you.hp -= struck;
        L.step(1 / 60, Math.round(wait * 60));
      }, [you, foe, wy, wf, round, struck, wait]);
      const f = resolve(out, `.lives-${files.length}.png`); await page.screenshot({ path: f }); files.push(f);
    }
    const ch = Math.round(H * 0.16);
    ffmpeg(...files.flatMap((f) => ['-i', f]), '-filter_complex', files.map((_, i) => `[${i}]crop=${W}:${ch}:0:0[c${i}]`).join(';') + ';' + files.map((_, i) => `[c${i}]`).join('') + `vstack=inputs=${files.length}`, resolve(out, `lives-${W}.png`));
    if (W === 1600) ffmpeg('-i', files[2], resolve(out, 'lives-whole.png'));
    for (const f of files) rmSync(f);
    console.log(`lives-${W}.png`);
    await page.close();
  }
} finally { await browser.close(); }
