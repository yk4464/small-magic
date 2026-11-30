// The Cleave cast across a building, frame by frame, with stills (shots/cleave-*.jpg): the stroke being drawn, the
// instant (white line, two colours, turned about, black with streaks, fading back), the rings, and the halves sliding
// and falling. Prints what was cut and how much fell, and any error.
//   node tools/cleave-look.mjs [keep|cottage|mill|abbey] [width] [--tilt=degrees] [--from=x,z]
// Runs dist/ as served at http://127.0.0.1:5550/ (the sandbox), headless and muted, with the clock stepped by hand.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
mkdirSync('shots', { recursive: true });
const args = process.argv.slice(2), flag = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const plain = args.filter((a) => !a.startsWith('--'));
const site = plain[0] ?? 'keep', W = Number(plain[1] ?? 1600), H = Math.round(W * 9 / 16), tilt = Number(flag('tilt', '0'));
const SITES = { keep: [-22, 17], cottage: [-10, 30], mill: [22.5, 20.5], abbey: [27, 42] };
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--enable-unsafe-webgpu'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|GPU stall/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await p.goto('http://127.0.0.1:5550/?sandbox&capture&nopad&nomusic${process.argv.includes("--first") ? "&first" : ""}');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 180000 });
  const ready = await p.evaluate(({ site, SITES, from, tilt }) => {
    const L = window.lab, [sx, sz] = SITES[site];
    for (const id of ['hint', 'spells', 'title', 'note', 'reset-tip']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
    // stand off from the building, looking at its middle
    const [fx, fz] = from ? from.split(',').map(Number) : [sx + 18, sz - 22];
    L.teleport(fx, fz, sx, sz);
    L.step(1 / 60, 30);
    L.spells.select(8);
    L.step(1 / 60, 10);
    // aim: at the building's middle, a few metres up
    // (teleport faces it; the pitch is found by trying, whichever way the walker counts it)
    const T = L.THREE, eye = L.camera.position.clone(), target = new T.Vector3(sx, L.ground(sx, sz) + 4, sz), want = target.clone().sub(eye).normalize().y, dir = new T.Vector3();
    for (let k = 0; k < 12; k++) { L.step(1 / 600, 1); L.camera.getWorldDirection(dir); const e = want - dir.y; L.walker.pitch += 0.05; L.step(1 / 600, 1); const d2 = new T.Vector3(); L.camera.getWorldDirection(d2); const g = (d2.y - dir.y) / 0.05; L.walker.pitch -= 0.05; if (Math.abs(g) > 1e-4) L.walker.pitch += e / g; }
    L.step(1 / 60, 2);
    return { has: Boolean(L.spells.cleave), ruin: Boolean(L.ruin), eye: eye.toArray().map((x) => +x.toFixed(1)) };
  }, { site, SITES, from: flag('from', null), tilt });
  console.log('ready', JSON.stringify(ready));
  const shot = (name) => p.screenshot({ path: `shots/cleave-${name}.jpg`, quality: 88 });
  // the stroke: swept from 22 degrees left of the building to 22 right (tilted as asked), drawn over 0.5 s
  await p.evaluate(({ tilt }) => {
    const L = window.lab, T = L.THREE;
    window.__dirs = [];
    const yaw0 = L.walker.yaw, pitch0 = L.walker.pitch, span = 0.38, tl = (tilt * Math.PI) / 180;
    // (the view is on the building. A press takes the brush out; it is carried to where the stroke begins; a second
    // press draws, and the brush is swept across)
    const C = L.spells.cleave;
    L.spells.press(); L.step(1 / 60, 2); L.spells.release(); L.step(1 / 60, 14);
    C.steer(-span * 0.5, -Math.sin(tl) * span * 0.5); L.step(1 / 60, 8);
    window.__aim = () => document.getElementById('cut-tip')?.hidden === false;
    let was = 0;
    window.__sweep = (u) => { C.steer((u - was) * span, Math.sin(tl) * (u - was) * span); was = u; };
  }, { tilt });
  await shot('0-aim');
  console.log('aimed:', JSON.stringify(await p.evaluate(() => ({ phase: window.lab.spells.cleave.phase, pace: +window.lab.spells.cleave.pace.toFixed(2), fov: +window.lab.camera.fov.toFixed(1), tip: window.__aim() }))));
  await p.evaluate(() => { window.lab.spells.press(); window.lab.step(1 / 60, 1); });
  for (let i = 1; i <= 30; i++) {
    await p.evaluate((u) => { window.__sweep(u); window.lab.step(1 / 60, 1); }, i / 30);
    if (i === 15) await shot('1-drawing');
  }
  await shot('2-drawn');
  const before = await p.evaluate(() => ({ broken: window.lab.ruin.broken, fallen: window.lab.ruin.fallen }));
  await p.evaluate(() => { window.lab.spells.release(); window.lab.step(1 / 60, 1); });
  // the instant, frame by frame, then the halves
  const frames = [[1, '03-written'], [3, '04-written2'], [5, '04b-written3'], [7, '05-duo'], [9, '06-duo2'], [11, '07-flash'], [13, '08-dark'], [15, '09-dark2'], [17, '10-dark3'], [19, '11-dark4'], [21, '12-flash2'], [23, '13-back'], [25, '14-back2'], [29, '15-rings'], [31, '16-rings2'], [33, '17-rings3'], [35, '17b-burst'], [36, 'd34'], [37, '18-wave'], [38, 'd36'], [39, 'd37'], [40, '18b-wave2'], [41, 'd39'], [42, 'd40'], [44, 'd42'], [46, '19-trail'], [62, '20-thrown'], [92, '21-hanging'], [152, '22-falling'], [302, '23-after']];
  let at = 1;
  for (const [f, name] of frames) {
    await p.evaluate((n) => window.lab.step(1 / 60, n), f - at); at = f;
    const s = await p.evaluate(() => ({ phase: window.lab.spells.cleave.phase, mode: window.lab.spells.cleave.post.mode, pace: window.lab.spells.cleave.pace }));
    await shot(name);
    console.log(`frame ${f}: ${name} phase ${s.phase} mode ${s.mode} pace ${s.pace.toFixed(2)}`);
  }
  const after = await p.evaluate(() => ({ broken: window.lab.ruin.broken, fallen: window.lab.ruin.fallen, stats: window.lab.spells.cleave.stats }));
  console.log('cut:', JSON.stringify(after.stats), `welds broken ${before.broken} -> ${after.broken}, blocks moved ${before.fallen} -> ${after.fallen}`);
  console.log(errors.length ? `errors: ${[...new Set(errors)].join(' | ')}` : 'no errors');
} finally { await b.close(); }
