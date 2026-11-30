// Checks Patch's rooms as a game would use them, against Patch's own game host run on this PC, with two players in
// two separate browsers: making a room, joining it by its code, who is in it and who hosts, messages both ways and how
// long they take, the room's clock, the room's data, what happens past the rate limit, quick match, direct links
// (not to be had on this PC: they need Patch's relay), and the host moving when the host leaves.
//   node tools/rooms-check.mjs [http://localhost:5551/roomcheck/]
// Needs both running: Patch's game host (`PATCH_DEV_STORAGE_DIR=<store> PORT=8791 FRAME_ANCESTORS=http://localhost:5551
// node <patch>/product/apps/game-host/scripts/dev.mjs`, with a game at <store>/games/<site>/<release>/ and its release's
// name in <store>/games/<site>/current), and the stand-in play page that frames it (tools/play-page.mjs): a game only has
// `window.patch` inside the play page. Headless and muted.
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const url = process.argv[2] ?? 'http://localhost:5551/roomcheck/';
// (a player: the game's own frame inside a play page, in a browser of its own)
const open = async (at = url) => { const p = await (await browser.newContext()).newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 200))); await p.goto(at); await p.waitForFunction(() => document.querySelector('iframe')?.src); const f = p.frames().find((x) => x !== p.mainFrame()); await f.waitForFunction(() => window.patch?.rooms, null, { timeout: 20000 }); return f; };
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio'] });
const say = (what, v) => console.log(`${what}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
try {
  // (two contexts: nothing shared between them, so they are two players)
  const [a, b] = await Promise.all([open(), open()]);
  say('window.patch has', await a.evaluate(() => Object.keys(window.patch).concat(Object.getOwnPropertyNames(Object.getPrototypeOf(window.patch)).filter((k) => k !== 'constructor')).join(', ')));
  say('who is playing (nobody is signed in here)', await a.evaluate(async () => await window.patch.getPlayer()));
  say('what it was opened with', await a.evaluate(async () => await window.patch.getLaunch()));

  // A makes a room for two; B joins it by its code
  const made = await a.evaluate(async () => {
    const r = window.r = await window.patch.rooms.create({ max: 2 });
    window.got = []; window.events = [];
    r.on('message', (m, from, at) => { window.got.push({ m, from, at, t: performance.now() }); if (m.ping !== undefined) r.send({ pong: m.ping }, { to: from }); });
    for (const e of ['join', 'leave', 'host', 'data', 'link', 'close', 'error']) r.on(e, (x) => window.events.push([e, x?.code ?? x?.id ?? x]));
    return { code: r.code, me: r.me, max: r.max, keep: r.keep, isHost: r.isHost, has: Object.keys(r).join(', ') };
  });
  say('A made a room', made);
  const joined = await b.evaluate(async (code) => {
    const r = window.r = await window.patch.rooms.join(code);
    window.got = []; window.events = []; window.pongs = [];
    r.on('message', (m, from, at) => { if (m.pong !== undefined) window.pongs.push(performance.now() - m.pong); else window.got.push({ m, from, at }); });
    for (const e of ['join', 'leave', 'host', 'data', 'link', 'close', 'error']) r.on(e, (x) => window.events.push([e, x?.code ?? x?.id ?? x]));
    return { me: r.me, isHost: r.isHost, host: r.host, players: r.players };
  }, made.code);
  say('B joined it', joined);
  await a.waitForTimeout(300);
  say('A was told', await a.evaluate(() => ({ events: window.events, players: window.r.players.length })));

  // messages there and back, twenty a second for three seconds: how long a round trip takes
  await b.evaluate(async () => { for (let i = 0; i < 60; i++) { window.r.send({ ping: performance.now() }); await new Promise((r) => setTimeout(r, 50)); } await new Promise((r) => setTimeout(r, 300)); });
  say('there and back, 60 messages at 20 a second', await b.evaluate(() => { const p = window.pongs.slice().sort((x, y) => x - y); return `${p.length} came back; middle ${p[Math.floor(p.length / 2)]?.toFixed(1)} ms, slowest ${p[p.length - 1]?.toFixed(1)} ms`; }));
  // the room's clock on each
  const [na, nb] = await Promise.all([a.evaluate(() => window.r.now()), b.evaluate(() => window.r.now())]);
  say("the room's clock, A against B", `${Math.abs(na - nb).toFixed(0)} ms apart (asked one after the other)`);
  // the room's data: only the host's to set
  await a.evaluate(() => window.r.setData({ round: 1, arena: 'meadow' }));
  await b.waitForTimeout(200);
  say("B has the room's data", await b.evaluate(() => window.r.data));
  say('B setting it', await b.evaluate(() => { try { window.r.setData({ x: 1 }); return 'allowed'; } catch (e) { return `refused: ${e.code}`; } }));
  // past the limit: 150 at once
  await b.evaluate(() => { window.events.length = 0; for (let i = 0; i < 150; i++) window.r.send({ burst: i }); });
  await a.waitForTimeout(600);
  say('150 messages sent at once', `${await a.evaluate(() => window.got.filter((g) => g.m.burst !== undefined).length)} arrived; B was told ${await b.evaluate(() => JSON.stringify([...new Set(window.events.map((e) => e.join(' ')))]))}`);
  say('a message too big (20 KB)', await b.evaluate(() => { try { window.r.send({ big: 'x'.repeat(20000) }); return 'sent'; } catch (e) { return `refused: ${e.code}`; } }));
  // a direct link
  say('a direct link, B to A', await b.evaluate(async () => { try { const l = await Promise.race([window.r.link(window.r.players.find((p) => p.id !== window.r.me.id).id), new Promise((_, no) => setTimeout(() => no({ code: 'no answer in 8 s' }), 8000))]); return `open with ${l.id}`; } catch (e) { return `none: ${e.code}`; } }));
  // the invite link
  say('an invite', await a.evaluate(async () => { try { return await Promise.race([window.r.invite(), new Promise((r) => setTimeout(() => r('no answer in 3 s (nothing to copy it: not on the play page)'), 3000))]); } catch (e) { return `refused: ${e.code}`; } }));
  // the host leaves: B hosts
  await a.evaluate(() => window.r.leave());
  await b.waitForTimeout(400);
  say('A left; B', await b.evaluate(() => ({ isHost: window.r.isHost, players: window.r.players.length, events: window.events.filter((e) => e[0] === 'leave' || e[0] === 'host') })));
  await b.evaluate(() => window.r.leave());
  // quick match: both ask, a moment apart, and should meet
  const qa = await a.evaluate(async () => { const r = window.r = await window.patch.rooms.quickMatch({ max: 2 }); return r.code; });
  const qb = await b.evaluate(async () => { const r = window.r = await window.patch.rooms.quickMatch({ max: 2 }); return { code: r.code, players: r.players.length }; });
  say('quick match', `A in ${qa}, B in ${qb.code} with ${qb.players} players: ${qa === qb.code ? 'together' : 'NOT together'}`);
  // an invite link, opened: the game is handed its room
  const d = await open(`${url}?room=${made.code}`);
  say('a game opened from an invite link is handed', await d.evaluate(async () => await window.patch.getLaunch()));
  // a third player finds it full
  const c = await open();
  say('a third joining the full room by its code', await c.evaluate(async (code) => { try { await window.patch.rooms.join(code); return 'let in'; } catch (e) { return `refused: ${e.code}`; } }, qa));
  say('a third asking for a quick match', await c.evaluate(async (code) => { const r = await window.patch.rooms.quickMatch({ max: 2 }); return r.code === code ? 'put in the full room' : `given a room of their own (${r.players.length} in it)`; }, qa));
} finally { await browser.close(); }
