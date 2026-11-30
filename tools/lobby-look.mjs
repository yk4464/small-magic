// Stills of the title's ways in, as they are on Patch: the three choices, waiting for a friend, looking for a rival.
// One sheet: shots/work/lobby.png.   node tools/lobby-look.mjs [http://localhost:5551/duel/]
// Needs Patch's game host and the stand-in play page running (tools/rooms-check.mjs says how). Headless and muted.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), out = resolve(here, 'shots/work'), W = 1120, H = 630, files = [];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const p = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  await p.goto(`${process.argv[2] ?? 'http://localhost:5551/duel/'}?nopad`);
  await p.waitForFunction(() => document.querySelector('iframe')?.src);
  const f = p.frames().find((x) => x !== p.mainFrame());
  await f.waitForFunction(() => window.lab?.ready && document.querySelector('#lobby button'), null, { timeout: 120000 });
  const shot = async () => { await p.waitForTimeout(1500); const file = resolve(out, `.lobby-${files.length}.png`); await p.screenshot({ path: file }); files.push(file); };
  await shot();
  await f.evaluate(() => document.querySelector('#lobby button[data-do=friend]').click());
  await f.waitForFunction(() => window.lab.net.state.phase === 'waiting');
  await f.evaluate(() => document.querySelector('#lobby button[data-do=copy]').click());
  await shot();
  await f.evaluate(() => document.querySelector('#lobby button[data-do=back]').click());
  await f.evaluate(() => document.querySelector('#lobby button[data-do=quick]').click());
  await f.waitForFunction(() => window.lab.net.state.phase === 'waiting');
  await shot();
} finally { await browser.close(); }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((x) => ['-i', x]), '-filter_complex', `[0]crop=${W}:${H * 0.62}:0:${H * 0.38}[a];[1]crop=${W}:${H * 0.62}:0:${H * 0.38}[b];[2]crop=${W}:${H * 0.62}:0:${H * 0.38}[c];[a][b][c]vstack=inputs=3`, resolve(out, 'lobby.png')]);
console.log('lobby.png');
