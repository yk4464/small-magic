// Puts the built game (dist/) on Patch and RELEASES it: Patch's publish goes from upload, through its check of the
// files, to live for every player, in one flow. (It once stopped at a test link, and is still named for that.) Run it
// only when the version is meant to go out.
//   node tools/patch-test-link.mjs <owner/slug> [--version x.y.z to carry on one already uploaded] [--with more.json]
// --with: a JSON file of what else the release is made with (recipe, changelog, version, commit, tag).
// It talks to Patch through `pch mcp` (Patch's own tools, signed in as pch is), so no key is read or shown here.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(fileURLToPath(import.meta.url), '..', '..'), dist = resolve(here, 'dist');
const args = process.argv.slice(2), project = args.find((a) => a.includes('/')), at = args.indexOf('--version');
if (!project) throw new Error('Which project? owner/slug');
const more = args.includes('--with') ? JSON.parse(readFileSync(args[args.indexOf('--with') + 1], 'utf8')) : {};
const files = [];
(function walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const f = join(d, e.name); if (e.isDirectory()) walk(f); else { const b = readFileSync(f); files.push({ path: relative(dist, f).split(sep).join('/'), sha256: createHash('sha256').update(b).digest('hex'), size: b.length }); } } })(dist);

// --- Patch's tools, over pch ---
const pch = spawn('pch', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'], shell: process.platform === 'win32' });
let buffer = '', next = 1;
const waiting = new Map();
pch.stdout.on('data', (d) => { buffer += d; let i; while ((i = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1); if (!line) continue; let m; try { m = JSON.parse(line); } catch { continue; } if (m.id !== undefined && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } } });
const ask = (method, params) => new Promise((done) => { const id = next++; waiting.set(id, done); pch.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
const tool = async (name, input) => {
  const r = await ask('tools/call', { name, arguments: input });
  if (r.error) throw new Error(`${name}: ${r.error.message}`);
  const text = r.result.content?.find((c) => c.type === 'text')?.text ?? '';
  try { return JSON.parse(text); } catch { return { text }; }
};
try {
  await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test-link', version: '1' } });
  pch.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  let version = at >= 0 ? args[at + 1] : null, answer;
  if (!version) {
    answer = await tool('publish', { project, files, root: dist, ...more });
    mkdirSync(resolve(here, '.rig'), { recursive: true });
    writeFileSync(resolve(here, '.rig/publish-answer.json'), JSON.stringify(answer, null, 1));
    version = answer.version ?? answer.release?.version;
    const uploads = answer.uploads ?? answer.files ?? [];
    console.log(`version ${version}: stage ${answer.stage}; ${files.length} files, ${uploads.length} to upload; keys of the answer: ${Object.keys(answer).join(', ')}`);
    if (answer.line) console.log(answer.line);
    // (each file Patch needs comes with the command that sends it)
    let sent = 0;
    for (const u of uploads) {
      const cmd = u.curl ?? u.command;
      if (!cmd) { console.log(`no command for ${u.path}: keys ${Object.keys(u).join(', ')}`); continue; }
      execFileSync('bash', ['-c', cmd], { cwd: dist, stdio: ['ignore', 'ignore', 'inherit'] });
      sent++;
    }
    console.log(`sent ${sent}`);
  }
  // (carried on: its files are checked, and it stops at its test, with a link to try it by)
  for (let i = 0; i < 8; i++) {
    answer = await tool('publish', { project, version });
    console.log(`stage ${answer.stage}${answer.line ? `: ${answer.line}` : ''}`);
    if (answer.test_link || answer.stage === 'testing' || answer.stage === 'stopped' || answer.stage === 'ready') break;
  }
  writeFileSync(resolve(here, '.rig/publish-answer.json'), JSON.stringify(answer, null, 1));
  if (answer.test_link) console.log(`test link: ${answer.test_link}`);
  else console.log(`no test link in the answer: keys ${Object.keys(answer).join(', ')}; next: ${answer.next ?? ''}`);
  if (answer.stage === 'stopped') console.log(`stopped: ${answer.code} ${JSON.stringify(answer.findings ?? []).slice(0, 1500)}`);
} finally { pch.kill(); }
