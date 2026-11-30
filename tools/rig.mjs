// Online play on this PC, in one command: puts the built game (dist/) where Patch's own game host looks for games,
// runs that game host (for its rooms), and runs the stand-in play page that frames the game as Patch's play page does.
//   npm run build, then: node tools/rig.mjs        then open http://localhost:5551/duel/ in two browser windows
// Run it again after each build: it copies dist/ afresh. Players here are guests (nobody is signed in), so rooms work
// and direct links do not: those need Patch itself.
// Needs a checkout of Patch with its game host's packages installed: PATCH_REPO, or C:/Users/drini/src/patch. Nothing
// is written there: the game host is run from .rig/ here, which is kept out of the repository.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(fileURLToPath(import.meta.url), '..', '..'), rig = resolve(here, '.rig'), games = resolve(rig, 'store/games/duel');
const host = resolve(process.env.PATCH_REPO ?? 'C:/Users/drini/src/patch', 'product/apps/game-host/scripts/dev.mjs');
if (!existsSync(resolve(here, 'dist/index.html'))) throw new Error('No dist/: npm run build first');
if (!existsSync(host)) throw new Error(`No game host at ${host}: set PATCH_REPO to a checkout of Patch`);
rmSync(resolve(games, 'r1'), { recursive: true, force: true });
mkdirSync(games, { recursive: true });
cpSync(resolve(here, 'dist'), resolve(games, 'r1'), { recursive: true });
writeFileSync(resolve(games, 'current'), 'r1');
const run = (file, args, env = {}) => spawn(process.execPath, [file, ...args], { cwd: rig, env: { ...process.env, ...env }, stdio: 'inherit' });
const a = run(host, [], { PATCH_DEV_STORAGE_DIR: './store', PORT: '8791', FRAME_ANCESTORS: 'http://localhost:5551' });
const b = run(resolve(here, 'tools/play-page.mjs'), ['5551', '8791']);
for (const p of [a, b]) p.on('exit', () => { a.kill(); b.kill(); process.exit(); });
console.log('Online play here: http://localhost:5551/duel/  (open it in two windows)');
