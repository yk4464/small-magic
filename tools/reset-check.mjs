// The sandbox put back with R: things are broken, burnt, frozen and felled; then everything is put back, and it is
// checked that every piece stands where it was raised, no weld is broken, every tree stands, the ground is as it was,
// nothing burns, whoever plays has not been moved, and that it all still stands ten seconds later.
//   node tools/reset-check.mjs [--stills]
// Runs dist/ as served at http://127.0.0.1:5550/ (the sandbox), headless and muted, in real time.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const stills = process.argv.includes('--stills');
if (stills) mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--enable-unsafe-webgpu'] });
let bad = 0;
const check = (ok, what, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? `: ${detail}` : ''}`); if (!ok) bad++; };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const said = [];
  p.on('pageerror', (e) => said.push(e.message.slice(0, 240)));
  await p.goto('http://127.0.0.1:5550/?sandbox&nopad&nomusic');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 180000 });
  await p.mouse.click(640, 360); await p.waitForTimeout(1500);
  const now = () => p.evaluate(() => {
    const L = window.lab, R = L.ruin, d = L.world.state.data; let sum = 0; for (let i = 0; i < d.length; i += 7) sum += d[i];
    const trees = R.memory.trees();
    return { fallen: R.fallen, broken: R.broken, ground: sum, standing: trees.filter((t) => t.state === 'stand').length, trees: trees.length, burning: L.fire.burning, burnt: L.world.trees.filter((t) => t && (t.burnt > 0.01 || t.frost > 0.01)).length, at: [L.walker.feet.x, L.walker.feet.z].map((v) => +v.toFixed(2)), bared: L.world.bared, timeLog: L.time.entries };
  });
  const first = await now();
  check(first.fallen === 0 && first.broken === 0 && first.standing === first.trees, 'the meadow begins whole', JSON.stringify(first));
  // break it: blasts at the keep and the cottage, fire on the grass, frost, and a great gust through the trees
  await p.evaluate(() => {
    const L = window.lab, V = L.THREE.Vector3, g = (x, z) => new V(x, L.ground(x, z) + 2, z);
    L.ruin.blast(g(-22, 17), 9, 3); L.ruin.blast(g(-10, 30), 8, 3); L.ruin.blast(g(22.5, 20.5), 8, 3);
    L.fire.ignite(0, 20, 5, 1); L.world.mark(8, 24, 5, 1, 1);
    for (const [x, z] of [[-5, 10], [5, 30], [15, 5], [-15, 40], [0, 0], [20, 35]]) L.ruin.gust(x, z, 1, 0, 14, 1);
  });
  await p.waitForTimeout(6000);
  const broke = await now();
  check(broke.fallen > 100 && broke.broken > 50 && broke.standing < broke.trees && broke.ground !== first.ground, 'then it is broken, burnt and felled', JSON.stringify(broke));
  if (stills) await p.screenshot({ path: 'shots/reset-1-broken.jpg', quality: 85 });
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(1000);
  const soon = await now();
  await p.waitForTimeout(3000);
  const back = await now();
  check(back.fallen === 0, 'R: every piece is where it was raised', `${back.fallen} are not`);
  check(back.broken === 0, 'no weld is broken', `${back.broken}`);
  check(back.standing === back.trees && back.burnt === 0, 'every tree stands, unburnt', `${back.standing} of ${back.trees}; ${back.burnt} marked`);
  check(back.ground === first.ground && back.burning === 0 && back.bared === 0, 'the ground is as it was, and nothing burns', JSON.stringify({ ground: back.ground, was: first.ground, burning: back.burning, bared: back.bared }));
  check(back.at[0] === broke.at[0] && back.at[1] === broke.at[1], 'whoever plays has not been moved', `${broke.at} to ${back.at}`);
  if (stills) await p.screenshot({ path: 'shots/reset-2-back.jpg', quality: 85 });
  await p.waitForTimeout(10000);
  const later = await now();
  check(later.fallen === 0 && later.broken === 0, 'and ten seconds later it all still stands', JSON.stringify({ fallen: later.fallen, broken: later.broken }));
  check(soon.timeLog <= 2, 'time has nothing from before to go back to', `${soon.timeLog} entries a second after, where there were ${broke.timeLog}`);
  // and it can be broken again, and put back again
  await p.evaluate(() => { const L = window.lab; L.ruin.blast(new L.THREE.Vector3(-22, L.ground(-22, 17) + 2, 17), 9, 3); });
  await p.waitForTimeout(4000);
  const again = await now();
  await p.keyboard.press('KeyR'); await p.waitForTimeout(4000);
  const back2 = await now();
  check(again.fallen > 50 && back2.fallen === 0 && back2.broken === 0, 'broken again and put back again', `${again.fallen} fell; ${back2.fallen} left, ${back2.broken} broken`);
  check(said.length === 0, 'no errors', [...new Set(said)].slice(0, 3).join(' ; '));
  console.log(bad ? `${bad} FAILED` : 'all pass');
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
