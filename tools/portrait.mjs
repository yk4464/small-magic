// Takes the wizard's portrait for the duel's lives: his head and shoulders as the game draws him, lit by the meadow's
// sun, into public/people/portrait.webp (kept out of the repository with the figure it is a picture of).
//   node tools/portrait.mjs [--turn 0.5] [--far 0.62] [--up 0.03]
// Runs dist/ as served at http://127.0.0.1:5550/ (npm run serve), headless and muted.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..');
const args = process.argv.slice(2), flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const turn = Number(flag('turn', -0.55)), far = Number(flag('far', 0.62)), up = Number(flag('up', 0.03));
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
const shot = resolve(here, 'shots/work/.portrait.png');
mkdirSync(resolve(here, 'shots/work'), { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
  page.on('pageerror', (e) => console.log('pageerror: ' + e.message.slice(0, 300)));
  await page.goto('http://127.0.0.1:5550/?capture&nopad&noruin&shot&nostaff&still&first&sandbox');
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  await page.evaluate(([turn, far, up]) => {
    const L = window.lab, w = L.wizard, T = L.THREE, p = w.body.position, yaw = Math.atan2(-0.5, -0.66);
    // (he is turned to face the sun, stood as he stands when nothing is asked of him, and looked at from a little to one side)
    // (somewhere the sun reaches him: the nearest such place to where he is)
    let at = [p.x, p.z];
    search: for (let r = 0; r < 40; r += 2) for (let k = 0; k < 12; k++) { const x = p.x + Math.cos(k * 0.524) * r, z = p.z + Math.sin(k * 0.524) * r; if ((L.world.sunAt({ x, y: L.world.ground(x, z) + 1.6, z }) ?? 1) > 0.97 && (L.world.sunAt({ x: x + 0.4, y: L.world.ground(x, z) + 1.2, z: z + 0.4 }) ?? 1) > 0.97) { at = [x, z]; break search; } }
    w.place(at[0], at[1], yaw); w.show('standing idle', 0.9); L.step(0, 1);
    const h = w.bones.Head.getWorldPosition(new T.Vector3()), a = yaw + turn;
    h.y += 0.09 + up;
    L.view([h.x + Math.sin(a) * far, h.y - 0.06, h.z + Math.cos(a) * far], [h.x, h.y, h.z]);
    L.step(0, 1);
  }, [turn, far, up]);
  await page.screenshot({ path: shot });
} finally { await browser.close(); }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', shot, '-vf', 'crop=560:560:40:40,scale=256:256', '-quality', '90', resolve(here, 'public/people/portrait.webp')]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', shot, '-vf', 'crop=560:560:40:40,scale=256:256', resolve(here, 'shots/work/portrait.png')]);
rmSync(shot);
console.log('public/people/portrait.webp (and shots/work/portrait.png to look at)');
