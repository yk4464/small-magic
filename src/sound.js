// Sound. Every sound here is built from layers at the moment it is wanted. The first spells, footsteps and the place
// have a part made in code: tones, noise shaped by filters, and the room they are heard in. Over those, where the
// files are there, go recordings (public/audio, cut by tools/sounds.mjs; a game without them still sounds, thinner).
// The Cleave, Gather, most of the duel's sounds, and the menus use recordings.
//
// What everything passes through, in order: the world's sounds are mixed, hushed for the instant a blast lands,
// dulled as ears are after one, pressed so that nothing clips, and let out. Two rooms are sent to: the air round
// about (a short wide tail) and the hills (the same sound come back late and dull).
//
// Nothing here is timed by the page's clock. A sound is asked for at a time on the sound card's own clock, so that
// what belongs together lands together whatever the frame rate; and the same code can be run with no sound card at
// all, as fast as it will go, to write down what would have been heard (`offline`, for films of the game).
import { FALL, HEIGHTS } from './blast.js';
import { SHUT } from './hole.js';
import { BOB } from './player.js';
import { SITES } from './structures.js';
import { CLOCK_REST, CLOCK_RELEASE, STOP_TRANSITION, TIME_BEAT } from './time-visual.js';

// The rate the sound is made at. A sound card may run at another (44.1 kHz is common, a headset on a call far lower):
// the browser is asked for this one all the same and converts, so it sounds as it was made. If it will not, the
// sound is made at whatever rate it gives: everything written by hand below is written at the context's own rate,
// which a convolver insists on.
const WANTED = 48000;
// the six notes the circles of a blast are written to, lowest circle first
const NOTES = [110.0, 130.81, 146.83, 164.81, 196.0, 220.0];
const SPELL_NOTES = ['fire', 'frost', 'wind', 'growth', 'explosion', 'singularity', 'tornado', 'time'];
const RECORDINGS = 'audio/';

// 声部依次记录波形、频率起点、频率终点和峰值音量。噪声声部另带滤波器 Q 值。
const ARCANE = {
  wardBrush: {
    begin: { length: 0.36, attack: 0.10, notes: [['sine', 660, 990, 0.21], ['sine', 995, 1490, 0.09]], air: 0.32 },
    tile: { length: 0.15, attack: 0.008, notes: [['triangle', 970, 782, 0.15]], noise: ['white', 2400, 1400, 0.16, 2.3], interval: 0.07 },
    seal: { length: 0.64, attack: 0.025, notes: [['sine', 440, 520, 0.30], ['triangle', 880, 1038, 0.14]], noise: ['pink', 850, 2500, 0.30, 1.1], air: 0.45 },
    hit: { length: 0.29, attack: 0.006, notes: [['triangle', 590, 260, 0.27], ['sine', 1295, 1198, 0.16]], noise: ['white', 2700, 1050, 0.37, 1.6], interval: 0.09 },
    break: { length: 0.57, attack: 0.004, notes: [['triangle', 430, 105, 0.28], ['sine', 1820, 420, 0.15]], noise: ['white', 3500, 450, 0.74, 1.2], air: 0.43 },
    fade: { length: 0.38, attack: 0.065, notes: [['sine', 1120, 680, 0.12]], noise: ['pink', 2700, 950, 0.20, 1.3] },
  },
  purple: {
    begin: { length: 0.56, attack: 0.24, notes: [['sine', 82, 143, 0.28], ['triangle', 181, 260, 0.17]], noise: ['pink', 300, 1100, 0.30, 1.8], air: 0.35 },
    merge: { length: 0.4, attack: 0.18, notes: [['sine', 220, 84, 0.47], ['triangle', 460, 159, 0.20]], noise: ['white', 2200, 480, 0.35, 2.2], air: 0.38 },
    fire: { length: 0.59, attack: 0.012, notes: [['sawtooth', 115, 40, 0.25], ['sine', 67, 39, 0.70]], noise: ['pink', 2600, 240, 0.90, 0.9], air: 0.32, hills: 0.28 },
    impact: { length: 0.83, attack: 0.007, notes: [['sine', 69, 30, 0.88], ['triangle', 148, 42, 0.35]], noise: ['brown', 430, 71, 1.05, 0.8], air: 0.28, hills: 0.40 },
    end: { length: 0.50, attack: 0.075, notes: [['sine', 204, 100, 0.24]], noise: ['pink', 1100, 260, 0.20, 1.2], air: 0.30 },
  },
  shrine: {
    begin: { length: 0.56, attack: 0.15, notes: [['sine', 196, 207, 0.23], ['triangle', 293, 312, 0.15]], noise: ['pink', 440, 1150, 0.27, 1.7], air: 0.45 },
    open: { length: 0.86, attack: 0.035, notes: [['sine', 196, 147, 0.39], ['triangle', 413, 391, 0.25]], noise: ['pink', 1300, 345, 0.60, 1.3], air: 0.55, hills: 0.27 },
    slash: { length: 0.23, attack: 0.011, notes: [['triangle', 1530, 815, 0.17]], noise: ['white', 4900, 1060, 0.52, 2.1], interval: 0.095, air: 0.28 },
    end: { length: 0.78, attack: 0.08, notes: [['sine', 391, 294, 0.22], ['sine', 293, 196, 0.17]], air: 0.62 },
  },
  giant: {
    wake: { length: 0.94, attack: 0.24, notes: [['triangle', 48, 96, 0.33], ['sine', 76, 98, 0.27]], noise: ['brown', 160, 670, 0.64, 1.7], air: 0.34, hills: 0.28 },
    windup: { length: 0.46, attack: 0.20, notes: [['triangle', 81, 132, 0.24]], noise: ['pink', 330, 2300, 0.68, 0.85], air: 0.25 },
    hit: { length: 0.78, attack: 0.006, notes: [['sine', 74, 32, 0.73], ['triangle', 210, 71, 0.27]], noise: ['brown', 520, 97, 1.05, 1.0], air: 0.25, hills: 0.42 },
    blocked: { length: 0.42, attack: 0.007, notes: [['triangle', 260, 170, 0.36], ['sine', 1580, 1510, 0.27]], noise: ['white', 1850, 680, 0.51, 1.8], air: 0.40 },
    down: { length: 1.02, attack: 0.03, notes: [['sine', 59, 28, 0.85], ['triangle', 126, 54, 0.27]], noise: ['brown', 240, 63, 0.95, 1.0], hills: 0.42 },
    step: { length: 0.27, attack: 0.008, notes: [['sine', 64, 38, 0.39]], noise: ['brown', 330, 100, 0.55, 1.2], interval: 0.14, hills: 0.14 },
  },
};

export function createSound({ offline = 0 } = {}) {
  const AC = window.AudioContext ?? window.webkitAudioContext;
  let ctx;
  if (offline) ctx = new OfflineAudioContext(2, Math.ceil(offline * WANTED), WANTED);
  else { try { ctx = new AC({ latencyHint: 'interactive', sampleRate: WANTED }); } catch { ctx = new AC({ latencyHint: 'interactive' }); } }
  const RATE = ctx.sampleRate;
  const t = () => ctx.currentTime;
  const R = Math.random;
  const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const F = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const O = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; };
  const P = (pan = 0) => { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); return p; };
  /** Joins them in a row; gives back the last. */
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };
  /** A value over time: [[seconds after `at`, value], ...], in straight lines, or falling away as sounds do (`curve`). */
  const env = (param, at, points, curve = false) => {
    param.cancelScheduledValues(at);
    param.setValueAtTime(points[0][1], at + points[0][0]);
    for (let i = 1; i < points.length; i++) {
      if (curve && points[i][1] > 0 && points[i - 1][1] > 0) param.exponentialRampToValueAtTime(points[i][1], at + points[i][0]);
      else param.linearRampToValueAtTime(points[i][1], at + points[i][0]);
    }
  };

  // ---- what everything passes through
  const mix = G(1), hush = G(1), ears = F('lowpass', 20000, 0.5), pre = G(0.5), press = ctx.createDynamicsCompressor(), soft = ctx.createWaveShaper(), out = G(0.9);
  Object.assign(press.threshold, { value: -6 }); Object.assign(press.knee, { value: 6 }); Object.assign(press.ratio, { value: 8 }); Object.assign(press.attack, { value: 0.003 }); Object.assign(press.release, { value: 0.3 });
  soft.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(((i - 1024) / 1024) * 1.5) / Math.tanh(1.5));
  soft.oversample = '2x';
  chain(mix, hush, ears, pre, press, soft, out, ctx.destination);
  // (the ringing of ears is not dulled with the rest: it is inside the head)
  const ringing = G(1); ringing.connect(pre);
  // (what tells you a spell has landed is inside the head too, and louder things do not press it down; the world
  // steps back for the moment of it: `duck`)
  // (it has a squeeze of its own, so that its parts together never go over; and with the world stepped back, the two never do)
  const head = G(1), headPress = ctx.createDynamicsCompressor(), headSoft = ctx.createWaveShaper();
  Object.assign(headPress.threshold, { value: -10 }); Object.assign(headPress.knee, { value: 4 }); Object.assign(headPress.ratio, { value: 10 }); Object.assign(headPress.attack, { value: 0.002 }); Object.assign(headPress.release, { value: 0.15 });
  headSoft.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(((i - 1024) / 1024) * 1.5) / Math.tanh(1.5));
  const headOut = G(0.6);
  chain(head, headPress, headSoft, headOut, ctx.destination);
  // (a menu's sounds are nobody's and nowhere: they are heard as they are, whatever the world is doing)
  const ui = G(1); ui.connect(ctx.destination);
  const duck = (at, to, lasts) => env(hush.gain, at, [[0, 1], [0.012, to], [lasts * 0.55, to], [lasts, 1]]);
  // (what is always there, wind and the like, steps back for what is loud)
  const beds = G(1); beds.connect(mix);

  // the air round about: a burst of noise dying away, duller as it dies, with a few early returns
  const room = ctx.createConvolver(), roomIn = G(1);
  {
    const n = Math.floor(RATE * 3.2), b = ctx.createBuffer(2, n, RATE);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) { const s = i / RATE; lp += (0.03 + 0.55 * Math.exp(-s * 1.6)) * (R() * 2 - 1 - lp); d[i] = lp * Math.exp(-s * 2.1) * Math.min(1, s / 0.01); }
      for (let k = 0; k < 7; k++) { const at = Math.floor(RATE * (0.018 + 0.14 * R())); d[at] += (R() < 0.5 ? -1 : 1) * (0.9 - 0.08 * k); }
    }
    room.buffer = b;
  }
  chain(roomIn, room, G(0.8), mix);
  // the hills: it comes back, late and dull, and comes back again fainter
  const hillsIn = G(1), far = ctx.createDelay(2), farLow = F('lowpass', 1250, 0.5);
  far.delayTime.value = 0.71;
  chain(hillsIn, far, farLow, G(0.85), mix); chain(farLow, G(0.34), far);

  // ---- what sounds are made of
  const noises = {};
  for (const kind of ['white', 'pink', 'brown']) {
    const n = Math.floor(RATE * 3), b = ctx.createBuffer(2, n, RATE);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const w = R() * 2 - 1;
        if (kind === 'white') d[i] = w;
        else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.24; }
        else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      }
    }
    noises[kind] = b;
  }
  const noise = (kind, at, until) => { const s = ctx.createBufferSource(); s.buffer = noises[kind]; s.loop = true; s.start(at, R() * 2.5); if (until) s.stop(until); return s; };
  // a click with a little body: an ember, a grain of what falls
  const grain = ctx.createBuffer(1, Math.floor(RATE * 0.04), RATE);
  { const d = grain.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.exp(-i / (RATE * 0.006)); }
  /** A slow uneven swell on a level: so that what burns and what rumbles is never still. */
  const waver = (node, at, until, rates, depth) => { for (const r of rates) { const l = O('sine', r * (0.9 + 0.2 * R())); chain(l, G(depth / rates.length), node.gain); l.start(at); if (until) l.stop(until); } };
  /** Where a sound goes: the world, and how much of it to the air and to the hills. */
  const send = (node, { air = 0, hills = 0, to = mix } = {}) => { node.connect(to); if (air) chain(node, G(air), roomIn); if (hills) chain(node, G(hills), hillsIn); return node; };

  // ---- recordings
  const buffers = {};
  let loaded = false;
  const ready = (async () => {
    let names = [];
    // (?bare: as a copy of the repo sounds, with no recordings)
    if (!new URLSearchParams(location.search).has('bare')) try { const r = await fetch(`${RECORDINGS}manifest.json`); if (r.ok) names = await r.json(); } catch { /* none: all of it is made here */ }
    await Promise.all(names.map(async (name) => {
      try { const r = await fetch(`${RECORDINGS}${name}.ogg`); if (r.ok) buffers[name] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* that one is done without */ }
    }));
    await Promise.all([1, 2, 3, 4, 5].map(async (i) => { try { const r = await fetch(`sfx/step${i}.ogg`); if (r.ok) buffers[`free${i}`] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* none */ } }));
    // (turned round now, not in the middle of a spell)
    // (said once, where an agent or a person looking will see it; not an error)
    if (!names.length) console.info('Sound: playing with no recordings, only what is made in code. MISSING_ASSETS.md in the repo says what the published game adds and how to get it: node tools/sounds.mjs fetch');
    for (const name of ['slam', 'deep', 'boom', 'far', 'tail']) turned(name);
    loaded = true;
    bedsBegin();
  })();
  const back = {};
  /** A recording turned round, so that it swells to where it began. */
  const turned = (name) => {
    const b = buffers[name];
    if (!b) return null;
    if (!back[name]) { const r = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) r.getChannelData(c).set(Float32Array.from(b.getChannelData(c)).reverse()); back[name] = r; }
    return back[name];
  };
  /** Plays a recording, if it is there. */
  function play(name, { at = t(), gain = 1, rate = 1, pan = 0, low = 0, air = 0, hills = 0, to = mix, loop = false, fadeIn = 0, shape = null, rev = false, from = 0, bend = null, high = 0 } = {}) {
    const b = rev ? turned(name) : buffers[name];
    if (!b) return null;
    const s = ctx.createBufferSource(), g = G(gain);
    s.buffer = b; s.playbackRate.value = rate; s.loop = loop;
    if (fadeIn) env(g.gain, at, [[0, 0], [fadeIn, gain]]);
    // (`shape`: how its level goes, as parts of `gain` over seconds, falling away as sounds do)
    if (shape) env(g.gain, at, shape.map(([s, v]) => [s, Math.max(v * gain, 0.0001)]), true);
    // (`low`: nothing above this is let through; `high`: nothing below)
    const cut = low ? chain(s, F('lowpass', low, 0.5)) : s;
    send(chain(high ? chain(cut, F('highpass', high, 0.5)) : cut, g, P(pan)), { air, hills, to });
    // (`bend`: [how many times slower it ends, over how many seconds]: as a record does when its power is cut)
    if (bend) env(s.playbackRate, at, [[0, rate], [bend[1], rate / bend[0]]], true);
    s.start(at, loop ? R() * b.duration : from);
    s.level = g;
    return s;
  }

  // ---- who hears
  const eye = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  /** How a place is heard from where they stand: how far, how much to one side, and how near (1 beside them, 0 far off). */
  function hear(p) {
    const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz);
    return { d, pan: d > 0.5 ? ((dx * eye.rx + dz * eye.rz) / d) * Math.min(1, d / 8) : 0, near: Math.max(0, 1 - d / 110) };
  }

  const arcaneVoices = [], arcaneLast = new Map();
  const unit = (value) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  function arcaneCue(kind, o) {
    const what = kind === 'giant' ? ({ rise: 'wake', swing: 'windup' }[o?.what] ?? o?.what) : o?.what;
    if (!Object.hasOwn(ARCANE[kind], what)) return;
    const event = ARCANE[kind][what], now = t(), last = arcaneLast.get(event) ?? -Infinity;
    if (now - last < (event.interval ?? 0.05)) return;
    const x = o.p?.x ?? o.p?.[0], z = o.p?.z ?? o.p?.[2];
    const h = Number.isFinite(x) && Number.isFinite(z) ? hear({ x, z }) : { d: 0, near: 1, pan: 0 };
    if (h.near <= 0) return;
    for (let i = arcaneVoices.length - 1; i >= 0; i--) if (arcaneVoices[i] <= now) arcaneVoices.splice(i, 1);
    if (arcaneVoices.length >= (event.interval ? 8 : 12)) return;

    const strength = unit(o.energy ?? o.charge ?? o.power), count = unit(o.count / 12);
    const pitch = (0.96 + R() * 0.08) * (1 + 0.24 * strength + 0.08 * count);
    const at = now + Math.min(0.16, h.d / 343);
    const { length, attack } = event;
    const gain = (0.50 + 0.37 * strength + 0.13 * count) * h.near ** 1.25 / (1 + (h.d / 32) ** 2);
    const bus = G(gain);
    send(chain(bus, P(h.pan)), { air: event.air ?? 0.16, hills: event.hills });
    arcaneLast.set(event, now);
    arcaneVoices.push(at + length + 0.02);

    const shape = (peak) => {
      const e = G(0);
      env(e.gain, at, [[0, 0.0001], [attack, peak], [length, 0.0001]], true);
      e.connect(bus);
      return e;
    };
    for (const [wave, from, to, peak] of event.notes) {
      const osc = O(wave, from * pitch);
      env(osc.frequency, at, [[0, from * pitch], [length * 0.78, to * pitch]], true);
      osc.connect(shape(peak));
      osc.start(at);
      osc.stop(at + length + 0.02);
    }
    if (event.noise) {
      const [kind, from, to, peak, q] = event.noise;
      const band = F('bandpass', from * pitch, q);
      env(band.frequency, at, [[0, from * pitch], [length * 0.82, to * pitch]], true);
      chain(noise(kind, at, at + length + 0.02), band, shape(peak));
    }
  }

  // ---- what is always there: wind over open ground
  function bedsBegin() {
    const at = t(), low = F('lowpass', 420, 0.6), g = G(0.04);
    chain(noise('pink', at), low, g, beds);
    const l = O('sine', 0.07); chain(l, G(170), low.frequency); l.start(at);
    waver(g, at, undefined, [0.11, 0.23], 0.03);
    play('wind', { at, gain: 0.45, loop: true, to: beds, fadeIn: 2 });
  }

  // ---- the blast
  // While it is gathered: a low drone that climbs and opens and begins to shake and tear, the ground under it, a beat
  // that quickens, tones and hiss climbing, air drawn in, light gathering high up, and a stroke of magic as each
  // circle is written. As it falls: all of that snatched away, one falling line, the
  // circles ringing as the spark passes them. Then nothing at all, for as long as the picture is ink. Then the blast.
  let gathering = null;
  const shaper = (hard) => { const w = ctx.createWaveShaper(); w.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * hard)); return w; };
  /** A level that rises and falls with no edge to it: nothing at `at`, `peak` part-way, nothing again `lasts` later. */
  const swell = (param, at, lasts, peak, lean = 1) => param.setValueCurveAtTime(Float32Array.from({ length: 48 }, (_, i) => peak * Math.sin(Math.PI * (i / 47) ** lean) ** 2), at, lasts);
  /** A circle written: a swish of air drawn round in a ring, with a thin high note sliding up inside it and glints after. Nothing is struck. Each is bigger than the last. */
  function seal(i, at, scale = 1, plain = false) {
    const f = NOTES[i], k = 1 + 0.12 * i, lasts = 0.6 + 0.05 * i, big = (0.28 + 0.13 * i) * scale, side = i % 2 ? 1 : -1, bus = G(big), pan = P(0);
    // (it goes round: from one side across to the other)
    env(pan.pan, at, [[0, -0.75 * side], [lasts, 0.75 * side]]);
    send(chain(bus, pan), { air: 0.6 });
    // the swish: its pitch goes up and comes down as it passes, and it is doubled against itself a hair late, which is
    // what makes air sound swept and not merely blown
    const band = F('bandpass', 500 * k, 1.1), e = G(0), late = ctx.createDelay(0.02);
    env(band.frequency, at, [[0, 500 * k], [lasts * 0.55, 3800 * k], [lasts, 1500 * k]], true);
    env(late.delayTime, at, [[0, 0.006], [lasts * 0.6, 0.0012], [lasts, 0.004]]);
    swell(e.gain, at, lasts, 0.9, 0.8);
    chain(noise('white', at, at + lasts + 0.05), band, e, bus); chain(band, late, e);
    // the breath on top of it
    const airE = G(0);
    swell(airE.gain, at + 0.04, lasts, 0.3, 0.7);
    chain(noise('white', at, at + lasts + 0.1), F('highpass', 6000), airE, bus);
    // a note inside it, high and thin, sliding up: what makes it magic and not wind
    if (!plain) {
    const toneE = G(0);
    swell(toneE.gain, at, lasts * 1.5, 0.07, 0.6);
    for (const ratio of [8, 12.02, 16, 24.05]) { const o = O('sine', f * ratio); env(o.detune, at, [[0, -250], [lasts * 1.5, 150]]); chain(o, toneE); o.start(at); o.stop(at + lasts * 1.5 + 0.02); }
    chain(toneE, bus); chain(toneE, G(1.5), roomIn);
    // glints, climbing, scattered to either side
    for (let g = 0; g < 9; g++) {
      const when = at + lasts * (0.25 + 0.1 * g) + 0.02 * R(), o = O('sine', f * (16 + 3 * g)), pe = G(0);
      env(pe.gain, when, [[0, 0.0001], [0.004, 0.05 * big], [0.08, 0.0001]], true);
      send(chain(o, pe, P(R() * 1.6 - 0.8)), { air: 0.9 }); o.start(when); o.stop(when + 0.09);
    }
    }
    // and under it a swell too low to have an edge
    const lo = O('sine', 52), loE = G(0);
    env(lo.frequency, at, [[0, 52], [lasts, 74]], true); swell(loE.gain, at, lasts * 1.2, 0.25, 0.9);
    chain(lo, loE, bus); lo.start(at); lo.stop(at + lasts * 1.2 + 0.02);
  }
  /** One beat of what quickens under it. */
  function pulse(when, c, to) {
    const o = O('sine', 78), e = G(0);
    env(o.frequency, when, [[0, 78], [0.12, 38]], true); env(e.gain, when, [[0, 0.0001], [0.005, 0.1 + 1.15 * c], [0.16, 0.0001]], true);
    chain(o, e, to); o.start(when); o.stop(when + 0.18);
  }
  function begin() {
    if (gathering) stop(gathering, 0.05);
    const at = t(), bus = G(0), low = F('lowpass', 90, 2.5), shake = G(1), lfo = O('sine', 2.5), depth = G(0), stuff = [];
    const oscs = [['sawtooth', 41.2, 0.5], ['sawtooth', 41.5, 0.5], ['square', 82.1, 0.2], ['sine', 41.2, 0.9], ['sawtooth', 61.7, 0.22]].map(([type, f, level]) => { const o = O(type, f); chain(o, G(level), low); o.start(at); return o; });
    // (the drone is pushed harder and harder into something that tears it)
    const droneG = G(0.03), push = G(1);
    chain(low, shake, push, shaper(2), droneG, bus); chain(lfo, depth, shake.gain); lfo.start(at);
    // tones that climb two octaves while it gathers, and a hiss that climbs with them
    const riseF = F('bandpass', 300, 1.2), riseG = G(0);
    const rise = [[110, 0.5], [110.7, 0.5], [165.3, 0.3], [220.4, 0.25]].map(([f, level]) => { const o = O('sawtooth', f); chain(o, G(level), riseF); o.start(at); return o; });
    chain(riseF, riseG, bus);
    const whineG = G(0), whine = [['sine', 520, 0.6], ['sawtooth', 523, 0.1], ['sine', 782, 0.3]].map(([type, f, level]) => { const o = O(type, f); chain(o, G(level), whineG); o.start(at); return o; });
    chain(whineG, bus); chain(whineG, G(0.6), roomIn);
    const roarF = F('lowpass', 200, 0.7), roarG = G(0), roar = noise('pink', at);
    chain(roar, roarF, roarG, bus);
    const hissF = F('highpass', 1200), hissG = G(0), hiss = noise('white', at);
    chain(hiss, hissF, hissG, bus);
    const air = noise('pink', at), band = F('bandpass', 250, 0.9), airG = G(0);
    chain(air, band, airG, bus);
    // the ground under it
    const quakeG = G(0), quake = play('quake', { at, loop: true, low: 240, to: quakeG });
    quakeG.connect(bus);
    const high = G(0);
    for (const ratio of [1, 1.26, 1.5, 1.89, 2.52]) {
      const o = O('sine', 1568 * ratio * (1 + (R() - 0.5) * 0.01)), g = G(0.2), l = O('sine', 0.7 + 2.3 * R());
      chain(l, G(0.2), g.gain); chain(o, g, high); o.start(at); l.start(at); stuff.push(o, l);
    }
    chain(high, bus); chain(high, G(1.6), roomIn);
    send(bus, { air: 0.3 });
    bus.gain.setTargetAtTime(0.9, at, 0.08);
    gathering = { whine, whineG, roarF, roarG, bus, low, lfo, depth, band, airG, high, oscs, drone: shake, droneG, push, rise, riseF, riseG, hissF, hissG, quakeG, beat: at + 0.3, stuff: [...oscs, ...rise, ...whine, roar, lfo, air, hiss, ...(quake ? [quake] : []), ...stuff], written: 0 };
  }
  function stop(v, over) { const at = t(); v.bus.gain.cancelScheduledValues(at); v.bus.gain.setTargetAtTime(0, at, over / 3); for (const s of v.stuff) s.stop(at + over * 2 + 0.05); }
  function charge(c) {
    const v = gathering, at = t(), k = 0.06;
    for (const o of v.oscs) o.detune.setTargetAtTime(1200 * c ** 1.6, at, k);
    v.low.frequency.setTargetAtTime(90 + 2600 * c * c, at, k); v.droneG.gain.setTargetAtTime(0.03 + 0.44 * c ** 1.6, at, k); v.push.gain.setTargetAtTime(1 + 3 * c, at, k);
    v.lfo.frequency.setTargetAtTime(2.5 + 15 * c * c, at, k); v.depth.gain.setTargetAtTime(0.5 * c, at, k);
    for (const o of v.rise) o.detune.setTargetAtTime(2400 * c ** 1.5, at, k);
    v.riseF.frequency.setTargetAtTime(300 + 3400 * c ** 1.5, at, k); v.riseG.gain.setTargetAtTime(0.26 * c * c, at, k);
    v.hissF.frequency.setTargetAtTime(1200 + 5200 * c, at, k); v.hissG.gain.setTargetAtTime(0.13 * c ** 3, at, k);
    v.band.frequency.setTargetAtTime(250 + 3200 * c ** 1.5, at, k); v.airG.gain.setTargetAtTime(0.6 * c * c, at, k);
    v.quakeG.gain.setTargetAtTime(1.4 * c ** 2, at, k);
    for (const o of v.whine) o.detune.setTargetAtTime(3600 * c ** 1.3, at, k);
    v.whineG.gain.setTargetAtTime(0.11 * c ** 3, at, k);
    v.roarF.frequency.setTargetAtTime(200 + 5200 * c * c, at, k); v.roarG.gain.setTargetAtTime(0.6 * c * c, at, k);
    // (and in the last of it, all of it surges)
    v.bus.gain.setTargetAtTime(0.9 * (1 + 0.45 * c ** 8), at, k); pre.gain.setTargetAtTime(0.5 + 0.22 * c ** 6, at, k);
    v.high.gain.setTargetAtTime(0.08 * c, at, k);
    // (a beat under it, twice a second at first, a roll of fifteen a second when it is full)
    while (v.beat <= at + 0.03) { pulse(Math.max(v.beat, at), c, v.bus); v.beat += Math.max(0.065, 0.5 - 0.45 * c); }
    // (each circle is struck as it begins to be written: blast.js writes them by the same rule)
    while (v.written < NOTES.length && c * (HEIGHTS.length + 0.7) - v.written > 0.05) seal(v.written++, at);
    beds.gain.setTargetAtTime(1 - 0.85 * c, at, 0.2);
  }
  function cancel() {
    const v = gathering, at = t();
    if (!v) return;
    for (const o of v.oscs) o.detune.setTargetAtTime(-700, at, 0.15);
    stop(v, 0.4); gathering = null;
    pre.gain.setTargetAtTime(0.5, at, 0.1);
    beds.gain.setTargetAtTime(1, at, 0.6);
  }
  function fall() {
    const v = gathering, at = t();
    if (v) {
      v.drone.gain.cancelScheduledValues(at); v.drone.gain.setTargetAtTime(0, at, 0.012); v.depth.gain.setTargetAtTime(0, at, 0.01); v.high.gain.setTargetAtTime(0, at, 0.02);
      v.bus.gain.cancelScheduledValues(at); v.bus.gain.setTargetAtTime(0.9, at, 0.02); pre.gain.setTargetAtTime(0.5, at, 0.02); v.whineG.gain.setTargetAtTime(0, at, 0.015); v.roarG.gain.setTargetAtTime(0, at, 0.015);
      v.riseG.gain.setTargetAtTime(0, at, 0.015); v.quakeG.gain.setTargetAtTime(0, at, 0.02); v.hissG.gain.setTargetAtTime(0.3, at, 0.03);
      v.airG.gain.setTargetAtTime(0.95, at, 0.03); v.band.frequency.cancelScheduledValues(at); v.band.frequency.setTargetAtTime(7500, at, 0.09);
      for (const s of v.stuff) s.stop(at + FALL + 0.05);
      gathering = null;
    }
    // the spark coming down
    const zip = G(0); send(zip, { air: 0.4 });
    for (const [type, octave, level] of [['sine', 1, 0.2], ['triangle', 0.5, 0.1]]) { const o = O(type, 5200 * octave); env(o.frequency, at, [[0, 5200 * octave], [FALL, 230 * octave]], true); chain(o, G(level), zip); o.start(at); o.stop(at + FALL + 0.02); }
    env(zip.gain, at, [[0, 0.5], [FALL, 1.3], [FALL + 0.015, 0]]);
    // each circle rings like glass as it is passed, the highest first
    const top = HEIGHTS[HEIGHTS.length - 1];
    HEIGHTS.forEach((h, i) => {
      const when = at + (1 - h / top) * FALL, e = G(0);
      env(e.gain, when, [[0, 0.0001], [0.003, 0.2], [0.13, 0.0001]], true);
      for (const ratio of [4, 11.04]) { const o = O('sine', NOTES[i] * ratio); chain(o, e); o.start(when); o.stop(when + 0.15); }
      send(chain(e, P(i % 2 ? -0.3 : 0.3)), { air: 0.6 });
    });
  }
  function impact(place) {
    const at = t(), { d, pan, near } = hear(place), level = 0.3 + 0.7 * near;
    // (it is seen before it is heard, by as long as sound takes to come: and until it comes there is nothing)
    const tb = at + 0.14 + Math.min(d / 343, 0.2), recorded = Boolean(buffers.boom);
    env(hush.gain, at, [[0, 1], [0.006, 0], [tb - at - 0.004, 0], [tb - at, 1]]);
    // ears: open for the crack, then dulled, and a long while clearing; and they ring
    const dull = 20000 * (2000 / 20000) ** Math.min(1, near * 1.1);
    env(ears.frequency, tb, [[0, 20000], [0.1, 20000], [0.45, dull], [1.2, dull], [5, 20000]], true);
    const ring = G(0);
    for (const f of [5900, 6035]) { const o = O('sine', f); chain(o, ring); o.start(tb); o.stop(tb + 6.6); }
    env(ring.gain, tb, [[0, 0.0001], [0.4, 0.022 * near * near + 0.0001], [6.5, 0.0001]], true);
    ring.connect(ringing);
    env(beds.gain, tb, [[0, 0.08], [2.5, 0.08], [10, 1]]);

    // everything of the blast's body goes through this: its low end lifted
    const body = G(1), shelf = F('lowshelf', 130);
    shelf.gain.value = 10; chain(body, shelf, mix);
    // (for its first seconds everything is pushed past what the press will pass cleanly: as loud things are when they are too loud)
    env(pre.gain, tb, [[0, 0.5], [0.004, 0.95], [1.4, 0.95], [5.5, 0.5]]);
    // the crack: twice, a breath apart
    for (const [after, lasts, cut, amount] of [[0, 0.11, 1200, 1], [0.045, 0.17, 700, 0.6]]) {
      const e = G(0);
      env(e.gain, tb + after, [[0, amount * level], [lasts, 0.0001]], true);
      send(chain(noise('white', tb + after, tb + after + lasts + 0.02), F('highpass', cut), e, P(pan * 0.6)), { air: 0.35, hills: 0.6 });
    }
    // the body, made here: a roar of noise that closes down as it dies
    {
      const low = F('lowpass', 4200, 0.6), e = G(0);
      env(low.frequency, tb, [[0, 4200], [1.5, 170]], true); env(e.gain, tb, [[0, (recorded ? 0.5 : 1.15) * level], [3.6, 0.0001]], true);
      send(chain(noise('pink', tb, tb + 3.7), low, e), { air: 0.3, hills: 0.7, to: body });
    }
    // under it: a note that drops out of hearing, pushed hard enough to be heard on small speakers too; and a thump
    {
      const o = O('sine', 86), e = G(0);
      env(o.frequency, tb, [[0, 86], [0.5, 30]], true); env(e.gain, tb, [[0, 0.0001], [0.008, 1.5], [6, 0.0001]], true);
      chain(o, e, shaper(2.6), G(1.0 * level), mix); o.start(tb); o.stop(tb + 6.1);
      // (a second, lower and slower, that is felt more than heard)
      const o2 = O('sine', 52), e2 = G(0);
      env(o2.frequency, tb, [[0, 52], [1.4, 24]], true); env(e2.gain, tb, [[0, 0.0001], [0.02, 1.3], [7.5, 0.0001]], true);
      chain(o2, e2, shaper(2.2), G(0.9 * level), mix); o2.start(tb); o2.stop(tb + 7.6);
      const th = O('triangle', 140), te = G(0);
      env(th.frequency, tb, [[0, 140], [0.18, 48]], true); env(te.gain, tb, [[0, 1.0 * level], [0.36, 0.0001]], true);
      chain(th, te, mix); th.start(tb); th.stop(tb + 0.4);
      // (and a growl an octave up from the floor, shuddering, for speakers that have no floor)
      const growl = F('lowpass', 210, 1), ge = G(0), gw = G(1);
      waver(gw, tb, tb + 2.6, [11, 7.3], 0.9);
      env(ge.gain, tb, [[0, 0.0001], [0.01, 0.6 * level], [2.5, 0.0001]], true);
      for (const f of [55, 55.7, 82.4]) { const g = O('sawtooth', f); chain(g, growl); g.start(tb); g.stop(tb + 2.6); }
      chain(growl, gw, ge, mix);
    }
    // the ground going on shaking, and the fire's own roar: neither of them steady
    {
      const wob = G(1), e = G(0);
      waver(wob, tb, tb + 8.2, [2.7, 4.3, 0.8], 0.6);
      env(e.gain, tb, [[0, 0.0001], [0.1, 1.0 * level], [2.5, 0.42 * level], [5, 0.12 * level], [7.9, 0.012 * level], [8.15, 0.0001]], true);
      chain(noise('brown', tb, tb + 8.2), F('lowpass', 150, 0.7), wob, e, mix);
      const wob2 = G(1), e2 = G(0);
      waver(wob2, tb, tb + 6.2, [5.3, 0.9, 8.1], 0.55);
      env(e2.gain, tb, [[0, 0.0001], [0.25, 0.4 * level], [2.5, 0.06 * level], [6, 0.0001]], true);
      send(chain(noise('pink', tb, tb + 6.2), F('bandpass', 340, 0.6), wob2, e2, P(pan * 0.5)), { air: 0.3 });
    }
    // recordings over all that: the blast close, its weight, what rolls on, the fire, and the hills' answer
    play('boom', { at: tb, gain: 1.0 * level, rate: 0.8, pan: pan * 0.4, air: 0.35, hills: 0.5, to: body });
    play('deep', { at: tb, gain: 1.0 * level, rate: 0.66, to: body });
    play('dark', { at: tb, gain: 0.9 * level, rate: 0.7, to: body });
    play('slam', { at: tb, gain: 0.9 * level, rate: 0.5, air: 0.3, to: body });
    play('tail', { at: tb + 0.06, gain: 0.5 * level, rate: 0.78, air: 0.3, to: body, shape: [[0, 1], [2, 0.8], [5, 0.4], [9, 0.1], [15, 0.003]] });
    play('quake', { at: tb, gain: 1.2 * level, rate: 0.85, low: 260, shape: [[0, 1], [2, 0.8], [5, 0.4], [9, 0.06], [11.5, 0.001]] });
    // (it rolls: once more, lower, and once more again, as thunder does going away)
    play('deep', { at: tb + 1.15, gain: 0.75 * level, rate: 0.5, to: body, air: 0.3 });
    play('boom', { at: tb + 2.2, gain: 0.55 * level, rate: 0.55, low: 900, pan: -pan * 0.4, to: body, air: 0.4 });
    play('dark', { at: tb + 3.3, gain: 0.45 * level, rate: 0.55, low: 600, pan: pan * 0.4, to: body, air: 0.4 });
    play('fireball', { at: tb + 0.05, gain: 0.4 * level, pan: pan * 0.5, air: 0.2, shape: [[0, 1], [1.5, 0.4], [5, 0.07], [9.5, 0.002]] });
    play('far', { at: tb + 0.9, gain: 0.42 * level, rate: 0.9, low: 1500, pan: -pan * 0.5, shape: [[0, 1], [3, 0.5], [7, 0.02]] });
    // embers coming down: many small ticks, thinning out
    for (let k = 0; k < 70; k++) {
      const s = ctx.createBufferSource(), when = tb + 0.5 + 9.5 * R() ** 1.7;
      s.buffer = grain; s.playbackRate.value = 0.5 + 1.6 * R();
      send(chain(s, F('bandpass', 2200 + 4500 * R(), 2), G((0.05 + 0.2 * R()) * near), P(pan + R() - 0.5)), { air: 0.2 });
      s.start(when);
    }
  }
  /** The ring of air from it reaching them. */
  function gust(power, pan) {
    const at = t(), band = F('bandpass', 260, 0.8), e = G(0), p = P(pan * 0.8);
    env(band.frequency, at, [[0, 260], [0.25, 1500], [1.1, 380]], true); env(e.gain, at, [[0, 0.0001], [0.18, 0.75 * power + 0.0001], [1.6, 0.0001]], true);
    env(p.pan, at, [[0, pan * 0.8], [1.2, -pan * 0.6]]);
    send(chain(noise('pink', at, at + 1.7), band, e, p), { air: 0.25 });
    const b = G(0);
    env(b.gain, at, [[0, 0.0001], [0.08, 1.4 * power + 0.0001], [1.1, 0.0001]], true);
    chain(noise('brown', at, at + 1.2), F('lowpass', 140), b, mix);
  }
  /** What it broke coming down: `amount` 0 to 1. */
  function debris(amount, pan) {
    const at = t(), recorded = Boolean(buffers.rubble);
    play('bricks', { at, gain: 0.7 * amount, pan: pan * 0.6, air: 0.25 });
    play('rubble', { at: at + 0.25, gain: 0.8 * amount, rate: 0.9, pan: pan * 0.7, air: 0.25 });
    play('dust', { at: at + 1.3, gain: 0.7 * amount, pan: pan * 0.5, air: 0.2 });
    play('rubble', { at: at + 1.9, gain: 0.4 * amount, rate: 0.75, pan: pan * 0.4, air: 0.3 });
    for (let k = 0, n = 8 + 30 * amount; k < n; k++) {
      const when = at + 3.2 * R() ** 1.4, lasts = 0.07 + 0.25 * R(), e = G(0);
      env(e.gain, when, [[0, (0.15 + 0.5 * R()) * amount * (recorded ? 0.35 : 1)], [lasts, 0.0001]], true);
      send(chain(noise('brown', when, when + lasts + 0.02), F('lowpass', 260 + 1100 * R()), e, P(pan + (R() - 0.5) * 0.7)), { air: 0.2 });
    }
  }

  // ---- the singularity
  // Open: a tear, and a note that drops to the floor. Held: two low notes a hair apart, beating; a pitch that falls and
  // falls and never arrives; air drawn round and in, in sweeps; a slow heart; the ground; and the world itself gone
  // dull and far, as if its sound were being taken too. If it has hold of a building: timber groaning, stone grinding.
  // Shut: all of that faster and lower and louder, a breath drawn in to nothing. Then nothing. Then the ring.
  // (Its own sounds go round what dulls the world: it is the one thing heard clearly.)
  let pit = null;
  /** The last `seconds` of a recording played backwards at `rate`: it swells and stops dead `seconds` after `at`. */
  const intake = (name, at, seconds, o) => { const b = buffers[name]; return b ? play(name, { ...o, rev: true, at, from: Math.max(0, b.duration - seconds * (o.rate ?? 1)) }) : null; };
  /** Something very heavy landing, made of noise (and never of a note that slides, which sounds like a machine). */
  function thud(at, level, lasts, to) {
    const low = F('lowpass', 260, 0.8), e = G(0);
    env(low.frequency, at, [[0, 260], [lasts * 0.6, 55]], true); env(e.gain, at, [[0, 0.0001], [0.006, level], [lasts, 0.0001]], true);
    chain(noise('brown', at, at + lasts + 0.05), low, e, shaper(3), to);
  }
  function pitOpen(place) {
    if (pit) pitShut(pit);
    const at = t(), { pan, near } = hear(place), level = 0.45 + 0.55 * near;
    // everything of it is pushed through something that tears it, and its low end lifted; and all of it growls: its level
    // is shaken some forty times a second, never quite evenly
    const bus = G(0), rough = G(1), post = G(0.15), shelf = F('lowshelf', 110), clear = G(level);
    shelf.gain.value = 7;
    // (how loud it is, is set after the tearing: before it, more level only tears it more)
    chain(bus, rough, G(0.75), shaper(3), post, shelf, clear, P(pan * 0.4), pre); chain(clear, G(0.4), roomIn);
    env(bus.gain, at, [[0, 0], [0.6, 1]]);
    const growl = O('sine', 39), growlDepth = G(0), drift = O('sine', 0.23);
    chain(growl, growlDepth, rough.gain); chain(drift, G(7), growl.frequency); growl.start(at); drift.start(at);
    // two notes at the floor of hearing a hair apart, one in each ear, and rough tones over them that do not agree
    const droneG = G(0), low = F('lowpass', 140, 1.2);
    const drone = [[31, 1, -0.8], [31.6, 1, 0.8], [62.3, 0.4, 0], [93.4, 0.25, 0], [43.8, 0.3, 0]].map(([f, lv, side]) => { const o = O(side ? 'sine' : 'sawtooth', f); chain(o, G(lv), side ? P(side) : low); if (side) o.connect(droneG); o.start(at); return o; });
    low.connect(droneG); droneG.connect(bus);
    // (and none of it holds its pitch: it sags and recovers, slowly)
    const sag = O('sine', 0.17), sagDepth = G(38);
    sag.connect(sagDepth); for (const o of drone) sagDepth.connect(o.detune); sag.start(at);
    // falling for ever: six rough notes an octave apart, low, all sliding down, each fading in at the top and out at the bottom
    const fallG = G(0), fallLow = F('lowpass', 700, 1);
    const fall = Array.from({ length: 6 }, () => { const o = O('sawtooth', 27.5), g = G(0); chain(o, g, fallLow); o.start(at); return { o, g }; });
    chain(fallLow, fallG, bus);
    // a howl: wind, slowed to a moan, heard only through three narrow gaps that sink and waver; mostly from far off
    const howlIn = G(6), howlG = G(0), wind = play('wind', { at, loop: true, rate: 0.4, to: howlIn }) ?? noise('pink', at);
    if (!buffers.wind) wind.connect(howlIn);
    const howls = [110, 155.6, 233.1].map((f, i) => { const band = F('bandpass', f, 16), l = O('sine', 0.11 + 0.07 * i); chain(l, G(f * 0.06), band.frequency); l.start(at); chain(howlIn, band, howlG); return { band, l, f }; });
    chain(howlG, bus); chain(howlG, G(1.5), roomIn);
    // and the same wind again far higher, thin and torn, a tritone stacked on itself: voices that are not voices
    const wailG = G(0), wailOut = G(0.5);
    const wails = [466.2, 659.3, 932.3].map((f, i) => { const band = F('bandpass', f, 22), l = O('sine', 0.19 + 0.11 * i); chain(l, G(f * 0.035), band.frequency); l.start(at); chain(howlIn, band, wailG); return { band, l, f }; });
    chain(wailG, shaper(2.5), wailOut, bus); chain(wailOut, G(2), roomIn);
    // timber and iron again, nearer their own pitch, wandering from ear to ear
    const creakG = G(0), creakPan = P(0), creakTurn = O('sine', 0.13), creak = play('stress', { at, loop: true, rate: 0.8, to: creakG });
    chain(creakTurn, G(0.9), creakPan.pan); creakTurn.start(at); chain(creakG, creakPan, bus);
    // air drawn round and in: each sweep falls in pitch as it goes, and it circles from ear to ear
    const band = F('bandpass', 700, 2.4), sweep = O('sawtooth', 0.6), round = O('sine', 0.3), suckPan = P(0), suckG = G(0), suck = noise('pink', at);
    chain(sweep, G(-480), band.frequency); chain(round, G(0.8), suckPan.pan); sweep.start(at); round.start(at);
    chain(suck, band, suckG, suckPan, bus);
    // the breath that is drawn at the end
    const inF = F('highpass', 2500), inG = G(0), breath = noise('white', at);
    chain(breath, inF, inG, bus);
    // recordings, far below their pitch: the ground, timber and iron groaning, stone grinding
    const quakeG = G(0), stressG = G(0), grindG = G(0), loops = [play('quake', { at, loop: true, rate: 0.55, low: 220, to: quakeG }), play('stress', { at, loop: true, rate: 0.42, to: stressG }), play('grind', { at, loop: true, rate: 0.5, to: grindG })].filter(Boolean);
    for (const g of [quakeG, stressG, grindG]) g.connect(bus);
    // the opening: a breath snatched in (something heavy, heard backwards), a tear from high to low, and then the weight of it arriving
    {
      const first = G(level * 0.6), lift = F('lowshelf', 120), hit = at + 0.3;
      lift.gain.value = 8;
      chain(first, lift, P(pan * 0.4), pre); chain(first, G(0.4), roomIn);
      intake('slam', at, 0.3, { rate: 0.8, gain: 0.8, to: first }); intake('deep', at, 0.3, { rate: 0.6, gain: 0.7, to: first });
      const rip = F('bandpass', 5000, 1.5), re = G(0);
      env(rip.frequency, at, [[0, 5000], [0.5, 140]], true); env(re.gain, at, [[0, 0.0001], [0.04, 0.5], [0.55, 0.0001]], true);
      chain(noise('white', at, at + 0.6), rip, re, first);
      play('dark', { at: hit, gain: 1.0, rate: 0.55, to: first, shape: [[0, 1], [1.5, 0.3], [3.5, 0.001]] });
      play('slam', { at: hit, gain: 1.0, rate: 0.4, to: first });
      play('deep', { at: hit, gain: 0.7, rate: 0.5, to: first, bend: [1.8, 2.5], shape: [[0, 1], [1.2, 0.3], [2.8, 0.001]] });
      thud(hit, buffers.slam ? 0.9 : 1.4, 1.1, first);
    }
    pit = { wails, wailG, creakG, gasp: at + 1.6, bus, post, growl, growlDepth, droneG, drone, fall, fallG, howls, howlG, sweep, round, suckG, inF, inG, quakeG, stressG, grindG, turn: 0, age: 0, beat: at + 1.0, had: 0, stuff: [...drone, ...fall.map((f) => f.o), ...howls.map((h) => h.l), ...wails.map((h) => h.l), sag, creakTurn, ...(creak ? [creak] : []), growl, drift, wind, sweep, round, suck, breath, ...loops] };
  }
  /** One beat of its slow heart: something huge, struck far below. */
  function thump(when, g, to) {
    if (!play('slam', { at: when, gain: 0.7 * g, rate: 0.3, low: 260, to })) thud(when, 0.5 * g, 0.45, to);
  }
  /** Each frame while it is there: how hard it draws, how far shut it is (0 to 1), and how many pieces of buildings it has. */
  function pitFeed(grip, k, held, dt) {
    const v = pit, at = t(), c = 0.08, g = Math.min(1.3, grip);
    v.had = held; v.age += dt;
    // (the fall: an octave every six seconds, and at the end an octave in a third of one)
    v.turn += (dt / 6) * (1 + 17 * k * k);
    v.fall.forEach(({ o, g: level }, i) => { const x = (((i - v.turn) % 6) + 6) % 6; o.frequency.setTargetAtTime(27.5 * 2 ** x, at, 0.02); level.gain.setTargetAtTime(0.3 * Math.sin((Math.PI * x) / 6) ** 2, at, 0.02); });
    v.post.gain.setTargetAtTime((0.06 + 0.2 * g ** 3) * (1 + 1.1 * k), at, c);
    v.fallG.gain.setTargetAtTime(0.5 * g, at, c);
    v.droneG.gain.setTargetAtTime(0.45 * g * (1 + k), at, c);
    for (const o of v.drone) o.detune.setTargetAtTime(-500 * k * k, at, 0.03);
    v.growlDepth.gain.setTargetAtTime(0.45 * g + 0.3 * k, at, c); v.growl.frequency.setTargetAtTime(39 + 22 * k, at, c);
    // (the howl sinks as it grows, and dives as it shuts)
    const sunk = (1 - 0.22 * Math.min(1, v.age / 8)) * (1 - 0.5 * k);
    for (const h of v.howls) h.band.frequency.setTargetAtTime(h.f * sunk, at, 0.1);
    v.howlG.gain.setTargetAtTime(0.9 * g * (1 + k), at, c);
    for (const h of v.wails) h.band.frequency.setTargetAtTime(h.f * sunk, at, 0.1);
    v.wailG.gain.setTargetAtTime(1.1 * g * g * (1 + k), at, c); v.creakG.gain.setTargetAtTime(0.22 * g, at, 0.3);
    // (and every couple of seconds it draws breath: a far blast heard backwards, swelling and cut off)
    while (k === 0 && v.gasp <= at) { intake(v.gasp % 2 < 1 ? 'far' : 'tail', at, 1.5, { rate: 0.6, gain: 0.9 * g, pan: R() * 1.2 - 0.6, to: v.bus }); v.gasp = at + 2 + 1.2 * R(); }
    v.sweep.frequency.setTargetAtTime(0.5 + 1.3 * g + 9 * k * k, at, c); v.round.frequency.setTargetAtTime(0.25 + 0.65 * g + 4.5 * k * k, at, c);
    v.suckG.gain.setTargetAtTime(0.3 * g * (1 + 2 * k), at, c);
    v.inF.frequency.setTargetAtTime(2500 + 6000 * k, at, 0.03); v.inG.gain.setTargetAtTime(0.04 * g + 0.45 * k * k, at, 0.03);
    const taken = Math.min(1, held / 50);
    v.quakeG.gain.setTargetAtTime(0.8 * g * (1 + k), at, c);
    v.stressG.gain.setTargetAtTime(0.35 * g + 0.6 * taken, at, 0.3); v.grindG.gain.setTargetAtTime(0.2 * g + 0.45 * taken, at, 0.3);
    while (v.beat <= at + 0.03) { thump(Math.max(v.beat, at), g, v.bus); v.beat += Math.max(0.2, 1.25 - 0.4 * Math.min(1, g) - 0.75 * k); }
    // the world, taken too: dull and far
    ears.frequency.setTargetAtTime(20000 * (1400 / 20000) ** Math.min(1, g * 0.8 + k), at, 0.15);
    beds.gain.setTargetAtTime(Math.max(0, 1 - 0.7 * g - k), at, 0.15);
    pre.gain.setTargetAtTime(0.5 + 0.1 * g + 0.4 * k ** 3, at, 0.03);
  }
  /** It begins to shut: two great sounds heard backwards, swelling to stop dead at the moment it is gone. */
  function pitClose() {
    const at = t();
    intake('deep', at, SHUT, { rate: 0.7, gain: 1.2, to: pit.bus });
    intake('boom', at, SHUT, { rate: 0.6, gain: 0.9, to: pit.bus });
    intake('tail', at, SHUT, { rate: 0.8, gain: 0.8, to: pit.bus });
  }
  function pitShut(v) { const at = t(); v.bus.gain.cancelScheduledValues(at); v.bus.gain.setTargetAtTime(0, at, 0.004); for (const s of v.stuff) s.stop(at + 0.08); pit = null; }
  /** It is gone: nothing, for as long as there is nothing to see; then all it took, given back at once. */
  function pitBurst(place) {
    const at = t(), had = pit?.had ?? 0, { d, pan, near } = hear(place), level = 0.45 + 0.55 * near, recorded = Boolean(buffers.boom);
    if (pit) pitShut(pit);
    const tb = at + 0.16 + Math.min(d / 343, 0.2);
    env(hush.gain, at, [[0, 1], [0.006, 0], [tb - at - 0.004, 0], [tb - at, 1]]);
    // (what is heard now is clear again at once; the world comes back more slowly)
    env(ears.frequency, tb, [[0, 1400], [0.6, 1400], [4, 20000]], true);
    env(beds.gain, tb, [[0, 0], [2, 0.15], [7, 1]]);
    // (and for its first seconds it is too loud for anything to pass cleanly)
    env(pre.gain, tb, [[0, 0.5], [0.004, 1.1], [2, 1.1], [6, 0.5]]);
    const clear = G(level), body = G(1), shelf = F('lowshelf', 120), shudder = G(1), shake = O('sine', 23), shakeDepth = G(0);
    shelf.gain.value = 10;
    // (its body shudders, hard at first: torn more than twenty times a second)
    chain(shake, shakeDepth, shudder.gain); env(shakeDepth.gain, tb, [[0, 0.65], [2.8, 0.0001]], true); env(shake.frequency, tb, [[0, 23], [2.8, 9]], true); shake.start(tb); shake.stop(tb + 3);
    chain(clear, P(pan * 0.3), pre); chain(clear, G(0.4), roomIn); chain(clear, G(0.5), hillsIn); chain(body, G(0.8), shudder, shaper(3), G(0.5), shelf, clear);
    // the weight of it: recordings far below their pitch, and slowing as they play, as if time itself were dragged
    play('boom', { at: tb, gain: 1.0, rate: 0.55, to: body, bend: [2.2, 3.5], shape: [[0, 1], [1.5, 0.5], [4, 0.1], [7, 0.002]] });
    play('deep', { at: tb, gain: 1.0, rate: 0.45, to: body, bend: [1.8, 4], shape: [[0, 1], [2, 0.5], [5, 0.1], [8, 0.002]] });
    play('dark', { at: tb, gain: 0.9, rate: 0.5, to: body, shape: [[0, 1], [1.5, 0.4], [4, 0.05], [7, 0.001]] });
    play('slam', { at: tb, gain: 1.0, rate: 0.35, to: body });
    play('tail', { at: tb + 0.05, gain: 0.6, rate: 0.6, to: body, bend: [2, 6], shape: [[0, 1], [2, 0.7], [5, 0.2], [9, 0.003]] });
    play('quake', { at: tb, gain: 1.1, rate: 0.7, low: 240, to: body, shape: [[0, 1], [2, 0.6], [5, 0.15], [8.5, 0.002]] });
    // (and once more, lower, a moment after)
    play('deep', { at: tb + 0.95, gain: 0.6, rate: 0.33, low: 500, to: body });
    play('boom', { at: tb + 2.0, gain: 0.5, rate: 0.3, low: 400, to: body });
    play('fireball', { at: tb, gain: 0.5, rate: 0.4, to: body, shape: [[0, 1], [2, 0.4], [6, 0.002]] });
    // (and the things it took, groaning far below their pitch as they are let go)
    play('stress', { at: tb + 0.1, gain: 0.8, rate: 0.3, to: body, bend: [1.6, 6], shape: [[0, 1], [3, 0.5], [7.5, 0.002]] });
    play('grind', { at: tb, gain: 0.5, rate: 0.35, to: body, shape: [[0, 1], [2, 0.4], [6, 0.002]] });
    // made here: a roar of noise that closes down, a floor that does not move, a dull crack
    {
      const low = F('lowpass', 3200, 0.6), e = G(0);
      env(low.frequency, tb, [[0, 3200], [2.2, 80]], true); env(e.gain, tb, [[0, (recorded ? 0.6 : 1.3)], [3.2, 0.0001]], true);
      chain(noise('pink', tb, tb + 3.3), low, e, body);
      thud(tb, recorded ? 1.0 : 1.5, 1.6, body);
      const floor = G(0);
      env(floor.gain, tb, [[0, 0.0001], [0.015, 1.2], [5, 0.0001]], true);
      for (const [f, side] of [[30, -0.7], [32.6, 0.7]]) { const o = O('sine', f); chain(o, P(side), floor); o.start(tb); o.stop(tb + 5.1); }
      chain(floor, shaper(2.4), clear);
      const ce = G(0);
      env(ce.gain, tb, [[0, 1.0], [0.16, 0.0001]], true);
      chain(noise('pink', tb, tb + 0.18), F('lowpass', 2400), ce, clear);
    }
    // the ring going out: air swept upward and away to both sides, doubled against itself
    for (const side of [-0.85, 0.85]) {
      const band = F('bandpass', 300, 1.6), e = G(0), late = ctx.createDelay(0.02);
      env(band.frequency, tb, [[0, 300], [1.0, 5200 + 400 * side]], true); env(late.delayTime, tb, [[0, 0.005], [1.0, 0.001]]);
      env(e.gain, tb, [[0, 0.0001], [0.03, 0.8], [1.15, 0.0001]], true);
      chain(noise('white', tb, tb + 1.2), band, e, shaper(3), G(0.5), P(side), clear); chain(band, late, e);
    }
    // What is left in the air is a wail: wind slowed, heard through four narrow gaps a tritone apart that start high and
    // sink more than an octave as it dies, each wavering; torn, and mostly from far off.
    {
      const wailIn = G(7), e = G(0), after = G(0.75), src = play('wind', { at: tb, loop: true, rate: 0.5, to: wailIn });
      if (src) src.stop(tb + 7.1); else noise('pink', tb, tb + 7.1).connect(wailIn);
      for (const f of [311.1, 440, 622.3, 880]) {
        const band = F('bandpass', f, 22), l = O('sine', 0.3 + 0.5 * R());
        env(band.frequency, tb, [[0, f * 1.3], [0.25, f], [6.8, f * 0.35]], true);
        chain(l, G(f * 0.03), band.frequency); l.start(tb); l.stop(tb + 7.1);
        chain(wailIn, band, e);
      }
      env(e.gain, tb, [[0, 0.0001], [0.05, 1], [3, 0.8], [6.8, 0.0001]], true);
      chain(e, shaper(4), after, clear); chain(after, G(1.8), roomIn);
    }
    play('far', { at: tb + 0.9, gain: 0.4, rate: 0.7, low: 1200, to: clear, shape: [[0, 1], [3, 0.4], [8, 0.01]] });
    // what it held, thrown: each piece goes by with a whip of air
    for (let n = Math.min(9, had > 3 ? 2 + had / 12 : 0), q = 0; q < n; q++) {
      const when = tb + 0.02 + 0.5 * R(), band = F('bandpass', 800, 3), e = G(0);
      env(band.frequency, when, [[0, 700 + 500 * R()], [0.1, 3200 + 1500 * R()], [0.24, 1000]], true); swell(e.gain, when, 0.24, 0.3, 0.7);
      chain(noise('white', when, when + 0.26), band, e, P(R() * 1.8 - 0.9), clear);
    }
  }

  // ---- the whirlwind
  let gale = null;
  /** Static: a scatter of sharp ticks, thick at first. */
  function crackle(at, lasts, level, to = mix) {
    for (let n = Math.floor(lasts * 90), q = 0; q < n; q++) {
      const s = ctx.createBufferSource(), when = at + lasts * R() ** 1.5;
      s.buffer = grain; s.playbackRate.value = 0.5 + 1.2 * R();
      chain(s, F('bandpass', 900 + 1600 * R(), 0.8), G(level * (0.3 + 0.7 * R())), P(R() * 1.6 - 0.8), to); s.start(when);
    }
  }
  /** Thunder a little way off: no crack, only its roll. */
  function mutter(level, pan) {
    const at = t();
    if (!play('far', { at, gain: 0.35 * level, rate: 0.75 + 0.4 * R(), low: 900, pan, air: 0.3, shape: [[0, 1], [1.5, 0.5], [5, 0.01]] })) {
      const e = G(0);
      env(e.gain, at, [[0, 0.0001], [0.08, 0.5 * level], [2.2, 0.0001]], true);
      send(chain(noise('brown', at, at + 2.3), F('lowpass', 220), e, P(pan)), { air: 0.3 });
    }
  }
  function galeBegin(place) {
    if (gale) galeEnd(gale, 0.1);
    const at = t(), h = hear(place), stuff = [];
    // all of its roar is driven a little and its low end lifted; how loud it is, is set after that
    const bus = G(0), post = G(0.05), shelf = F('lowshelf', 110), out = G(1), pan = P(h.pan * 0.7), rough = G(1), growl = O('sine', 27), growlDepth = G(0);
    shelf.gain.value = 11;
    chain(growl, growlDepth, rough.gain); growl.start(at);
    chain(bus, rough, G(1.0), shaper(3), post, shelf, out, pan, mix); chain(out, G(0.3), roomIn);
    // (a floor under it that does not turn with it: two notes at the bottom of hearing, a hair apart; these are not torn)
    const floorG = G(0), floor = [[33, -0.6], [35.2, 0.6]].map(([f, side]) => { const o = O('sine', f); chain(o, P(side), floorG); o.start(at); return o; });
    chain(floorG, shaper(2.2), G(0.3), out);
    env(bus.gain, at, [[0, 0], [0.25, 1]]);
    // recordings, each on its own level: hard gusts and the open wind slowed (its body), the ground, stone and timber
    // carried round, fire rumbling and rushing, a fast stream
    const loop = (name, rate, low = 0) => { const g = G(0), s = play(name, { at, loop: true, rate, low, to: g }); g.connect(bus); if (s) stuff.push(s); return { g, s, rate }; };
    const gusts = loop('gusts', 0.7), wind = loop('wind', 0.55), quake = loop('quake', 0.7, 200), quake2 = loop('quake', 0.42, 140), deepfire = loop('firetex', 0.35, 300), grind = loop('grind', 0.9), stress = loop('stress', 0.7), fireA = loop('firetex', 0.8), fireB = loop('firewind', 1), rush = loop('rush', 1);
    // made here: its roar, low, chopped by its own turning; its middle, going round from ear to ear; the hiss of what it carries
    const chop = G(1), roarG = G(0), turn = O('sine', 3.2), flutter = O('sine', 13.5), low = noise('brown', at);
    chain(turn, G(0.35), chop.gain); chain(flutter, G(0.2), chop.gain); turn.start(at); flutter.start(at);
    chain(low, F('lowpass', 200, 0.9), chop, roarG, bus);
    const midG = G(0), midPan = P(0), round = O('sine', 1.6), mid = noise('pink', at);
    chain(round, G(0.9), midPan.pan); round.start(at); chain(mid, F('bandpass', 520, 0.7), midG, midPan, bus);
    const hissG = G(0), hissPan = P(0), round2 = O('sine', 2.3), hiss = noise('white', at);
    chain(round2, G(-0.9), hissPan.pan); round2.start(at); chain(hiss, F('highpass', 3500), hissG, hissPan, bus);
    // its voice: wind whistling, heard through three narrow gaps that waver; this is not torn, and comes from far off too
    const howlIn = G(5), howlG = G(0), voice = play('whistle', { at, loop: true, to: howlIn }) ?? noise('pink', at);
    if (!buffers.whistle) voice.connect(howlIn);
    const howls = [392, 587.3, 784].map((f, i) => { const band = F('bandpass', f, 14), l = O('sine', 0.21 + 0.13 * i); chain(l, G(f * 0.05), band.frequency); l.start(at); chain(howlIn, band, howlG); return l; });
    chain(howlG, out); chain(howlG, G(1.2), roomIn);
    gale = { growlDepth, floorG, quake2, deepfire, bus, post, out, pan, gusts, wind, quake, grind, stress, fireA, fireB, rush, roarG, turn, midG, hissG, howlG, written: 0, stuff: [...stuff, growl, ...floor, turn, flutter, low, round, mid, round2, hiss, voice, ...howls] };
    // the air snatched in toward the place
    const band = F('bandpass', 300, 1.2), e = G(0);
    env(band.frequency, at, [[0, 300], [0.9, 2600]], true); swell(e.gain, at, 1.1, 0.5 * (0.4 + 0.6 * h.near), 1.6);
    send(chain(noise('pink', at, at + 1.15), band, e, P(h.pan * 0.6)), { air: 0.3 });
  }
  /** Each frame while it is there. `p`: how fully (0 to 1); and where, what it has taken up, and how many pieces of buildings. */
  function galeFeed(place, p, written, fire, frost, spout, held, lifting, dt) {
    const v = gale, at = t(), c = 0.1, h = hear(place), near = Math.max(0, 1 - h.d / 80), taken = Math.min(1, held / 40);
    v.pan.pan.setTargetAtTime(h.pan * 0.7, at, 0.1);
    v.post.gain.setTargetAtTime((0.03 + 0.2 * p * p) * (0.5 + 0.5 * near) * (1 + 0.35 * fire), at, c);
    v.growlDepth.gain.setTargetAtTime(0.4 * p, at, c); v.floorG.gain.setTargetAtTime(0.5 * p * p * (0.4 + 0.6 * near), at, c);
    v.quake2.g.gain.setTargetAtTime(1.3 * p * (0.5 + 0.5 * near), at, c); v.deepfire.g.gain.setTargetAtTime(0.7 * p, at, c);
    pre.gain.setTargetAtTime(0.5 + 0.2 * p * near, at, 0.2);
    // (as it draws back up, all of it runs down)
    const run = lifting ? 0.55 + 0.45 * p : 1;
    for (const l of [v.gusts, v.wind, v.quake, v.grind, v.fireA]) l.s?.playbackRate.setTargetAtTime(l.rate * run * (1 + 0.15 * p), at, c);
    v.gusts.g.gain.setTargetAtTime(2.2 * p, at, c); v.wind.g.gain.setTargetAtTime(1.4 * p, at, c); v.quake.g.gain.setTargetAtTime(1.5 * p * (0.5 + 0.5 * near), at, c);
    v.grind.g.gain.setTargetAtTime(0.25 * p + 0.5 * taken, at, 0.3); v.stress.g.gain.setTargetAtTime(0.5 * taken, at, 0.3);
    v.fireA.g.gain.setTargetAtTime(1.0 * fire, at, 0.2); v.fireB.g.gain.setTargetAtTime(0.6 * fire, at, 0.2); v.rush.g.gain.setTargetAtTime(0.8 * spout * p, at, 0.2);
    v.roarG.gain.setTargetAtTime(1.4 * p, at, c); v.midG.gain.setTargetAtTime(1.7 * p, at, c); v.hissG.gain.setTargetAtTime(0.22 * p + 0.2 * frost + 0.12 * spout, at, c);
    v.turn.frequency.setTargetAtTime((2.5 + 1.2 * p) * run, at, c);
    v.howlG.gain.setTargetAtTime(0.5 * p * (1 + frost) * (0.3 + 0.7 * near), at, c);
    // its three rings, each a swish as it is written
    while (v.written < 3 && written > [0.1, 0.4, 0.7][v.written]) seal(1 + 2 * v.written++, at, 0.6 * (0.4 + 0.6 * near), true);
    // fire in it spits; frost in it is broken ice, falling without end
    if (fire > 0.2 && R() < dt * 45 * fire) { const s = ctx.createBufferSource(); s.buffer = grain; s.playbackRate.value = 0.4 + 0.9 * R(); chain(s, F('bandpass', 900 + 2500 * R(), 1.5), G((0.2 + 0.5 * R()) * fire * near), P(h.pan + R() - 0.5), mix); s.start(at); }
    if (frost > 0.2 && R() < dt * 22 * frost && !play('ice', { at, gain: 0.3 * frost * near, rate: 0.8 + 1.5 * R(), pan: h.pan + R() - 0.5, air: 0.3 })) { const s = ctx.createBufferSource(); s.buffer = grain; s.playbackRate.value = 2 + 2 * R(); chain(s, F('highpass', 5000), G(0.3 * frost * near), P(h.pan + R() - 0.5), mix); s.start(at); }
    beds.gain.setTargetAtTime(1 - 0.75 * p, at, 0.3);
  }
  function galeEnd(v, over) { const at = t(); v.bus.gain.cancelScheduledValues(at); v.bus.gain.setTargetAtTime(0, at, over / 3); v.howlG.gain.setTargetAtTime(0, at, over / 3); for (const s of v.stuff) s.stop(at + over * 2 + 0.05); beds.gain.setTargetAtTime(1, at, 1.5); pre.gain.setTargetAtTime(0.5, at, 0.5); v.floorG.gain.setTargetAtTime(0, at, over / 3); if (gale === v) gale = null; }
  /** The stroke of lightning that brings it down: seen, then heard, as thunder is; and the funnel slammed to the ground after it. */
  function galeStrike(place) {
    const at = t(), { d, pan, near } = hear(place), level = 0.35 + 0.65 * near, tb = at + Math.min(d / 343, 0.25), recorded = Boolean(buffers.boom);
    const clap = G(level), lift = F('lowshelf', 120);
    lift.gain.value = 9;
    send(chain(clap, lift, P(pan * 0.5)), { air: 0.35, hills: 0.7 });
    play('deep', { at: tb, gain: 1.0, rate: 0.5, to: clap, shape: [[0, 1], [2, 0.5], [6, 0.01]] });
    play('quake', { at: tb, gain: 1.2, rate: 0.6, low: 220, to: clap, shape: [[0, 1], [1.5, 0.6], [5, 0.01]] });
    { const floor = G(0); env(floor.gain, tb, [[0, 0.0001], [0.015, 1.2], [4, 0.0001]], true); for (const [f, side] of [[30, -0.7], [32.6, 0.7]]) { const o = O('sine', f); chain(o, P(side), floor); o.start(tb); o.stop(tb + 4.1); } chain(floor, shaper(2.4), clap); }
    // the crack: the air torn, three times in a tenth of a second, each lower than the last
    for (const [after, lasts, cut, amount] of [[0, 0.07, 2200, 1.2], [0.035, 0.1, 1200, 0.9], [0.09, 0.2, 500, 0.8]]) {
      const e = G(0);
      env(e.gain, tb + after, [[0, amount], [lasts, 0.0001]], true);
      chain(noise('white', tb + after, tb + after + lasts + 0.02), F('highpass', cut), e, clap);
    }
    crackle(tb, 0.18, 0.5 * level);
    // its body, and then its roll, going away
    play('boom', { at: tb, gain: 1.0, rate: 1.2, to: clap });
    play('slam', { at: tb, gain: 0.9, rate: 0.7, to: clap });
    play('dark', { at: tb + 0.02, gain: 0.7, rate: 0.8, to: clap, shape: [[0, 1], [1.5, 0.3], [4, 0.001]] });
    play('far', { at: tb + 0.25, gain: 0.7, rate: 0.8, to: clap, shape: [[0, 1], [3, 0.5], [8, 0.01]] });
    play('tail', { at: tb + 0.1, gain: 0.5, rate: 0.7, to: clap, shape: [[0, 1], [2, 0.6], [6, 0.1], [12, 0.002]] });
    play('deep', { at: tb + 0.6, gain: 0.5, rate: 0.6, low: 700, pan: -pan, to: clap });
    thud(tb, recorded ? 1.2 : 1.6, 1.6, clap);
    if (!recorded) { const low = F('lowpass', 3000, 0.6), e = G(0); env(low.frequency, tb, [[0, 3000], [2.5, 120]], true); env(e.gain, tb, [[0, 1.1], [3.5, 0.0001]], true); chain(noise('pink', tb, tb + 3.6), low, e, clap); }
    // and the funnel comes down: drawn breath, then the ground struck
    const land = at + 0.3;
    intake('deep', at, 0.3, { rate: 0.7, gain: 0.7 * level });
    const ground = G(level), groundLift = F('lowshelf', 120);
    groundLift.gain.value = 9; chain(ground, groundLift, mix);
    thud(land, 1.5, 1.4, ground);
    play('slam', { at: land, gain: 1.0, rate: 0.4, to: ground });
    play('dark', { at: land, gain: 0.8, rate: 0.5, to: ground, shape: [[0, 1], [1.5, 0.3], [4, 0.001]] });
  }

  // ---- the four plain spells
  /** A sound that lasts as long as something is held: its own way out, its own place from side to side, and all that must stop with it. */
  const voice = (sends = { air: 0.2 }) => {
    const bus = G(0), out = P(0), stuff = [];
    send(chain(bus, out), sends);
    return {
      bus, out, stuff,
      /** A recording going round and round, on its own level. */
      loop(name, o = {}) { const g = G(0), s = play(name, { ...o, at: t(), loop: true, to: g }); g.connect(bus); if (s) stuff.push(s); return { g, s, rate: o.rate ?? 1 }; },
      /** Noise through whatever is given, on its own level. */
      noise(kind, ...through) { const n = noise(kind, t()), g = G(0); stuff.push(n); chain(n, ...through, g, bus); return g; },
      /** Something that swings a value to and fro. */
      swing(f, depth, param) { const o = O('sine', f); chain(o, G(depth), param); o.start(t()); stuff.push(o); return o; },
      place(p) { const h = hear(p); out.pan.setTargetAtTime(h.pan * 0.8, t(), 0.1); return h; },
      end(over = 0.3) { const at = t(); bus.gain.cancelScheduledValues(at); bus.gain.setTargetAtTime(0, at, over / 3); for (const s of stuff) s.stop(at + over * 2 + 0.05); },
    };
  };
  const to = (param, value, k = 0.08) => param.setTargetAtTime(value, t(), k);
  /** One short piece of a recording, somewhere, if it is there. */
  const shot = (names, o) => play(names[Math.floor(R() * names.length)], o);
  let flame = null, drawn = null, jet = null, bloom = null, blaze = null, blazeLook = 0, blazeAmount = 0, crack = 0, boom = 0, sprout = 0, jetAge = 0, bloomAge = 0;

  // Fire gathered at the staff: crackle close by, and under it a roar that grows as it is held.
  function flameFeed(c) {
    if (!flame) {
      const v = voice({ air: 0.15 });
      v.stove = v.loop('stove', { rate: 1.15 }); v.tex = v.loop('firetex', { rate: 0.7, low: 600 });
      v.roar = v.noise('pink', F('bandpass', 320, 0.6)); v.low = v.noise('brown', F('lowpass', 130));
      flame = v;
    }
    to(flame.stove.g.gain, 0.6 + 0.9 * c); to(flame.tex.g.gain, 1.0 * c); to(flame.roar.gain, 0.12 + 0.5 * c); to(flame.low.gain, 0.2 + 0.8 * c);
    to(flame.bus.gain, 0.3 + 0.5 * c);
  }
  // 持续吹风只播放一层循环音效，不为每道阵风重复播放起手音效。
  function drawnFeed(c) {
    if (!drawn) {
      const v = voice({ air: 0.2 });
      v.gusts = v.loop('gusts', { rate: 0.9 }); v.band = F('bandpass', 500, 0.9); v.air = v.noise('pink', v.band); v.low = v.noise('brown', F('lowpass', 150));
      v.turn = v.swing(1.2, 0.7, v.out.pan);
      drawn = v;
    }
    to(drawn.gusts.g.gain, 1.0 + 1.6 * c); drawn.gusts.s?.playbackRate.setTargetAtTime(0.9 + 0.6 * c, t(), 0.08);
    to(drawn.band.frequency, 500 + 1300 * c); to(drawn.air.gain, 0.15 + 0.5 * c); to(drawn.low.gain, 0.15 + 0.7 * c); to(drawn.turn.frequency, 1.2 + 4 * c);
    to(drawn.bus.gain, 0.5 + 0.6 * c);
  }
  function stopWind() { if (drawn) { drawn.end(0.12); drawn = null; } }
  // Frost poured: a hard hissing jet from the staff with a cold wind in it and weight under it; and where it lands, ice
  // forming and breaking, heard from there. Over water the ice is thick, and booms.
  function jetFeed(c, dt) {
    if (!jet) {
      const v = voice({ air: 0.2 }), w = voice({ air: 0.35 });
      v.hiss = v.noise('white', F('bandpass', 4200, 0.6)); v.body = v.noise('pink', F('bandpass', 900, 0.7)); v.low = v.noise('brown', F('lowpass', 170));
      v.whistle = v.loop('whistle', { rate: 1.4 }); v.gusts = v.loop('gusts', { rate: 1.15 }); v.burn = v.loop('iceburn', {});
      v.there = w;
      // (it starts with a rush)
      const e = G(0), at = t(); swell(e.gain, at, 0.45, 0.6, 0.5); send(chain(noise('white', at, at + 0.5), F('highpass', 1800), e), { air: 0.2 });
      jet = v; jetAge = 0; crack = 0.15; boom = 0.6;
    }
    jetAge += dt;
    const v = jet, on = Math.min(1, jetAge / 0.25);
    to(v.hiss.gain, 0.42); to(v.body.gain, 0.4); to(v.low.gain, 0.85); to(v.whistle.g.gain, 0.7); to(v.gusts.g.gain, 0.9); to(v.burn.g.gain, 0.8);
    to(v.bus.gain, 0.75 * on);
    if (!c.target) return;
    const h = v.there.place(c.target), level = 0.35 + 0.65 * h.near, grown = Math.min(1, c.spread / 5.5);
    to(v.there.bus.gain, 1);
    crack -= dt; boom -= dt;
    // ice breaking as it forms, far below its own pitch so that it cracks and does not tinkle; more of it as it spreads
    if (crack <= 0) { crack = (0.14 + 0.3 * R()) / (0.6 + 0.8 * grown); shot(['ice', 'ice3', 'ice4', 'icescrape'], { gain: (0.3 + 0.5 * R()) * level, rate: 0.4 + 0.45 * R(), low: 5000, pan: h.pan + R() * 0.6 - 0.3, to: v.there.bus }); }
    if (boom <= 0) {
      boom = c.water ? 0.7 + 0.8 * R() : 1.5 + 1.5 * R();
      shot(['ice2'], { gain: (c.water ? 0.9 : 0.5) * level, rate: 0.28 + 0.2 * R(), low: 2500, pan: h.pan, to: v.there.bus });
      thud(t(), (c.water ? 0.7 : 0.35) * level, 0.5, v.there.bus);
    }
  }
  // Another's frost (a duel): the same sound, kept apart from your own, and quieter the further off they stand.
  const other = { jet: null, jetAge: 0, crack: 0, boom: 0 };
  function jetFeedTheirs(c, dt) {
    const mine = [jet, jetAge, crack, boom];
    [jet, jetAge, crack, boom] = [other.jet, other.jetAge, other.crack, other.boom];
    jetFeed(c, dt);
    if (c.from) to(jet.bus.gain, 0.75 * Math.min(1, jetAge / 0.25) * (0.25 + 0.75 * hear(c.from).near));
    [other.jet, other.jetAge, other.crack, other.boom] = [jet, jetAge, crack, boom];
    [jet, jetAge, crack, boom] = mine;
  }
  // Growth poured: the ground stirring, deep; grass, leaves and tree tops in a breeze that was not there; wood creaking as
  // it grows; and, the longer it is poured, birds. Heard from where it lands.
  function bloomFeed(c, dt) {
    if (!bloom) {
      const v = voice({ air: 0.3 });
      v.quake = v.loop('quake', { rate: 0.5, low: 130 }); v.low = v.noise('brown', F('lowpass', 95));
      v.band = F('bandpass', 1200, 0.8); v.airy = v.noise('pink', v.band); v.swing(0.7, 450, v.band.frequency);
      v.grass = v.loop('grassy', { rate: 1.1 }); v.trees = v.loop('treetops', { high: 300 }); v.birds = v.loop('birds', { high: 1100 }); v.creaks = v.loop('creaks', { rate: 0.8 });
      bloom = v; bloomAge = 0; sprout = 0.2;
      // (it lands with a soft rush of air and leaves)
      const at = t(), h = hear(c.target), e = G(0); swell(e.gain, at, 0.7, 0.35 * (0.4 + 0.6 * h.near), 0.6); send(chain(noise('pink', at, at + 0.75), F('bandpass', 900, 0.8), e, P(h.pan)), { air: 0.3 });
      play('leaves', { gain: 0.5 * (0.4 + 0.6 * h.near), rate: 1.1, pan: h.pan, air: 0.3 });
    }
    bloomAge += dt;
    const v = bloom, h = v.place(c.target), level = 0.4 + 0.6 * h.near, grown = Math.min(1, c.spread / 5.8), k = 0.4;
    to(v.quake.g.gain, 0.7 * grown, k); to(v.low.gain, 0.3 + 0.4 * grown, k); to(v.airy.gain, 0.16, k);
    to(v.grass.g.gain, 1.3, k); to(v.trees.g.gain, 0.9 * grown, k); to(v.creaks.g.gain, 0.9, k);
    // (the birds are not there at once: they come)
    to(v.birds.g.gain, 1.4 * Math.min(1, Math.max(0, bloomAge - 1) / 3.5), 0.6);
    to(v.bus.gain, 0.7 * level, 0.3);
    sprout -= dt;
    if (sprout <= 0) { sprout = 0.25 + 0.4 * R(); shot(['leaves'], { gain: (0.2 + 0.25 * R()) * level, rate: 1.1 + 0.6 * R(), pan: h.pan + R() - 0.5, air: 0.3 }); }
  }
  // Fire burning near them: crackle and a low roar, as much as there is of it within a stone's throw; and it spits.
  function blazeFeed(fire, dt) {
    blazeLook -= dt;
    if (blazeLook <= 0) { blazeLook = 0.25; blazeAmount = Math.min(1, (fire.near(eye.x, eye.z, 26) / 110) ** 0.6 + 0.2 * Math.min(1, fire.burning / 700)); }
    if (!blaze && loaded && blazeAmount > 0.01) {
      const v = voice({ air: 0.25 });
      v.stove = v.loop('stove', { rate: 0.9 }); v.stove2 = v.loop('stove', { rate: 0.62, low: 1800 }); v.tex = v.loop('firetex', { rate: 0.6, low: 700 });
      v.roar = v.noise('pink', F('bandpass', 280, 0.6)); v.low = v.noise('brown', F('lowpass', 140));
      // (nothing here swings a level to and fro: a roar that beats is a rotor, and a swing left running when its level has
      // gone to nothing is still heard)
      to(v.bus.gain, 1, 0.3);
      blaze = v;
    }
    if (!blaze) return;
    const a = blazeAmount, k = 0.5;
    to(blaze.stove.g.gain, 1.1 * a, k); to(blaze.stove2.g.gain, 0.9 * a, k); to(blaze.tex.g.gain, 0.9 * a * a, k); to(blaze.roar.gain, 0.22 * a, k); to(blaze.low.gain, 0.6 * a, k);
    // (and when there is none left, none of it is left)
    to(blaze.bus.gain, a > 0.004 ? 1 : 0, 0.3);
    if (a > 0.05 && R() < dt * 14 * a) { const s = ctx.createBufferSource(); s.buffer = grain; s.playbackRate.value = 0.35 + 0.8 * R(); chain(s, F('bandpass', 800 + 2200 * R(), 1.5), G((0.15 + 0.45 * R()) * a), P(R() * 1.6 - 0.8), mix); s.start(t()); }
  }
  /** Something that happens at an instant. */
  let bite = null;
  const wards = { you: null, foe: null };
  let cleaveDraw = null;
  // ---- Gather: the ground groaning as it is pulled up, stone grinding in the air, the wind going up to the ball; slab
  // after slab tearing out of the meadow and striking it; then nothing at all; then it lands. All of it recordings
  // (the ones the hill and the Cleave have), none of it made here.
  let moon = null, moonTore = 0, moonStruck = 0, moonFell = 0;
  function moonShut(v, fade = 0.3) { const at = t(); v.bus.gain.cancelScheduledValues(at); v.bus.gain.setTargetAtTime(0, at, fade / 3); for (const s of v.stuff) s?.stop(at + fade * 2 + 0.1); moon = null; }
  // What of it sounds for long (its landing rolls on for a quarter of a minute) is kept count of, so that it can be
  // stopped: at once when the meadow is put back or time is wound back over it, and gently when another is begun.
  const moonVoices = [];
  const mp = (name, o) => { const v = play(name, o); if (v) { if (moonVoices.length > 240) moonVoices.splice(0, 120); moonVoices.push(v); } return v; };
  function moonHush(fade) {
    const at = t();
    for (const v of moonVoices) { try { v.level.gain.cancelScheduledValues(at); v.level.gain.setTargetAtTime(0, at, fade / 3); v.stop(at + fade + 0.05); } catch { /* it had ended */ } }
    moonVoices.length = 0;
  }
  function moonOpen() {
    moonHush(1.2);
    if (moon) moonShut(moon, 0.1);
    const at = t(), bus = G(1), stuff = [];
    chain(bus, pre); chain(bus, G(0.3), roomIn);
    const loop = (name, rate, low = 0) => { const g = G(0), s = play(name, { at, loop: true, rate, low, to: g }); g.connect(bus); if (s) stuff.push(s); return { g, s }; };
    moon = { bus, stuff, quake: loop('quake', 0.8, 300), grind: loop('grind', 0.5), wind: loop('wind', 0.55), stress: loop('stress', 0.42) };
    play('swoosh', { at, gain: 0.45, rate: 0.55 }); play('glint', { at, gain: 0.22, rate: 0.5, air: 0.3 });
  }
  function moonFeed(g) {
    const at = t(), ph = g.phase;
    if ((ph === 'rise' || ph === 'gather') && !moon) moonOpen();
    if (!moon) return;
    if (ph === 'idle' || ph === 'after' || ph === 'fade') { moonShut(moon, ph === 'after' ? 0.05 : 0.4); return; }
    // (louder and lower the bigger the ball; and when it is let go, all of it stops)
    const h = g.heat, still = ph === 'fall' ? 0 : 1 - g.quiet, c = ph === 'gather' ? 0.14 : 0.05;
    // (kept under the choir, which is what is to be heard: these are felt more than heard)
    moon.quake.g.gain.setTargetAtTime((0.16 + 0.62 * h) * still, at, c);
    moon.grind.g.gain.setTargetAtTime((0.03 + 0.34 * h) * still, at, c);
    moon.wind.g.gain.setTargetAtTime((0.12 + 0.4 * h) * still, at, c);
    moon.stress.g.gain.setTargetAtTime((0.06 + 0.3 * h + 0.5 * (g.tremble > 0.9 ? 1 : 0)) * still, at, c);
    if (moon.wind.s) moon.wind.s.playbackRate.setTargetAtTime(0.55 + 0.5 * h, at, 0.3);
  }
  function moonCue(what, o) {
    const at = t();
    if (what === 'gatherClear') { moonHush(0.18); return; }
    if (what === 'gatherTear') {
      // a slab comes out of the ground: rock cracking and lifting, lower the bigger it is (no more than ten a second are heard)
      if (at - moonTore < 0.1) return; moonTore = at;
      const { pan, near } = hear(o), big = Math.min(1, o.size / 6), name = ['rockup', 'rockbreak', 'crack'][Math.floor(Math.random() * 3)];
      mp(name, { at, gain: (0.22 + 0.5 * big) * (0.3 + 0.7 * near), rate: 1.15 - 0.5 * big + 0.12 * (Math.random() - 0.5), pan: pan * 0.8 });
    } else if (what === 'gatherDock') {
      // and strikes the ball, far up: a dull knock, late by the time it takes to come down
      if (at - moonStruck < 0.13) return; moonStruck = at;
      const big = Math.min(1, o.size / 6);
      mp(Math.random() < 0.5 ? 'rockhit' : 'thump', { at: at + 0.15, gain: 0.16 + 0.42 * big, rate: 0.78 - 0.3 * big + 0.1 * (Math.random() - 0.5), low: 1700 });
    } else if (what === 'gatherBeam') {
      // its beam strikes the ground: a crack of light, and the ground answering low
      const { pan, near } = hear(o), level = 0.5 + 0.5 * near;
      mp('zap', { at, gain: 0.5 * level, rate: 0.55, pan: pan * 0.5, air: 0.3 });
      mp('thunder', { at, gain: 0.55 * level, rate: 1.25, pan: pan * 0.4, air: 0.3, shape: [[0, 1], [1.2, 0.5], [2.6, 0.001]] })?.stop(at + 2.8);
      mp('slam', { at: at + 0.03, gain: 0.6 * level, rate: 0.6, air: 0.25 });
      mp('deep', { at: at + 0.05, gain: 0.5 * level, rate: 0.8 });
      mp('rockbreak', { at: at + 0.12, gain: 0.5 * level, rate: 0.7, pan: pan * 0.6 });
    } else if (what === 'gatherStrain') {
      // the ball strains against itself before it is crushed: stone under load, rising
      mp('stress', { at, gain: 0.7, rate: 0.7, shape: [[0, 0.05], [0.45, 0.8], [0.6, 1], [0.66, 0.001]] })?.stop(at + 0.72);
      mp('creaks', { at, gain: 0.45, rate: 0.6, shape: [[0, 0.1], [0.55, 1], [0.66, 0.001]] })?.stop(at + 0.72);
    } else if (what === 'gatherCrush') {
      // and is crushed: everything in it breaks at once, far up, and the blow of it comes down
      duck(at, 0.5, 0.5);
      mp('rockbreak', { at, gain: 1.0, rate: 0.52 - 0.05 * o.n, air: 0.2 });
      mp('crack', { at, gain: 0.95, rate: 0.6, air: 0.25 });
      mp('crack', { at: at + 0.06, gain: 0.7, rate: 0.9, air: 0.25 });
      mp('thunder', { at, gain: 0.6, rate: 1.5, air: 0.3, shape: [[0, 1], [0.5, 0.5], [1.1, 0.001]] })?.stop(at + 1.2);
      mp('boom', { at: at + 0.03, gain: 0.55, rate: 0.8, air: 0.3 });
      mp('slam', { at: at + 0.02, gain: 0.9, rate: 0.5, air: 0.25 });
      mp('deep', { at: at + 0.04, gain: 0.85, rate: 0.7 });
      mp('rubble', { at: at + 0.1, gain: 0.5, rate: 0.75, low: 2600, shape: [[0, 1], [0.8, 0.4], [1.6, 0.001]] })?.stop(at + 1.8);
      mp('shock', { at: at + 0.05, gain: 0.4, rate: 0.6, air: 0.3 });
    } else if (what === 'gatherWhoosh') {
      // The shock is heard coming and going by: a rush of air that swells to the instant it is there (`lead` s from
      // now) and tears away after it. It is inside the head, with what tells you a blow has landed: the roar of the
      // landing does not press it down.
      const tp = at + o.lead, v = 0.75 + 0.5 * o.near;
      mp('swoosh', { at: tp - 0.5, gain: 1.5 * v, rate: 0.55, to: head, shape: [[0, 0.05], [0.42, 0.7], [0.5, 1], [1.2, 0.5], [2.6, 0.001]] })?.stop(tp + 2.3);
      mp('swoosh', { at: tp - 0.22, gain: 1.1 * v, rate: 0.9, to: head });
      mp('rush', { at: Math.max(at, tp - 0.4), gain: 1.3 * v, rate: 1.0, to: head, shape: [[0, 0.05], [0.36, 0.8], [0.44, 1], [1.0, 0.45], [2.4, 0.001]] })?.stop(tp + 2.2);
      mp('gusts', { at: Math.max(at, tp - 0.3), gain: 1.0 * v, rate: 1.15, to: head, shape: [[0, 0.1], [0.3, 1], [1.2, 0.5], [3.2, 0.001]] })?.stop(tp + 3.1);
      mp('wind', { at: tp, gain: 0.8 * v, rate: 0.8, shape: [[0, 0.6], [0.2, 1], [2, 0.4], [4.5, 0.001]] })?.stop(tp + 4.7);
    } else if (what === 'gatherWave') {
      // the wall of air from where it landed reaches whoever cast it
      // (the blow of it on the body as it arrives; its rush is `gatherWhoosh`)
      mp('thump', { at, gain: 0.9 + 0.5 * o.near, rate: 0.55, to: head });
      mp('shock', { at, gain: 0.6 + 0.4 * o.near, rate: 0.7, to: head });
      mp('dust', { at: at + 0.1, gain: 0.7, rate: 0.9 });
      mp('leaves', { at: at + 0.15, gain: 0.4, rate: 0.9, shape: [[0, 1], [1.5, 0.5], [3, 0.001]] })?.stop(at + 3.2);
    } else if (what === 'gatherHush') {
      // let go: everything stops, and the stillness is all but silence
      duck(at, 0.05, 1.7);
      mp('glint', { at, gain: 0.18, rate: 0.4, rev: true, low: 2400, shape: [[0, 1], [0.5, 0.001]] })?.stop(at + 0.6);
    } else if (what === 'gatherFall') {
      // it comes down: the air it pushes, louder until it lands
      mp('rush', { at, gain: 0.7, rate: 0.5, shape: [[0, 0.03], [1.1, 0.5], [1.8, 1], [2.2, 0.001]] })?.stop(at + 2.4);
      // (and the fire it falls in: a roar that comes up under the choir)
      mp('fireball', { at: at + 0.1, gain: 0.6, rate: 0.6, shape: [[0, 0.05], [0.8, 0.6], [1.7, 1], [2.1, 0.001]] })?.stop(at + 2.3);
      mp('firewind', { at: at + 0.1, gain: 0.5, rate: 0.75, shape: [[0, 0.05], [1.0, 0.7], [1.8, 1], [2.1, 0.001]] })?.stop(at + 2.3);
    } else if (what === 'gatherImpact') {
      const { pan, near } = hear(o), level = 0.55 + 0.45 * near;
      mp('boom', { at, gain: 1.0 * level, rate: 0.6, pan: pan * 0.4, air: 0.35, hills: 0.5 });
      mp('boom', { at: at + 0.35, gain: 0.7 * level, rate: 0.42, pan: -pan * 0.3, air: 0.4, hills: 0.7 });
      mp('thunder', { at: at + 0.1, gain: 0.7 * level, rate: 0.7, air: 0.4, hills: 0.6 });
      // (and the fire of it: a ball of it going up, and the place burning after)
      mp('fireball', { at: at + 0.35, gain: 0.9 * level, rate: 0.45, air: 0.3 });
      mp('firewind', { at: at + 0.4, gain: 0.7 * level, rate: 0.6, shape: [[0, 1], [3, 0.7], [7, 0.3], [11, 0.001]] })?.stop(at + 11.5);
      mp('thunder', { at: at + 1.1, gain: 0.5 * level, rate: 0.5, air: 0.5, hills: 0.8 });
      mp('rockbreak', { at, gain: 0.9 * level, rate: 0.45, pan: pan * 0.5 });
      mp('slam', { at, gain: 0.95 * level, rate: 0.4, air: 0.3 });
      mp('deep', { at, gain: 1.0 * level, rate: 0.6 });
      mp('dark', { at: at + 0.4, gain: 0.7 * level, rate: 0.6 });
      mp('quake', { at, gain: 1.3 * level, rate: 0.8, low: 280, shape: [[0, 1], [2, 0.8], [5, 0.4], [9, 0.06], [11.5, 0.001]] })?.stop(at + 12);
      mp('rubble', { at: at + 0.25, gain: 0.9 * level, rate: 0.85, pan: pan * 0.7, air: 0.25 });
      mp('rubble', { at: at + 1.8, gain: 0.5 * level, rate: 0.7, pan: -pan * 0.4, air: 0.3 });
      mp('dust', { at: at + 1.2, gain: 0.7 * level, pan: pan * 0.5, air: 0.2 });
      mp('far', { at: at + 0.9, gain: 0.45 * level, rate: 0.8, low: 1500, pan: -pan * 0.5, shape: [[0, 1], [3, 0.5], [7, 0.02]] })?.stop(at + 8.5);
      mp('tail', { at: at + 0.06, gain: 0.5 * level, rate: 0.7, air: 0.3, shape: [[0, 1], [2, 0.8], [5, 0.4], [9, 0.1], [15, 0.003]] })?.stop(at + 16);
    } else if (what === 'gatherLand') {
      // a piece of it lands
      if (at - moonFell < 0.09) return; moonFell = at;
      const { pan, near } = hear(o), big = Math.min(1, o.size / 6);
      mp('rockhit', { at, gain: (0.25 + 0.5 * big) * (0.25 + 0.75 * near), rate: 0.95 - 0.4 * big, pan: pan * 0.8 });
    }
  }

  // ---- Zenith (zenith.js): a fire burning over the staff, louder and lower the bigger it is; the leap; the throw;
  // the landing. Recordings the other spells have, until it has its own. ----
  let sun = null;
  function sunShut(fade = 0.3) { if (!sun) return; const at = t(), v = sun; v.bus.gain.cancelScheduledValues(at); v.bus.gain.setTargetAtTime(0, at, fade / 3); for (const s of v.stuff) s?.stop(at + fade * 2 + 0.1); sun = null; }
  function sunFeed(z) {
    const at = t(), ph = z.phase, on = ph === 'form' || ph === 'rise' || ph === 'aloft' || ph === 'flight';
    if (on && !sun) {
      const bus = G(1), stuff = [];
      chain(bus, pre); chain(bus, G(0.25), roomIn);
      const loop = (name, rate) => { const g = G(0), s = play(name, { at, loop: true, rate, to: g }); g.connect(bus); if (s) stuff.push(s); return { g, s }; };
      sun = { bus, stuff, fire: loop('firetex', 0.8), wind: loop('firewind', 0.7), stove: loop('stove', 0.9), low: loop('quake', 0.7) };
    }
    if (!sun) return;
    if (!on) { sunShut(0.12); return; }
    const k = Math.min(1, z.might / 9), c = 0.12;
    sun.fire.g.gain.setTargetAtTime(0.25 + 0.75 * k, at, c);
    sun.wind.g.gain.setTargetAtTime(0.1 + 0.8 * k, at, c);
    sun.stove.g.gain.setTargetAtTime(0.5 * (1 - k), at, c);
    sun.low.g.gain.setTargetAtTime(0.45 * k, at, c);
    if (sun.fire.s) sun.fire.s.playbackRate.setTargetAtTime(0.9 - 0.3 * k, at, 0.3);
  }
  // Everything of it that sounds for long (its landing rolls on for a quarter of a minute) is kept count of, so that it
  // can be stopped: at once when the meadow is put back or time is wound back over it, and gently when another is begun.
  const sunVoices = [];
  const sp = (name, o) => { const v = play(name, o); if (v) { if (sunVoices.length > 160) sunVoices.splice(0, 80); sunVoices.push(v); } return v; };
  function sunHush(fade) {
    const at = t();
    for (const v of sunVoices) { try { v.level.gain.cancelScheduledValues(at); v.level.gain.setTargetAtTime(0, at, fade / 3); v.stop(at + fade + 0.05); } catch { /* it had ended */ } }
    sunVoices.length = 0;
  }
  function sunCue(what, o) {
    const at = t();
    if (what === 'sunClear') { sunHush(0.18); sunShut(0.12); return; }
    if (what === 'sunForm') sunHush(1.2);
    if (what === 'sunForm') {
      sp('fireball', { at, gain: 0.35, rate: 1.5, shape: [[0, 1], [0.5, 0.3], [1.2, 0.001]] })?.stop(at + 1.3);
      sp('glint', { at, gain: 0.2, rate: 0.7, air: 0.3 });
    } else if (what === 'sunOut') {
      sp('swoosh', { at, gain: 0.3, rate: 1.4 });
    } else if (what === 'sunRise') {
      // they leave the ground: a rush upward, and the thump of the leap
      sp('swoosh', { at, gain: 1.0, rate: 0.8, to: head });
      sp('thump', { at, gain: 0.9, rate: 0.6, to: head });
      sp('rush', { at, gain: 0.7, rate: 0.9, shape: [[0, 0.2], [0.3, 1], [0.9, 0.3], [1.4, 0.001]] })?.stop(at + 1.5);
      sp('dust', { at: at + 0.05, gain: 0.5 });
    } else if (what === 'sunSwell') {
      // it swells over them: fire taking, low and long
      sp('fireball', { at, gain: 0.95, rate: 0.5, air: 0.3, shape: [[0, 0.2], [1.2, 1], [2.6, 0.5], [4, 0.001]] })?.stop(at + 4.2);
      sp('deep', { at: at + 0.2, gain: 0.5, rate: 0.6 });
    } else if (what === 'sunThrow') {
      // thrown: the roar of it leaving, rising all the way down
      const T = o.T ?? 1;
      sp('swoosh', { at, gain: 1.3, rate: 0.6, to: head });
      sp('rush', { at, gain: 1.0, rate: 0.6, shape: [[0, 0.3], [T * 0.7, 0.8], [T, 1], [T + 0.15, 0.001]] })?.stop(at + T + 0.3);
      sp('firewind', { at, gain: 0.9, rate: 0.9, shape: [[0, 0.3], [T, 1], [T + 0.1, 0.001]] })?.stop(at + T + 0.3);
    } else if (what === 'sunImpact') {
      // It lands: the blow Gather's ball lands with (the same recordings, as loud), and the fire of a sun over it.
      // Nothing is hushed for it: it is the loudest thing there is. A small one, thrown from the ground, is less.
      const { pan, near } = hear(o), big = Math.min(1, (o.R ?? 9) / 9), level = (0.55 + 0.45 * near) * (0.4 + 0.6 * big);
      sp('boom', { at, gain: 1.0 * level, rate: 0.6, pan: pan * 0.4, air: 0.35, hills: 0.5 });
      sp('boom', { at: at + 0.35, gain: 0.7 * level, rate: 0.42, pan: -pan * 0.3, air: 0.4, hills: 0.7 });
      sp('thunder', { at: at + 0.1, gain: 0.7 * level, rate: 0.7, air: 0.4, hills: 0.6 });
      sp('thunder', { at: at + 1.1, gain: 0.5 * level, rate: 0.5, air: 0.5, hills: 0.8 });
      sp('rockbreak', { at, gain: 0.9 * level, rate: 0.45, pan: pan * 0.5 });
      sp('slam', { at, gain: 0.95 * level, rate: 0.4, air: 0.3 });
      sp('deep', { at, gain: 1.0 * level, rate: 0.6 });
      sp('dark', { at: at + 0.4, gain: 0.7 * level, rate: 0.6 });
      sp('quake', { at, gain: 1.3 * level, rate: 0.8, low: 280, shape: [[0, 1], [2, 0.8], [5, 0.4], [9, 0.06], [11.5, 0.001]] })?.stop(at + 12);
      sp('rubble', { at: at + 0.25, gain: 0.9 * level, rate: 0.85, pan: pan * 0.7, air: 0.25 });
      sp('rubble', { at: at + 1.8, gain: 0.5 * level, rate: 0.7, pan: -pan * 0.4, air: 0.3 });
      sp('dust', { at: at + 1.2, gain: 0.7 * level, pan: pan * 0.5, air: 0.2 });
      sp('far', { at: at + 0.9, gain: 0.45 * level, rate: 0.8, low: 1500, pan: -pan * 0.5, shape: [[0, 1], [3, 0.5], [7, 0.02]] })?.stop(at + 8.5);
      sp('tail', { at: at + 0.06, gain: 0.5 * level, rate: 0.7, air: 0.3, shape: [[0, 1], [2, 0.8], [5, 0.4], [9, 0.1], [15, 0.003]] })?.stop(at + 16);
      // (and the fire of it: a ball of it going up, and the place burning after)
      sp('fireball', { at: at + 0.05, gain: 1.0 * level, rate: 0.5, air: 0.3 });
      sp('fireball', { at: at + 0.4, gain: 0.8 * level, rate: 0.42, air: 0.3 });
      sp('firewind', { at: at + 0.4, gain: 0.75 * level, rate: 0.6, shape: [[0, 1], [3, 0.7], [7, 0.3], [11, 0.001]] })?.stop(at + 11.5);
    } else if (what === 'sunSteam') {
      // water gone to steam all at once: a great hiss, long, over the roar of it going up
      const { pan, near } = hear(o), v = (0.55 + 0.45 * near) * (0.4 + 0.6 * (o.amount ?? 1));
      sp('iceburn', { at, gain: 1.5 * v, rate: 0.75, loop: true, pan: pan * 0.5, air: 0.3, shape: [[0, 0.3], [0.25, 1], [2.5, 0.7], [5, 0.3], [7, 0.001]] })?.stop(at + 7.2);
      sp('iceburn', { at: at + 0.05, gain: 1.0 * v, rate: 1.2, loop: true, pan: -pan * 0.3, shape: [[0, 0.5], [0.2, 1], [3, 0.4], [5.5, 0.001]] })?.stop(at + 5.7);
      sp('rush', { at, gain: 1.1 * v, rate: 1.7, high: 900, pan: pan * 0.5, air: 0.3, shape: [[0, 0.2], [0.3, 1], [2.5, 0.6], [6, 0.001]] })?.stop(at + 6.2);
      sp('whistle', { at: at + 0.1, gain: 0.6 * v, rate: 1.5, shape: [[0, 0.2], [0.5, 1], [3, 0.4], [5, 0.001]] })?.stop(at + 5.2);
    } else if (what === 'sunShock') {
      // the frames let go, and its shock sets out: a crack over the place
      sp('crack', { at, gain: 0.9 * o.near, rate: 0.7, air: 0.3 });
      sp('thunder', { at, gain: 0.7 * o.near, rate: 1.3, air: 0.35, shape: [[0, 1], [0.6, 0.5], [1.4, 0.001]] })?.stop(at + 1.5);
    } else if (what === 'sunCrack') {
      // its first front is on them: one hard blow, in the head
      sp('snap', { at, gain: 1.0, rate: 0.8, to: head });
      sp('thump', { at, gain: 1.0 + 0.4 * o.near, rate: 0.5, to: head });
      sp('shock', { at, gain: 0.5 + 0.4 * o.near, rate: 0.75, to: head });
    } else if (what === 'sunWhoosh') {
      // the wind is heard coming, and swells to the instant it is there
      const tp = at + o.lead, v = 0.7 + 0.5 * o.near;
      sp('swoosh', { at: Math.max(at, tp - 0.5), gain: 1.4 * v, rate: 0.5, to: head, shape: [[0, 0.05], [0.42, 0.7], [0.5, 1], [1.3, 0.5], [2.8, 0.001]] })?.stop(tp + 2.6);
      sp('rush', { at: Math.max(at, tp - 0.4), gain: 1.2 * v, rate: 0.9, to: head, shape: [[0, 0.05], [0.4, 1], [1.2, 0.5], [2.6, 0.001]] })?.stop(tp + 2.4);
    } else if (what === 'sunGale') {
      // and then it blows over them, howling, and dies away
      const L = o.lasts ?? 2.8, v = 0.75 + 0.5 * o.near;
      sp('gusts', { at, gain: 1.5 * v, rate: 1.3, to: head, shape: [[0, 0.5], [0.25, 1], [L * 0.5, 0.7], [L, 0.25], [L + 1.4, 0.001]] })?.stop(at + L + 1.5);
      sp('whistle', { at, gain: 1.0 * v, rate: 1.25, to: head, shape: [[0, 0.3], [0.4, 1], [L * 0.6, 0.6], [L + 1, 0.001]] })?.stop(at + L + 1.1);
      sp('wind', { at, gain: 1.1 * v, rate: 1.15, shape: [[0, 0.6], [0.3, 1], [L, 0.4], [L + 2.5, 0.001]] })?.stop(at + L + 2.6);
      sp('dust', { at: at + 0.1, gain: 0.8 * v, rate: 0.9 });
      sp('leaves', { at: at + 0.15, gain: 0.5 * v, rate: 0.9, shape: [[0, 1], [1.5, 0.5], [3, 0.001]] })?.stop(at + 3.2);
    }
  }
  function cue(what, o) {
    if (what.startsWith('gather')) { moonCue(what, o); return; }
    if (what.startsWith('sun')) { sunCue(what, o); return; }
    if (what === 'windStop') { stopWind(); return; }
    if (Object.hasOwn(ARCANE, what)) { arcaneCue(what, o); return; }
    if (what === 'reset' || what === 'go') { clockCue(what, t()); return; }
    const at = t();
    // The Cleave: a soft glowing swoosh while the line is drawn; let go, a short ringing swoosh like a blade drawn,
    // and the world falls silent for the frozen instant; then the cut lands, a deep heavy hit, and stone grinds as
    // the halves begin to slide, with masonry breaking under it.
    // The meadow put back as it was: a soft rush of light, and leaves settling.
    if (what === 'cleave') {
      if (o.what === 'draw') { cleaveDraw?.stop(at + 0.05); cleaveDraw = play('glint', { at, gain: 0.3, rate: 1.05, air: 0.25, shape: [[0, 0.2], [0.25, 1], [1.4, 0.8], [2.8, 0.001]] }); return; }
      if (o.what === 'cancel') { cleaveDraw?.stop(at + 0.12); cleaveDraw = null; play('glint', { at, gain: 0.12, rate: 0.8, rev: true, low: 2500, shape: [[0, 1], [0.3, 0.001]] })?.stop(at + 0.35); return; }
      if (o.what === 'release') {
        cleaveDraw?.stop(at + 0.03); cleaveDraw = null;
        duck(at, 0.08, 0.42);
        play('slash', { at, gain: 0.85, rate: 1.0, air: 0.3, to: head });
        // The piercing part of it. Steel drawn hard across steel, begun as it is let go so that it is at its sharpest
        // just as the cut is made (a sixth of a second on: cleave.js, T.duo); there, steel struck once; and the blade
        // ringing on after, one high clear note, through the dark of the instant.
        const cutAt = at + 0.167;
        play('shing', { at, gain: 0.85, rate: 1.05, to: head });
        play('clang', { at: cutAt - 0.04, gain: 0.5, rate: 1.1, to: head });
        play('bladering', { at: cutAt - 0.14, gain: 0.36, air: 0.35, to: head, shape: [[0, 0.4], [0.14, 1], [0.95, 0.001]] })?.stop(cutAt + 0.9);
        return;
      }
      if (o.what === 'hit') {
        const much = Math.min(1, (o.welds ?? 0) / 40 + (o.trees ?? 0) * 0.3 + (o.ground ?? 0) / 200);
        play('cuthit', { at, gain: 0.75 + 0.25 * much, to: head });
        play('slam', { at, gain: 0.25 + 0.3 * much, rate: 0.7, air: 0.3 });
        if (o.welds > 0) {
          play('grind', { at: at + 0.25, gain: 0.35 + 0.4 * much, rate: 0.9, from: 3, air: 0.2, shape: [[0, 0.2], [0.4, 1], [1.6, 0.7], [2.6, 0.001]] })?.stop(at + 2.9);
          play('rockbreak', { at: at + 0.08, gain: 0.3 + 0.3 * much, rate: 0.95 });
        }
        if (o.trees > 0) play('creaks', { at: at + 0.3, gain: 0.5, rate: 1.4, from: 4, shape: [[0, 0.3], [0.3, 1], [1.4, 0.001]] })?.stop(at + 1.5);
        return;
      }
      return;
    }
    // A ward (a duel): heard going up; it sings, a crystal glass, for as long as it is held; and heard coming down.
    // Another's is the same, a little lower, and quieter the further off they stand.
    if (what === 'ward') {
      const level = o.who === 'you' ? 1 : 0.3 + 0.7 * hear(o.p).near;
      if (!wards[o.who] && buffers.wardhum) { const g = G(0); play('wardhum', { at, loop: true, rate: o.who === 'you' ? 1 : 0.89, to: g }); send(g, { air: 0.3 }); wards[o.who] = g; }
      if (o.on) play('wardup', { at, gain: 0.6 * level, rate: 1.2, air: 0.2, shape: [[0, 1], [0.35, 0.5], [0.75, 0.001]] });
      else play('wardup', { at, gain: 0.2 * level, rate: 0.8, rev: true, low: 3000 });
      if (wards[o.who]) to(wards[o.who].gain, o.on ? 2.9 * level : 0, o.on ? 0.02 : 0.1);
      return;
    }
    // A menu: quiet, and never sharp. Which sounds it has is theirs to choose (`o.set`):
    //   paper     a sheet slid as the choice moves, slid further as one is made, drawn back for going back, and a
    //             paper opened for going into a game
    //   clicks    one very small dull click to move, a brighter one to choose, a few bubbles for going into a game
    //   balafon   a small click to move, two notes on a balafon to choose, the same lower for going back
    if (what === 'menu') {
      const k = o?.what, set = o?.set ?? 'paper';
      if (set === 'paper') {
        if (k === 'move') play('page', { at, gain: 0.5, rate: 1.5 + 0.25 * R(), to: ui, shape: [[0, 1], [0.08, 0.7], [0.17, 0.001]] });
        else if (k === 'back') play('page', { at, gain: 0.55, rate: 0.85, rev: true, to: ui });
        else if (k === 'start') play('leaf', { at, gain: 0.8, to: ui });
        else play('page', { at, gain: 0.8, rate: 1.05, to: ui });
      } else if (set === 'clicks') {
        if (k === 'move') play('click', { at, gain: 0.3, rate: 0.85 + 0.1 * R(), low: 3200, to: ui });
        else if (k === 'back') play('click', { at, gain: 0.4, rate: 0.6, low: 2600, to: ui });
        else if (k === 'start') { play('click', { at, gain: 0.4, to: ui }); play('bubbles', { at: at + 0.02, gain: 0.4, to: ui }); }
        else play('click', { at, gain: 0.55, rate: 1.15, low: 6000, to: ui });
      } else if (set === 'balafon') {
        if (k === 'move') play('click', { at, gain: 0.22, rate: 0.8, low: 2600, to: ui });
        else if (k === 'back') play('balafon', { at, gain: 0.45, rate: 0.75, to: ui, shape: [[0, 1], [0.3, 0.5], [0.6, 0.001]] });
        else if (k === 'start') play('balafon', { at, gain: 0.7, rate: 1.12, to: ui });
        else play('balafon', { at, gain: 0.6, to: ui });
      }
      return;
    }
    // A duel: what tells you a spell has landed. It is heard in the head, not at the place, the same at any distance
    // and wherever the eye is. `o.hard`, 0 to 1: a graze is light and bright, a heavy hit lower and fuller.
    if (what === 'hit') {
      const h = o.hard;
      duck(at, 0.3 - 0.08 * h, 0.45 + 0.3 * h);
      play('snap', { at, gain: 0.7 + 0.3 * h, rate: 1.15 - 0.25 * h, to: head });
      play('hit', { at, gain: 0.8 + 0.4 * h, rate: 1.3 - 0.45 * h, to: head });
      if (h > 0.45) play('thump', { at, gain: 0.7 * h, rate: 0.9, to: head });
      return;
    }
    // (cold beginning to wear them down: one soft bright note; and for as long as it does, `bite`: a shimmer of ice,
    // held and even, that comes in as it starts and goes as it stops)
    if (what === 'hitSoft') { play('hit', { at, gain: 0.3, rate: 1.6, shape: [[0, 1], [0.14, 1], [0.5, 0.001]], to: head }); return; }
    if (what === 'bite') {
      if (!bite) { if (!buffers.frostbite) return; bite = G(0); play('frostbite', { at, loop: true, high: 400, to: bite }); bite.connect(head); }
      to(bite.gain, o.on ? 1.6 : 0, o.on ? 0.08 : 0.3);
      return;
    }
    // (stopped by their ward; and `turned`: sent back by it, at you, or by yours at them)
    if (what === 'blocked') { duck(at, 0.4, 0.35); play('wardhit', { at, gain: 0.7, rate: 1.05, to: head, shape: [[0, 1], [0.5, 0.35], [1.1, 0.001]] }); play('thump', { at, gain: 0.35, rate: 0.8, to: head }); return; }
    if (what === 'turned') { duck(at, 0.4, 0.35); play('wardzap', { at, gain: 0.7, rate: 1.1, to: head }); play('wardhit', { at, gain: 0.45, rate: 1.4, to: head, shape: [[0, 1], [0.4, 0.3], [0.9, 0.001]] }); play('snap', { at, gain: 0.35, rate: 1.4, to: head }); return; }
    // (the hit that wins the round)
    if (what === 'slain') { duck(at, 0.3, 1.1); play('slain', { at, gain: 0.6, rate: 0.85, to: head }); play('hit', { at, gain: 0.5, rate: 0.7, to: head }); play('thump', { at, gain: 0.6, rate: 0.7, to: head }); return; }
    // (and what lands on you: heavy and dull, with none of the brightness of your own; `fallen`: the one that ends you)
    if (what === 'struck') { const h = o.hard; duck(at, 0.45, 0.35); play('struck', { at, gain: 0.45 + 0.25 * h, rate: 0.95 - 0.2 * h, to: head }); play('thump', { at, gain: 0.3 + 0.35 * h, rate: 0.75, to: head }); return; }
    if (what === 'fallen') { duck(at, 0.3, 1.1); play('struck', { at, gain: 0.7, rate: 0.6, to: head }); play('thump', { at, gain: 0.7, rate: 0.55, to: head }); return; }
    // Lightning (a duel): the snap of the arc, the surge of it, and a short crack of thunder under them for its
    // weight, together and at once. Another's is heard from where they stand, and quieter the further off.
    if (what === 'spark') {
      const { pan, near } = o.mine ? { pan: 0, near: 1 } : hear(o.p), level = o.mine ? 1 : 0.35 + 0.65 * near;
      play('crack', { at, gain: 0.6 * level, pan: pan * 0.6 });
      play('zap', { at, gain: 0.44 * level, rate: 1.1, pan: pan * 0.6, air: 0.2 });
      play('thunder', { at, gain: 0.2 * level, rate: 1.2, pan: pan * 0.4, shape: [[0, 1], [0.2, 0.55], [0.7, 0.001]] });
      return;
    }
    // A wall of stone (a duel), heard from where it is, quieter the further off. Up: a great blow of rock as it breaks
    // the ground, a low thud under that, stone grinding as the slabs come, and loose rock settling after. Struck: one
    // stone knocked, and masonry breaking with it if it was struck hard. Going back down: the grinding, and what falls
    // from it. Knocked down: rock struck three times over, a slide of it, and the dust.
    if (what === 'wall') {
      const { pan, near } = hear(o.p), level = 0.3 + 0.7 * near, pn = pan * 0.7;
      if (o.what === 'up') {
        play('rockup', { at, gain: 0.7 * level, pan: pn });
        play('slam', { at, gain: 0.3 * level, rate: 0.8, pan: pn });
        play('grind', { at, gain: 0.5 * level, rate: 1.25, pan: pn, from: 2, shape: [[0, 0.3], [0.12, 1], [0.4, 0.5], [0.75, 0.001]] })?.stop(at + 0.85);
        play('rubble', { at: at + 0.15, gain: 0.22 * level, rate: 1.1, pan: pn, shape: [[0, 1], [0.5, 0.6], [1.6, 0.001]] });
      } else if (o.what === 'hit') {
        const h = o.hard ?? 0.5;
        play('rockhit', { at, gain: (0.6 + 0.4 * h) * level, rate: 1.05 - 0.2 * h, pan: pn });
        if (h > 0.45) play('bricks', { at, gain: 0.28 * h * level, rate: 1.1, pan: pn, shape: [[0, 1], [0.4, 0.5], [1.2, 0.001]] });
      } else if (o.what === 'down') {
        play('grind', { at, gain: 0.85 * level, pan: pn, from: 5, shape: [[0, 0.2], [0.2, 1], [0.7, 0.6], [1.1, 0.001]] })?.stop(at + 1.2);
        play('dust', { at: at + 0.2, gain: 0.55 * level, pan: pn });
      } else {
        play('rockbreak', { at, gain: 0.7 * level, pan: pn });
        play('rubble', { at: at + 0.1, gain: 0.5 * level, pan: pn, shape: [[0, 1], [1.2, 0.7], [3, 0.001]] });
        play('dust', { at: at + 0.5, gain: 0.4 * level, pan: pn });
      }
      return;
    }
    // (and whoever it struck: it buzzes over them for as long as it crawls)
    if (what === 'shocked') {
      const { pan, near } = o.mine ? { pan: 0, near: 1 } : hear(o.p), level = o.mine ? 1 : 0.4 + 0.6 * near;
      play('shock', { at: at + 0.03, gain: 0.4 * level, rate: 1.1, pan: pan * 0.7, shape: [[0, 1], [0.25, 0.7], [0.5, 0.001]] });
      return;
    }
    if (what === 'fireBurst') hushed(5 + 6 * o.big, 6 + 6 * o.big); else if (what === 'windThrow') hushed(3, 5);
    if (what === 'fireThrow') {
      // thrown: a rush of flame leaving, and the kick of it
      const c = o.charge, band = F('bandpass', 1800, 0.9), e = G(0);
      env(band.frequency, at, [[0, 1800], [0.5, 260]], true); env(e.gain, at, [[0, 0.0001], [0.03, 0.5 + 0.5 * c], [0.65, 0.0001]], true);
      send(chain(noise('pink', at, at + 0.7), band, e), { air: 0.25 });
      play('swoosh', { at, gain: 0.6 + 0.5 * c, rate: 1.15 - 0.25 * c, air: 0.25, shape: [[0, 1], [0.8, 0.25], [1.7, 0.001]] });
      thud(at, 0.35 + 0.7 * c, 0.5, mix);
    } else if (what === 'fireBurst') {
      // landed: a blow, a ball of fire taking, and the ground told of it; bigger for a bolt held longer
      // (`o.level`: how much of its loudness it has: a duel's bursts are held back a little, there are so many)
      const { d, pan, near } = hear(o.p), big = o.big, level = (0.35 + 0.65 * near) * (0.55 + 0.45 * big) * (o.level ?? 1), tb = at + Math.min(d / 343, 0.12);
      const hit = G(level), lift = F('lowshelf', 120);
      lift.gain.value = 7;
      send(chain(hit, lift, P(pan * 0.6)), { air: 0.3, hills: 0.4 });
      env(pre.gain, tb, [[0, 0.5], [0.004, 0.5 + 0.3 * big], [0.4, 0.5 + 0.3 * big], [1.5, 0.5]]);
      const ce = G(0); env(ce.gain, tb, [[0, 0.9], [0.09, 0.0001]], true); chain(noise('white', tb, tb + 0.1), F('highpass', 800), ce, hit);
      play('boom', { at: tb, gain: 0.8, rate: 1.2 - 0.3 * big, to: hit, shape: [[0, 1], [0.8, 0.3], [2.2, 0.001]] });
      play('fireball', { at: tb, gain: 0.7, rate: 1.1 - 0.2 * big, to: hit, shape: [[0, 1], [1, 0.3], [3, 0.001]] });
      play('deep', { at: tb, gain: 0.7 * big, rate: 0.8, to: hit, shape: [[0, 1], [1, 0.3], [3, 0.001]] });
      play('slam', { at: tb, gain: 0.5 + 0.4 * big, rate: 0.65, to: hit });
      thud(tb, 0.8 + 0.5 * big, 0.9, hit);
      const le = G(0), low = F('lowpass', 2600, 0.6); env(low.frequency, tb, [[0, 2600], [1.2, 160]], true); env(le.gain, tb, [[0, buffers.boom ? 0.4 : 1.0], [1.6, 0.0001]], true); chain(noise('pink', tb, tb + 1.7), low, le, hit);
      for (let k = 0; k < 24; k++) { const s = ctx.createBufferSource(); s.buffer = grain; s.playbackRate.value = 0.35 + 0.8 * R(); chain(s, F('bandpass', 900 + 2200 * R(), 1.5), G((0.15 + 0.4 * R()) * level), P(pan + R() - 0.5), mix); s.start(tb + 0.1 + 1.6 * R() ** 1.5); }
      // (on water it is put out at once: steam)
      if (o.water) { const e = G(0); swell(e.gain, tb, 1.4, 0.5 * level, 0.5); send(chain(noise('white', tb, tb + 1.5), F('highpass', 2200), e, P(pan)), { air: 0.3 }); }
    } else if (what === 'windThrow') {
      // thrown: one great push of air going away from them, low first, with the grass and leaves it takes
      const c = o.charge, push = G(0.6 + 0.6 * c), lift = F('lowshelf', 120);
      lift.gain.value = 8;
      send(chain(push, lift), { air: 0.3, hills: 0.3 });
      env(pre.gain, at, [[0, 0.5], [0.004, 0.5 + 0.3 * c], [0.5, 0.5 + 0.3 * c], [1.6, 0.5]]);
      thud(at, 0.9 + 0.6 * c, 0.8, push);
      play('deep', { at, gain: 0.5 * c, rate: 1.0, low: 320, to: push, shape: [[0, 1], [0.8, 0.3], [2, 0.001]] });
      play('slam', { at, gain: 0.3 + 0.4 * c, rate: 0.55, low: 500, to: push });
      const band = F('bandpass', 700, 0.7), e = G(0); env(band.frequency, at, [[0, 700], [1.0, 180]], true); env(e.gain, at, [[0, 0.0001], [0.05, 1.0], [1.3, 0.0001]], true); chain(noise('pink', at, at + 1.4), band, e, push);
      const he = G(0); env(he.gain, at, [[0, 0.0001], [0.04, 0.3], [0.6, 0.0001]], true); chain(noise('white', at, at + 0.65), F('highpass', 2500), he, push);
      const g = play('gusts', { at, loop: true, gain: 1.6, rate: 1.3, to: push, shape: [[0, 0.2], [0.12, 1], [1.8, 0.001]] }); g?.stop(at + 1.9);
      play('leaves', { at: at + 0.12, gain: 0.5, rate: 0.9, air: 0.3 });
    } else if (what === 'treeShake') {
      const h = hear(o), level = 0.35 + 0.65 * h.near;
      play('leaves', { at, gain: 0.7 * level, rate: 0.75 + 0.3 * R(), pan: h.pan, air: 0.3 });
      const g = play('treetops', { at, loop: true, gain: 1.2 * level, rate: 1.2, pan: h.pan, air: 0.3, shape: [[0, 0.1], [0.2, 1], [1.8, 0.001]] }); g?.stop(at + 1.9);
    }
  }

  // ---- their own footsteps
  const STEPS = { grass: 'grassstep', stone: 'stonestep', dirt: 'dirtstep', snow: 'snowstep', ash: 'ashstep', water: 'dirtstep' };
  // (with no recordings: the five steps on grass that come with the game, shaped to stand for the rest)
  const SHAPED = { grass: {}, dirt: { low: 2600, rate: 0.9 }, stone: { rate: 1.25 }, snow: { low: 3500, rate: 0.72 }, ash: { rate: 1.1 }, water: { low: 2600, rate: 0.9 } };
  const lastTake = {};
  let foot = 1, dipWas = null, groundedWas = true;
  /** What is under their feet: water, ground a spell froze or burnt, something built, the path, or grass. */
  function underfoot(world, walker) {
    const f = walker.feet, S = world.state, g = world.ground(f.x, f.z);
    if (g < world.water - 0.02) return 'water';
    const i = Math.floor((f.x - S.x0) / S.cell), j = Math.floor((f.z - S.z0) / S.cell);
    if (i >= 0 && j >= 0 && i < S.N && j < S.N) { const k = (j * S.N + i) * 4; if (S.data[k + 1] > 110) return 'snow'; if (S.data[k] > 110) return 'ash'; }
    if (world.walk && world.walk(f.x, f.z) > g + 0.03) return 'stone';
    return world.pathAt(f.x, f.z) > 0.5 ? 'dirt' : 'grass';
  }
  /** One step. `hard`: 0 strolling to 1 at a run. Never the same recording twice running; each foot a little to its own side. */
  const stepsAt = [];
  function step(surface, hard, at = t()) {
    foot = -foot;
    // (for the measuring tools: when each was heard, and on what)
    if (stepsAt.length < 400) stepsAt.push([Math.round(at * 1000) / 1000, surface]);
    let take;
    do take = 1 + Math.floor(R() * 8); while (take === lastTake[surface]);
    lastTake[surface] = take;
    const o = { at, gain: (0.17 + 0.13 * hard) * (0.85 + 0.3 * R()), rate: 0.94 + 0.12 * R(), pan: 0.14 * foot, air: 0.08 };
    if (!play(STEPS[surface] + take, o)) play(`free${1 + Math.floor(R() * 5)}`, { ...o, ...SHAPED[surface], rate: o.rate * (SHAPED[surface].rate ?? 1) });
    if (surface === 'water') {
      const e = G(0);
      swell(e.gain, at, 0.32, 0.22 + 0.2 * hard, 0.45);
      send(chain(noise('white', at, at + 0.35), F('bandpass', 1400 + 900 * R(), 0.9), e, P(0.14 * foot)), { air: 0.1 });
      const s = play('rush', { at, loop: true, gain: 0.5, rate: 1.3, pan: 0.14 * foot, shape: [[0, 0.1], [0.05, 1], [0.35, 0.001]] });
      s?.stop(at + 0.4);
    }
  }
  function stepFeed(world, walker) {
    // (the eye is lowest three quarters of the way through each rise and fall: that is when a foot is down)
    const dip = Math.floor((walker.stride * BOB) / (2 * Math.PI) - 0.75), at = t();
    if (dipWas !== null && dip !== dipWas && walker.grounded && walker.speed > 0.8) step(underfoot(world, walker), Math.min(1, walker.speed / 6.6));
    dipWas = dip;
    if (walker.grounded && !groundedWas) {
      // down from a jump: both feet, a moment apart, and the weight of it
      const s = underfoot(world, walker);
      step(s, 1, at); step(s, 1, at + 0.035);
      if (s === 'stone') play(`landstep${1 + Math.floor(R() * 3)}`, { at, gain: 0.3, air: 0.1 });
      thud(at, 0.12 + 0.2 * walker.landed, 0.25, mix);
    } else if (!walker.grounded && groundedWas) {
      // up: cloth, and the air
      const e = G(0);
      swell(e.gain, at, 0.28, 0.07, 0.5);
      chain(noise('pink', at, at + 0.3), F('bandpass', 700, 0.8), e, mix);
    }
    groundedWas = walker.grounded;
  }

  // ---- the place, and how it answers
  let place = null, lookIn = 0, life = 1, quietFor = 0;
  const RING = [[0, 0], ...[5, 11, 18].flatMap((r) => Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r]))];
  /** Something has happened that birds fly from: they are not heard for so many seconds, and then come back slowly. */
  let backIn = 16;
  // (`back`: how long they take to return: a long while after anything great, a few seconds after a small thing)
  // 时钟在耳滤波之后进入混音，钟声的余音可以跨过机关切换。
  const timeBus = G(1), clockSources = new Map();
  timeBus.connect(pre);
  const clockBuffer = (length, modes, grit) => {
    const buffer = ctx.createBuffer(1, Math.floor(RATE * length), RATE), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const s = i / RATE;
      let sample = (R() * 2 - 1) * Math.exp(-s * 85) * grit;
      for (const [f, level, decay] of modes) sample += Math.sin(2 * Math.PI * f * s) * level * Math.exp(-s * decay);
      data[i] = sample * Math.min(1, s * 480) * Math.min(1, (length - s) * 160);
    }
    return buffer;
  };
  const click = clockBuffer(0.16, [[353, 0.19, 29], [781, 0.18, 45], [2077, 0.21, 58], [3139, 0.12, 70]], 0.43);
  const latch = clockBuffer(0.48, [[57, 0.48, 10], [109, 0.29, 17], [421, 0.24, 26], [1667, 0.24, 46]], 0.58);
  const bell = clockBuffer(1.65, [[110, 0.12, 4], [221, 0.29, 2.9], [374, 0.18, 3.7],
    [443, 0.25, 3.2], [585, 0.12, 5.8], [890, 0.12, 6.5], [1217, 0.08, 9.5], [1771, 0.054, 12]], 0.07);
  const reversedClick = ctx.createBuffer(1, click.length, RATE);
  reversedClick.getChannelData(0).set(click.getChannelData(0).slice().reverse());
  let clickIn = 0, swellIn = 0, timeLocked = false, paused = false;
  function trackClock(source, at, signal, ringing = false) {
    const gate = G(1);
    chain(signal, gate, timeBus);
    clockSources.set(source, { at, gate, ringing });
    source.onended = () => clockSources.delete(source);
  }
  function clockHit(buffer, at, rate, gain, ringing = false) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = G(gain);
    source.connect(level);
    trackClock(source, at, level, ringing);
    source.start(at);
  }
  function clockAir(at, from, to, lasts, level, reversed = false) {
    const band = F('bandpass', from, 1.1), e = G(0);
    env(band.frequency, at, [[0, from], [lasts, to]], true);
    env(e.gain, at, [[0, 0.0001], [reversed ? lasts * 0.94 : 0.02, level], [lasts, 0.0001]], true);
    const source = noise('pink', at, at + lasts + 0.02);
    chain(source, band, e);
    trackClock(source, at, e);
  }
  function clockMix(at, wait = 0) {
    ears.frequency.cancelScheduledValues(at);
    ears.frequency.setTargetAtTime(timeLocked ? 380 : 20000, at + wait, timeLocked ? 0.07 : 0.10);
    hush.gain.cancelScheduledValues(at);
    hush.gain.setTargetAtTime(paused ? 0.16 : timeLocked ? 0.30 : 1, at + wait, timeLocked ? 0.06 : 0.10);
  }
  function clockCue(what, at) {
    if (what !== 'stop' && what !== 'back' && what !== 'still' && what !== 'go' && what !== 'reset') return;
    for (const [source, voice] of clockSources) {
      if (voice.ringing && voice.at < at && (what === 'back' || what === 'still')) continue;
      voice.gate.gain.setTargetAtTime(0, at, 0.012);
      source.stop(voice.at >= at ? at : at + 0.062);
      clockSources.delete(source);
    }
    if (what === 'stop') {
      timeLocked = true;
      clockAir(at, 2350, 215, STOP_TRANSITION * 0.94, 0.68);
      clockHit(bell, at + 2 * TIME_BEAT, 0.75, 0.46, true);
      for (const [beat, pitch] of [[3, 1.48], [6, 1.20], [10, 0.94], [14, 0.75]]) {
        clockHit(click, at + beat * TIME_BEAT, pitch, 0.51);
      }
      clockHit(latch, at + CLOCK_REST, 0.92, 0.93);
      clockHit(bell, at + CLOCK_REST, 1, 0.94, true);
      clockMix(at, STOP_TRANSITION * 0.64);
    } else if (what === 'back') {
      clickIn = swellIn = 0;
      clockHit(reversedClick, at, 0.75, 1.12);
    } else if (what === 'still') {
      clockHit(latch, at, 1.36, 0.61);
    } else {
      timeLocked = false;
      clockMix(at, what === 'go' ? 0.11 : 0);
      if (what === 'go') {
        clockHit(latch, at, 1.34, 0.82);
        clockAir(at, 340, 3200, CLOCK_RELEASE * 0.91, 0.76, true);
        clockHit(bell, at + 3 * TIME_BEAT, 2.0, 0.39, true);
        clockHit(bell, at + 8 * TIME_BEAT, 2.98, 0.24, true);
      }
    }
  }
  function timeFeed(time, dt) {
    const at = t();
    for (const what of time.heard()) clockCue(what, at);
    if (time.phase === 'idle') {
      if (timeLocked) clockCue('reset', at);
      return;
    }
    hushed(4);
    if (time.phase !== 'back') return;
    const speed = Math.max(0.4, time.back);
    if ((clickIn -= dt) <= 0) {
      clockHit(reversedClick, at, 0.90 + 0.28 * speed + R() * 0.13, 0.60);
      clockHit(click, at + TIME_BEAT * 0.5, 1.19 + 0.18 * speed, 0.36);
      clickIn = Math.max(0.085, 0.35 / (0.6 + 0.76 * speed));
    }
    if ((swellIn -= dt) <= 0) {
      const length = Math.max(0.30, 0.74 / (0.78 + 0.39 * speed));
      clockAir(at, 360, 1080 + speed * 410, length, 0.63, true);
      swellIn = length * 0.86;
    }
  }

  const hushed = (seconds, back = 16) => { if (seconds >= quietFor) backIn = quietFor > 0 ? Math.max(backIn, back) : back; quietFor = Math.max(quietFor, seconds); };
  function placeFeed(world, walker, dt) {
    if (!loaded) return;
    if (!place) {
      const v = voice({ to: beds });
      v.birds = v.loop('birds', { high: 1100 }); v.trees = v.loop('treetops', { high: 300 }); v.grass = v.loop('grassy', {}); v.lake = v.loop('lake', {});
      v.cold = v.loop('whistle', { rate: 1.2 }); v.mill = v.loop('creaks', { rate: 0.6 });
      to(v.bus.gain, 0.55, 1);
      place = v;
    }
    // (gone in under a second; back over the better part of a minute)
    quietFor = Math.max(0, quietFor - dt);
    const want = quietFor > 0 || blazeAmount > 0.08 ? 0 : 1;
    life += (want - life) * Math.min(1, dt / (want > life ? backIn : 0.5));
    lookIn -= dt;
    if (lookIn > 0) return;
    lookIn = 0.25;
    // what is round about: how much of the ground near is burnt, frozen, overgrown, under water; how near a tree in leaf; the mill
    const f = walker.feet, S = world.state;
    let burnt = 0, frozen = 0, lush = 0, wet = 0, near = 0;
    for (let n = 0; n < RING.length; n++) {
      const x = f.x + RING[n][0], z = f.z + RING[n][1];
      if (world.ground(x, z) < world.water) wet++;
      if (n > 16) continue;
      const i = Math.floor((x - S.x0) / S.cell), j = Math.floor((z - S.z0) / S.cell);
      if (i < 0 || j < 0 || i >= S.N || j >= S.N) continue;
      const k = (j * S.N + i) * 4;
      if (S.data[k] > 110) burnt++; if (S.data[k + 1] > 110) frozen++; if (S.data[k + 3] > 110) lush++;
    }
    burnt /= 17; frozen /= 17; lush /= 17; wet /= RING.length;
    for (let i = 1; i < world.trees.length; i++) { const tr = world.trees[i]; if (tr.down || tr.burnt > 0.8 || !tr.clumps?.length) continue; near = Math.max(near, 1 - (Math.hypot(tr.x - f.x, tr.z - f.z) - (tr.r ?? 2) - 1) / 12); }
    near = Math.max(0, Math.min(1, near));
    const mill = Math.max(0, 1 - Math.hypot(SITES.mill[0] - f.x, SITES.mill[1] - f.z) / 22), k = 1.2;
    to(place.birds.g.gain, 2.4 * life * (1 - 0.85 * frozen) * (1 - 0.8 * burnt) * (1 + 0.5 * lush), k);
    to(place.trees.g.gain, 0.8 * near * (0.2 + 0.8 * life), k);
    to(place.grass.g.gain, 0.8 * world.grassAt(f.x, f.z) * (1 - burnt) * (1 - frozen), k);
    to(place.lake.g.gain, 1.0 * Math.min(1, wet * 2.5) ** 0.7, k);
    to(place.cold.g.gain, 0.45 * frozen, k);
    to(place.mill.g.gain, 0.7 * mill, k);
  }

  // ---- what is watched, each frame
  let keyWas = null;
  let pitWas = 'idle', pitGust = false, pitHeard = null, galeWas = 'idle', flashWas = 0;
  let was = 'idle', gustDue = false, brokeBefore = 0, debrisAt = 0, heard = null, volume = 1, quiet = false, master = 1, T = 0, rendering = null;
  // (what goes out: silenced, or as loud as it was made, times what the player has set in Settings)
  const level = () => { const at = t(); out.gain.setTargetAtTime(quiet ? 0 : 0.9 * volume * master, at, 0.03); headOut.gain.setTargetAtTime(quiet ? 0 : 0.6 * master, at, 0.03); ui.gain.setTargetAtTime(quiet ? 0 : master, at, 0.03); };
  return {
    ctx, ready,
    /** The sound card wakes at the first key or click: until then a page may make no sound. */
    wake() { if (!offline && ctx.state === 'suspended') ctx.resume(); },
    sleep() { if (!offline && ctx.state === 'running') ctx.suspend(); },
    get volume() { return volume; }, set volume(v) { volume = v; level(); },
    get quiet() { return quiet; }, set quiet(v) { quiet = v; level(); },
    /** How loud all of it is, of how loud it was made (0 to 1): the player's own setting. */
    get master() { return master; }, set master(v) { master = Math.min(1, Math.max(0, Number(v) || 0)); level(); },
    /** The world's own sound turned well down (a pause, with a menu over it) and up again. */
    dull(v) { const at = t(); paused = v; hush.gain.cancelScheduledValues(at); hush.gain.setTargetAtTime(v ? 0.16 : timeLocked ? 0.30 : 1, at, 0.09); },
    cue, stepsAt,
    /** Whether a recording is there to be played. */
    has: (name) => Boolean(buffers[name]),
    update(dt, { blast, hole, twister, time, ruin, camera, fire, cast, theirs, world, walker, gather, zenith }) {
      if (time) timeFeed(time, dt);
      const m = camera.matrixWorld.elements;
      eye.x = camera.position.x; eye.y = camera.position.y; eye.z = camera.position.z; eye.rx = m[0]; eye.rz = m[2];
      if (world && walker) { stepFeed(world, walker); placeFeed(world, walker, dt); }
      // (the birds leave for anything violent, and for as long as it lasts)
      if (blast.phase === 'gather' || blast.phase === 'fall' || hole.phase !== 'idle' || twister.phase !== 'idle' || (gather && gather.phase !== 'idle')) hushed(10);
      if (gather) moonFeed(gather);
      if (zenith) sunFeed(zenith);
      if (cast?.pour === 'frost') hushed(3, 5);
      if (cast) {
        // a different spell taken up: a small swish, and no more
        if (keyWas && cast.key !== keyWas) {
          const note = SPELL_NOTES.indexOf(cast.key);
          seal(note < 0 ? 2 : note % NOTES.length, t(), 0.3, true);
        }
        keyWas = cast.key;
        if (cast.key === 'fire' && cast.holding) flameFeed(cast.charge); else if (flame) { flame.end(0.12); flame = null; }
        if (cast.pour === 'wind') { hushed(3, 5); drawnFeed(0.45); } else stopWind();
        if (cast.pour === 'frost') jetFeed(cast, dt); else if (jet) { jet.end(0.35); jet.there.end(0.8); jet = null; }
        if (theirs?.pour === 'frost') jetFeedTheirs(theirs, dt); else if (other.jet) { other.jet.end(0.35); other.jet.there.end(0.8); other.jet = null; }
        if (cast.pour === 'growth' && cast.target) bloomFeed(cast, dt); else if (bloom) { bloom.end(2.2); bloom = null; }
      }
      if (fire) blazeFeed(fire, dt);
      const tw = twister.phase;
      if (tw !== galeWas) {
        if (tw === 'gather') galeBegin(twister.base);
        else if (tw === 'slam') galeStrike(twister.base);
        else if (tw === 'idle' && gale) galeEnd(gale, 0.4);
        galeWas = tw;
      }
      if (tw !== 'idle' && gale) {
        galeFeed(twister.base, twister.power, tw === 'gather' ? twister.power / 0.3 : 1, twister.fire, twister.frost, twister.spout, ruin?.held ?? 0, tw === 'lift', dt);
        // (its lightning, when it flickers: a tick of static, and a mutter after)
        if (twister.flash > 0.55 && flashWas <= 0.55 && tw !== 'slam') { const h = hear(twister.base); mutter((tw === 'gather' ? 0.6 : 1) * (0.3 + 0.7 * h.near), h.pan + R() - 0.5); }
      }
      flashWas = twister.flash;
      const at = hole.phase;
      if (at !== pitWas) {
        if (at === 'open') pitOpen(hole.centre);
        else if (at === 'shut' && pit) pitClose();
        else if (at === 'burst') { pitHeard = hear(hole.centre); pitBurst(hole.centre); pitGust = true; }
        else if (at === 'idle' && pit) pitShut(pit);
        pitWas = at;
      }
      if ((at === 'open' || at === 'shut') && pit) pitFeed(hole.grip, hole.closing, ruin?.held ?? 0, dt);
      if (at === 'burst' && pitGust && hole.shockR >= pitHeard.d) { pitGust = false; gust(0.7, pitHeard.pan); }
      const phase = blast.phase;
      if (phase !== was) {
        if (phase === 'gather') begin();
        else if (phase === 'fade') cancel();
        else if (phase === 'fall') fall();
        else if (phase === 'boom') { hushed(14); heard = hear(blast.centre); impact(blast.centre); gustDue = true; brokeBefore = ruin?.broken ?? 0; debrisAt = t() + 0.42; }
        was = phase;
      }
      if (phase === 'gather' && gathering) charge(blast.charge);
      if (phase === 'boom') {
        if (gustDue && blast.shockR >= heard.d) { gustDue = false; gust(Math.min(1, blast.shockP * 1.2), heard.pan); }
        if (debrisAt && t() >= debrisAt) { const n = (ruin?.broken ?? 0) - brokeBefore; debrisAt = 0; if (n > 4) debris(Math.min(1, 0.25 + n / 200), heard.pan); }
      }
    },
    /** With no sound card: lets `dt` of it be worked out, and waits until it has been. */
    async advance(dt) { T += dt; const there = ctx.suspend(T); if (rendering) ctx.resume(); else rendering = ctx.startRendering(); await there; },
    /** With no sound card: works out the rest and gives all of it back as a WAV file, in base64. */
    async finish() {
      ctx.resume();
      const b = await rendering, n = b.length, data = new DataView(new ArrayBuffer(44 + n * 4)), L = b.getChannelData(0), Rr = b.getChannelData(1);
      const text = (at, s) => { for (let i = 0; i < s.length; i++) data.setUint8(at + i, s.charCodeAt(i)); };
      text(0, 'RIFF'); data.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 2, true);
      data.setUint32(24, RATE, true); data.setUint32(28, RATE * 4, true); data.setUint16(32, 4, true); data.setUint16(34, 16, true); text(36, 'data'); data.setUint32(40, n * 4, true);
      let peak = 0;
      for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Rr[i])) * 32767, true); }
      const bytes = new Uint8Array(data.buffer); let s = '';
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { wav: btoa(s), peak };
    },
  };
}
