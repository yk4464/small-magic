// Playing another player, on Patch: its rooms bring two players together (by an invite link, or a quick match of
// strangers) and pass their messages on, and a direct link between the two, where there is one, carries what is said
// many times a second without waiting on anything. Nothing here knows the duel's rules: it finds the other player,
// says when the first round begins, and carries what the duel has to say (duel.js: `online`, `told`).
//
// `window.patch` is only there when the game is played on Patch (or on a test link): anywhere else there is no
// online play, and the game is played against the rival it makes itself.
const GO_IN = 3000;       // how long after the second player comes the first round begins (ms)

export function createNet({ duel, onChange = () => {} }) {
  const patch = window.patch?.rooms ? window.patch : null;
  // what the page is told of it: off (no Patch), idle, joining, waiting (for the other player), playing
  const state = { phase: patch ? 'idle' : 'off', mode: null, code: null, rival: null, why: null, direct: false, maker: false };
  // (`rules`: which of the duel's rule sets a room made here is fought by; whoever was in the room first says)
  let room = null, link = null, going = false, rules = 'duel';
  const change = (next) => { Object.assign(state, next); onChange(state); };
  const other = () => room?.players.find((p) => p.id !== room.me.id) ?? null;

  /** Says a thing to the other player: certainly and in order, or (`certain` false) at once or not at all. */
  function send(message, certain = true) {
    if (!room || !going) return;
    try {
      if (link) link.send(message, { reliable: certain });
      else { const to = other(); if (to) room.send(message, { to: to.id }); }
    } catch { /* more than the way to them can carry: this one is let go */ }
  }
  function use(l) {
    link = l; change({ direct: true });
    l.on('message', (m) => duel.told(m));
    l.on('close', () => { if (link === l) { link = null; change({ direct: false }); } });
  }
  /** The round begins: both pages are told the same moment of the room's clock. */
  function begin(at, set, maker = false) {
    // (begun again, by the room's maker: the same match from its first round, by other rules perhaps)
    if (going && room) { duel.again(set ?? duel.set, at); onChange(state); return; }
    if (going || !room) return;
    const them = other();
    if (!them) return;
    going = true;
    // (whoever was in the room first has the nearer end)
    const side = room.players.findIndex((p) => p.id === room.me.id) === 0 ? 0 : 1;
    duel.online({ side, send, now: () => room.now(), rate: () => (link ? 30 : 15), fightAt: at, rival: them.name, set });
    if (room.isHost) try { room.setListed(false); } catch { /* not the host's any more */ }
    change({ phase: 'playing', rival: them.name, why: null, maker });
  }
  function end(why) {
    const r = room;
    room = null; link = null;
    const was = going; going = false;
    try { r?.leave(); } catch { /* gone already */ }
    if (was) duel.offline();
    change({ phase: patch ? 'idle' : 'off', mode: null, code: null, rival: null, why, direct: false, maker: false });
  }
  function enter(joined, mode) {
    room = joined; going = false;
    room.on('message', (m) => { if (m?.k === 'go') begin(m.at, m.set); else duel.told(m); });
    // (the second player has come: whoever was here says when it begins, and links the two directly if that can be)
    room.on('join', (player) => {
      if (going || room.players.length < 2) return;
      const at = room.now() + GO_IN;
      room.send({ k: 'go', at, set: rules }, { to: player.id });
      begin(at, rules, true);
      room.link(player.id).then(use, () => {});
    });
    room.on('link', use);
    room.on('leave', () => end(going ? 'left' : null));
    room.on('close', (why) => { if (room === joined) end(why?.code === 'left' ? null : 'lost'); });
    change({ phase: 'waiting', mode, code: room.code, why: null });
  }
  const attempt = async (mode, make) => {
    if (!patch || room) return;
    change({ phase: 'joining', mode, why: null });
    try { enter(await make(), mode); } catch (e) { change({ phase: 'idle', mode: null, why: e?.code ?? 'failed' }); }
  };

  return {
    state,
    get available() { return Boolean(patch); },
    get playing() { return going; },
    get room() { return room; },
    /** The room an invite link opened the game with, if any. */
    async launched() { try { return patch ? (await patch.getLaunch()).room : null; } catch { return null; } },
    /** A room of your own, for a friend to be sent the link to. */
    friend: () => attempt('friend', () => patch.rooms.create({ max: 2 })),
    /** Whoever else is looking for a duel, or a room to wait in until someone is. */
    quick: () => attempt('quick', () => patch.rooms.quickMatch({ max: 2 })),
    join: (code) => attempt('friend', () => patch.rooms.join(code)),
    /** The link to send a friend (Patch copies it, where it can): { link, copied }. */
    invite: async () => { try { return room ? await room.invite() : null; } catch { return null; } },
    leave: () => end(null),
    /** Which rules: for the next room made here; and, said by the maker of the room being played in, the match
     *  begins again by them for both. */
    get rules() { return rules; },
    setRules(key) {
      rules = key;
      const them = other();
      if (!going || !state.maker || !them) return;
      const at = room.now() + GO_IN;
      room.send({ k: 'go', at, set: key }, { to: them.id });
      begin(at, key);
    },
  };
}
