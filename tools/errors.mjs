// Loads the built page headless and muted and prints whatever it complains of while loading, and whether it got ready.
//   node tools/errors.mjs ["?query"]
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'] });
try {
  const p = await b.newPage();
  p.on('console', (m) => { if (!/GPU stall|404/.test(m.text())) console.log(m.type(), m.text().slice(0, 600)); });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300), (e.stack ?? '').split('\n').slice(0, 4).join(' | ').slice(0, 500)));
  await p.goto(`http://127.0.0.1:5550/${process.argv[2] ?? '?capture&nopad&noruin&shot'}`);
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 30000 }).catch(() => {});
  console.log('ready', await p.evaluate(() => Boolean(window.lab?.ready)));
} finally { await b.close(); }
