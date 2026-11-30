// The title's music: one piece, played round and round while the title is up, faded out as a game is gone into and
// in again on coming back. It is a plain <audio>, not the game's own sound: a piece is minutes long, and is better
// played as it arrives than held whole in memory. A page may make no sound until a key or a click: until then it
// waits (`wake`).
// The pieces are by Kevin MacLeod (incompetech.com), CC BY 4.0, from Patch's library; see CREDITS.md.
//   level   how loud each is played, so that they are about as loud as one another
export const PIECES = [
  { id: 'achaidh', name: 'Achaidh Cheide', file: 'achaidh-cheide.ogg', level: 0.5 },
  { id: 'valley', name: 'Enchanted Valley', file: 'enchanted-valley.ogg', level: 0.58 },
  { id: 'evening', name: 'Evening Fall', file: 'evening-fall.ogg', level: 0.75 },
];

export function createMusic({ base = 'music/' } = {}) {
  const a = new Audio();
  a.loop = true; a.preload = 'none'; a.volume = 0;
  let piece = PIECES[0], want = false, off = false, quiet = false, hidden = false, waiting = false, master = 1, last = performance.now();
  const should = () => want && !off && !quiet && !hidden;
  const begin = () => { waiting = false; a.play().catch(() => { waiting = true; }); };
  // (in and out over a second or two, never cut; stopped once it is silent)
  setInterval(() => {
    const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000); last = now;
    const to = should() ? piece.level * master : 0, v = a.volume;
    if (to > v) { if (a.paused && !waiting) begin(); a.volume = Math.min(to, v + dt / 1.6 * piece.level); }
    else if (to < v) a.volume = Math.max(to, v - dt / 1.1 * piece.level);
    else if (to === 0 && !a.paused) a.pause();
  }, 40);
  const load = () => { a.src = base + piece.file; a.currentTime = 0; };
  load();
  return {
    pieces: PIECES,
    get piece() { return piece.id; },
    /** Which piece: it begins again from its beginning. */
    set piece(id) { const p = PIECES.find((x) => x.id === id) ?? PIECES[0]; if (p === piece) return; piece = p; a.pause(); a.volume = 0; load(); },
    /** Whether it should be playing (the title is up). */
    get on() { return want; }, set on(v) { want = Boolean(v); },
    /** Turned off in the settings; and silenced with all other sound. */
    set off(v) { off = Boolean(v); }, set quiet(v) { quiet = Boolean(v); },
    set hidden(v) { hidden = Boolean(v); },
    /** How loud, of how loud it was made (0 to 1): the player's own setting. Heard at once, not faded to. */
    set master(v) { const k = Math.min(1, Math.max(0, Number(v) || 0)); if (master > 0 && a.volume > 0) a.volume = Math.min(1, a.volume * k / master); master = k; },
    /** A key or a click has been made: a page may now make sound. */
    wake() { if (waiting && should()) begin(); },
    get playing() { return !a.paused; },
    /** For the checks: what is playing, how far in, and how loud. */
    get state() { return { file: a.src.split('/').pop(), at: a.currentTime, volume: a.volume, paused: a.paused }; },
  };
}

/**
 * Gather's music (gather.js): a choir and an organ, begun where the piece begins to climb, so that it is at its
 * height about when the ball is at its biggest. It plays while the spell is held and is cut off the instant it is
 * let go: the stillness before the ball falls is silence. ("Agnus Dei X" by Kevin MacLeod, CC BY 4.0: CREDITS.md.)
 * `ctx`: the game's sound card, if it has one (asked for when the piece is first played). Through it the piece is
 * played `boost` times as loud as it was recorded, which a page's own player cannot do, under a ceiling that keeps
 * its loudest moments from breaking up. Without it, it is played as loud as the player goes.
 */
export function createHymn({ base = 'music/', file = 'agnus-dei-x.ogg', from = 40, level = 1, boost = 2.6, ctx = null } = {}) {
  const a = new Audio();
  a.preload = 'none'; a.src = base + file; a.volume = 0; a.loop = true;
  let off = false, was = 'idle', v = 0, got = false, gain = null, tried = false, master = 1;
  const wire = () => {
    if (tried) return;
    tried = true;
    try {
      const c = ctx?.();
      if (!c || !c.createMediaElementSource) return;
      const src = c.createMediaElementSource(a), g = c.createGain(), lid = c.createDynamicsCompressor();
      g.gain.value = 0;
      Object.assign(lid.threshold, { value: -5 }); Object.assign(lid.knee, { value: 5 }); Object.assign(lid.ratio, { value: 14 }); Object.assign(lid.attack, { value: 0.004 }); Object.assign(lid.release, { value: 0.25 });
      src.connect(g); g.connect(lid); lid.connect(c.destination);
      gain = g; a.volume = 1;
    } catch { gain = null; }
  };
  return {
    /** Turned off with the rest of the music, in the settings. */
    set off(x) { off = Boolean(x); },
    /** How loud, of how loud it was made (0 to 1): the player's own setting. */
    set master(x) { master = Math.min(1, Math.max(0, Number(x) || 0)); },
    /** The spell has been taken up: the piece is fetched, so that it is there when it is cast. */
    ready() { if (!got) { got = true; a.preload = 'auto'; a.load(); } },
    /** Each frame: what Gather is doing, and whether all sound is silenced. */
    drive(g, quiet, dt) {
      const ph = g.phase;
      if (ph === 'rise' && was !== 'rise') { got = true; wire(); try { a.currentTime = from; } catch { /* from its beginning, then */ } a.play().catch(() => {}); }
      was = ph;
      // (it does not stop when the spell is let go: it is sung through the stillness and the fall, and over what the ball has done it dies away)
      const to = off || quiet ? 0 : ph === 'rise' ? 0.6 * level : ph === 'gather' ? level * (0.8 + 0.2 * g.heat) : ph === 'hush' || ph === 'fall' ? level : ph === 'after' ? level * 1.5 * Math.min(1, Math.max(0, (10 - g.landed) / 5)) : 0;
      // (in over a second or so; out in a tenth of one, if it is called off)
      v += (to - v) * Math.min(1, dt * (ph === 'after' ? 9 : to > v ? 1.3 : 12));
      if (gain) gain.gain.value = Math.max(0, v) * boost * (g.loud ?? 1) * master; else a.volume = Math.max(0, Math.min(1, v * master));
      if (v < 0.004 && to === 0 && !a.paused) a.pause();
    },
    /** For the checks: what is playing, how far in, and how loud. */
    get state() { return { file: a.src.split('/').pop(), at: a.currentTime, volume: gain ? gain.gain.value : a.volume, wired: Boolean(gain), paused: a.paused }; },
  };
}

/**
 * Zenith's music (zenith.js): the closing passage of "Fate and Fortune" by Scott Buckley (CC BY 4.0: CREDITS.md), cut
 * so that it gathers while the sun grows over the staff and its theme comes in as whoever cast it leaves the ground
 * (3.2 s after it is begun: tools are not needed to cut it again, but `from` and that 3.2 s must agree). It plays
 * through the swelling, the throw and the landing, and over what the landing does it dies away. Let go before
 * anything has come of it, it is cut off.
 * `ctx`: the game's sound card, as for Gather's choir: through it the piece is held under a ceiling, and is played
 * `boost` times as loud as it was cut.
 */
export function createAnthem({ base = 'music/', file = 'fate-and-fortune.ogg', from = 0.5, boost = 1.25, ctx = null } = {}) {
  const piece = { file, name: 'Fate and Fortune', boost };
  const a = new Audio();
  a.preload = 'none'; a.src = base + piece.file; a.volume = 0;
  let off = false, was = 'idle', v = 0, got = false, gain = null, tried = false, master = 1;
  const wire = () => {
    if (tried) return;
    tried = true;
    try {
      const c = ctx?.();
      if (!c || !c.createMediaElementSource) return;
      const src = c.createMediaElementSource(a), g = c.createGain(), lid = c.createDynamicsCompressor();
      g.gain.value = 0;
      Object.assign(lid.threshold, { value: -4 }); Object.assign(lid.knee, { value: 4 }); Object.assign(lid.ratio, { value: 12 }); Object.assign(lid.attack, { value: 0.004 }); Object.assign(lid.release, { value: 0.25 });
      src.connect(g); g.connect(lid); lid.connect(c.destination);
      gain = g; a.volume = 1;
    } catch { gain = null; }
  };
  return {
    get piece() { return piece.name; },
    /** Turned off with the rest of the music, in the settings. */
    set off(x) { off = Boolean(x); },
    /** How loud, of how loud it was made (0 to 1): the player's own setting. */
    set master(x) { master = Math.min(1, Math.max(0, Number(x) || 0)); },
    /** The spell has been taken up: the piece is fetched, so that it is there when it is cast. */
    ready() { if (!got) { got = true; a.preload = 'auto'; a.load(); } },
    /** Each frame: what Zenith is doing, and whether all sound is silenced. */
    drive(z, quiet, dt) {
      const ph = z.phase;
      if (ph === 'form' && was !== 'form') { got = true; wire(); try { a.currentTime = from; } catch { /* from its beginning, then */ } a.play().catch(() => {}); }
      was = ph;
      // (quiet while it gathers; full from the leap to the landing and through its shock; then it dies away over some seconds)
      const to = off || quiet ? 0 : ph === 'form' ? 0.62 : ph === 'rise' || ph === 'aloft' || ph === 'flight' ? 1 : ph === 'after' ? (z.landed < 0.45 ? 0.55 : 1.1) * Math.min(1, Math.max(0, (10.5 - z.landed) / 5.5)) : 0;
      // (it steps back under the blow of the landing for the instant of it, at once, and comes back as the frames let go)
      v += (to - v) * Math.min(1, dt * (ph === 'after' && z.landed < 0.45 ? 30 : to > v ? 3 : ph === 'idle' ? 9 : 1.6));
      if (gain) gain.gain.value = Math.max(0, v) * piece.boost * master; else a.volume = Math.max(0, Math.min(1, v * master));
      if (v < 0.004 && to === 0 && !a.paused) a.pause();
    },
    /** For the checks: what is playing, how far in, and how loud. */
    get state() { return { file: a.src.split('/').pop(), at: a.currentTime, volume: gain ? gain.gain.value : a.volume, wired: Boolean(gain), paused: a.paused }; },
  };
}
