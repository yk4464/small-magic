// What a duel shows you over the world: the two lives, your spells, what was said, and what tells you a spell has
// landed. It is drawn in the game's own hand: the title's serif, parchment and gold on deep indigo, thin gold rims.
//
// Three things say a spell has landed, each where it will be seen whatever else is on the screen:
//   the mark    strokes that flash round the middle of the view, wherever the other wizard is and wherever you look:
//               wider and longer for a heavier hit, gold for the one that wins the round, and held, pale and small,
//               for as long as your frost is on them;
//   the number  what it took, written over everything at the place it landed: it lands with a pop, stays long enough
//               to be read, and drifts up and away. Hits that come close together are added into one number, so frost
//               is one number counting up and not a spray of ones. What is taken from you is written by your own life;
//   the life    the part just lost stays pale a moment before it drains away, so the size of a hit is read from the bar.
// Nothing here runs on its own clock: it is moved on by the duel's (`update(dt, ...)`), so it can be stepped by hand.
import * as THREE from 'three';
import FRAME from './duel-frame.json';
import { glyph } from './pads.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const RULE_NAMES = { now: '基础规则', duel: '竞技场与闪电', ring: '小型竞技场', fade: '衰减火球', spark: '闪电', blast: '强力爆炸' };
export const duelRuleName = (key) => RULE_NAMES[key] ?? '';
// THE SPELLS OF A DUEL, in the order they are shown. To add one, take one away or move one: this list, and nothing
// else here. Each has a socket made for it in the frame of your life, whatever their number.
//   k      its name, and what waits for it (a key of the wizard's `wait`), unless `wait` names another
//   art    its medallion: public/ui/<art>.webp
//   c      its colour, for its light
//   key    what calls it: a key's name, or L or R for a button of the mouse; `note`, a word beside that
//   pad    what calls it on a controller: a button named by where it is (pads.js)
//   needs  shown only under rules that have this turned on (`rules[needs].on`)
const SPELLS = [
  { k: 'spark', wait: 'bolt', art: 'lightning', c: '#9fc6ff', key: 'L', pad: 'r1', note: '点按', needs: 'spark' },
  { k: 'bolt', art: '1', c: '#ff9a3c', key: 'L', pad: 'r1', note: '长按' },
  { k: 'ward', art: 'ward', c: '#7fd8ff', key: 'R', pad: 'l2' },
  { k: 'wall', art: 'wall', c: '#f0bd62', key: 'F', pad: 'west' },
  { k: 'blast', art: '5', c: '#ff6a2a', key: 'Q', pad: 'north' },
  { k: 'frost', art: '2', c: '#9fe6ff', key: 'E', pad: 'l1' },
  { k: 'dash', art: 'dash', c: '#fff0c0', key: 'Shift', pad: 'r2' },
];
// The frame of a life is painted (public/ui/life-bar.webp, life-sockets.webp), and cut into parts so that it can be
// put together for any number of spells; where things are in it (duel-frame.json) is in the painting's own pixels.
// These turn those into parts of the frame's width and height.
const FX = (v) => `${(100 * v / FRAME.w).toFixed(3)}%`, FY = (v) => `${(100 * v / FRAME.h).toFixed(3)}%`;
// (a medallion is as large as sets its own gold rim just inside a socket's collar)
const GEMS = (n) => { const S = FRAME.strip; return S.x + (n ? S.start[1] + (n - 1) * (S.joins[0][1] - S.joins[0][0]) + S.end[1] - S.end[0] : S.start[1] - S.r) + 34; };
const MEDAL = 2 * FRAME.strip.r / FRAME.medal.rim * 1.025, RIM = 20 * FRAME.medal.rim;
// (eased: fast then settling; and one that goes past and comes back, for a thing landing)
const out3 = (t) => 1 - (1 - t) ** 3;
const back = (t) => { const c = 2.2; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

// how each kind of harm is written: top, middle and foot of its colour, and the glow round it
const INK = {
  fire: ['#fffef2', '#ffeaa6', '#ffb53c', 'rgba(255,170,60,.6)'],
  blast: ['#fffaf0', '#ffd492', '#ff7d3d', 'rgba(255,110,40,.65)'],
  frost: ['#ffffff', '#c6edff', '#6fc8ff', 'rgba(120,200,255,.55)'],
  spark: ['#ffffff', '#dfe6ff', '#9aa8ff', 'rgba(150,160,255,.6)'],
  slain: ['#ffffff', '#ffe9a6', '#ffb62e', 'rgba(255,200,90,.75)'],
  taken: ['#ffe1d8', '#ff7a66', '#d92b2b', 'rgba(255,60,50,.5)'],
  word: ['#ffffff', '#d7ecff', '#9fc9ee', 'rgba(140,190,255,.45)'],
};

const CSS = `
  #duel { position: fixed; inset: 0; z-index: 4; pointer-events: none; overflow: hidden; color: #f6ead0; font: 600 15px/1.2 var(--ui-serif); text-shadow: 0 1px 4px rgba(6,4,16,.8); --u: clamp(0.8px, 0.115vh, 1.6px); --lw: min(41vw, calc(var(--u) * 580)); }
  /* a life: one painted ornament in the hand of the spell medallions: a ring of rune-cut gold for the wizard's face
     and a slim window for the life (ui/life-bar.webp); yours has a socket for each of your spells set into its lower
     border (drawn from ui/life-sockets.webp). Where things are in it was measured from the painting. */
  #duel .life { position: absolute; top: calc(var(--u) * 8); width: var(--lw); aspect-ratio: ${FRAME.w} / ${FRAME.h}; font-size: calc(var(--lw) / 30); }
  #duel .life.you { left: calc(var(--u) * 14); --hi: #fff3c2; --core: #ffc33d; --mid: #f58a14; --deep: #c24a08; --dark: #6f2203; --hot: #ffd76a; --side: #ffb53c; }
  #duel .life.foe { right: calc(var(--u) * 14); --hi: #ffe4f6; --core: #ff8ad8; --mid: #ea44b4; --deep: #a71d86; --dark: #570c50; --hot: #ffb0ea; --side: #ff7fd2; }
  #duel .life .body { position: absolute; inset: 0; filter: drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 6) rgba(6,4,16,.7)); }
  #duel .life.foe .body { transform: scaleX(-1); }
  #duel .life .frame { position: absolute; inset: 0; width: 100%; height: 100%; }
  #duel .life .sockets { position: absolute; left: ${FX(FRAME.strip.x)}; top: ${FY(FRAME.strip.y)}; height: ${FY(FRAME.strip.h)}; }
  #duel .life .body > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  #duel .life .face { position: absolute; left: ${FX(FRAME.face.cx - FRAME.face.r * 1.05)}; top: ${FY(FRAME.face.cy - FRAME.face.r * 1.05)}; width: ${FX(FRAME.face.r * 2.1)}; aspect-ratio: 1; border-radius: 50%; overflow: hidden; background: #0b0716 url(people/portrait.webp) center / cover; }
  #duel .life .face::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(closest-side, rgba(10,6,20,0) 60%, rgba(10,6,20,.6)); box-shadow: inset 0 0 0 calc(var(--lw) * .0075) var(--side); }
  /* the life itself: under the frame, cut to its window (a little larger than it, to go under the frame's edge) */
  #duel .life .bar { position: absolute; left: ${FX(FRAME.window.x0)}; top: ${FY(FRAME.window.y0)}; width: ${FX(FRAME.window.x1 - FRAME.window.x0)}; height: ${FY(FRAME.window.y1 - FRAME.window.y0)}; -webkit-mask: url(ui/life-window.webp) center / 100% 100% no-repeat; mask: url(ui/life-window.webp) center / 100% 100% no-repeat; }
  #duel .life .bar > * { position: absolute; top: 0; bottom: 0; left: 0; }
  #duel .life .bed { right: 0; background: repeating-linear-gradient(115deg, rgba(255,255,255,.04) 0 1.5px, rgba(255,255,255,0) 1.5px 8px), linear-gradient(#05030c, #1b1235 62%, #140d29); box-shadow: inset 0 calc(var(--u) * 5) calc(var(--u) * 7) rgba(0,0,0,.85), inset 0 calc(var(--u) * -2) calc(var(--u) * 3) rgba(120,90,200,.18); }
  /* (what was just lost: struck white, it burns down through red as it goes) */
  #duel .life .lost { background: linear-gradient(#ffb9a3, #f1382c 45%, #9c1016 85%, #5a070d); }
  #duel .life .left { background: linear-gradient(var(--hi) 0%, var(--core) 20%, var(--mid) 50%, var(--deep) 80%, var(--dark) 100%); overflow: hidden; }
  #duel .life .left > * { position: absolute; }
  /* (energy going through it toward its end, slowly and faintly: it is felt more than seen; a hard light along its top; a darker foot) */
  #duel .life .flow { top: 0; bottom: 0; left: 0; width: calc(var(--u) * 2000); background-image: var(--flow); background-size: calc(var(--u) * 512) 100%; background-repeat: repeat-x; mix-blend-mode: overlay; opacity: .34; animation: duel-flow 22s linear infinite; }
  #duel .life .flow.b { background-image: var(--streak); mix-blend-mode: normal; opacity: .22; animation-duration: 13s; }
  @keyframes duel-flow { from { background-position-x: 0; } to { background-position-x: calc(var(--u) * 512); } }
  #duel .life .gloss { top: 12%; height: 22%; left: 0; right: 0; background: linear-gradient(rgba(255,255,255,.7), rgba(255,255,255,.08)); }
  #duel .life .foot { bottom: 0; height: 30%; left: 0; right: 0; background: linear-gradient(rgba(0,0,0,0), rgba(20,4,0,.45)); }
  #duel .life .edge { width: calc(var(--u) * 2.4); margin-left: calc(var(--u) * -2.4); background: #fff; box-shadow: 0 0 calc(var(--u) * 9) calc(var(--u) * 4) var(--hot), 0 0 calc(var(--u) * 3) calc(var(--u) * 1) #fff; }
  #duel .life .shine { background: #fff; opacity: 0; }
  /* rounds won: three jewels under the bar past the last socket, in the frame's own gold */
  #duel .life .bezel { stroke: #2a1a08; stroke-width: 4; stroke-linejoin: round; }
  #duel .life .facet { fill: #fff; opacity: .5; }
  #duel .life .gem { fill: #241a40; transition: fill .3s; }
  #duel .life .gem.won { fill: var(--side); filter: drop-shadow(0 0 10px var(--side)) drop-shadow(0 0 26px var(--side)); }
  #duel .life .gem + .facet { opacity: .16; } #duel .life .gem.won + .facet { opacity: .6; }
  #duel .life .name, #duel .life .hp { position: absolute; bottom: ${(100 * (FRAME.h - FRAME.border.top + 10) / FRAME.h).toFixed(2)}%; line-height: 1; text-transform: uppercase; color: #fff3cf; text-shadow: 0 calc(var(--u) * 1.5) 0 rgba(11,7,22,.9), 0 0 calc(var(--u) * 6) rgba(11,7,22,.9); }
  #duel .life .name { left: ${FX(FRAME.face.cx + FRAME.face.out + 26)}; font-size: 1em; letter-spacing: .12em; max-width: 56%; padding-bottom: .1em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #duel .life .hp { right: ${FX(FRAME.w - FRAME.life.x1 + 40)}; font-size: 1.32em; font-weight: 700; letter-spacing: .03em; font-variant-numeric: lining-nums tabular-nums; }
  #duel .life.foe .name { left: auto; right: ${FX(FRAME.face.cx + FRAME.face.out + 26)}; } #duel .life.foe .hp { right: auto; left: ${FX(FRAME.w - FRAME.life.x1 + 40)}; }
  /* (little left: the frame burns red, in and out, and what is left beats with it) */
  @keyframes duel-low { 0%, 100% { filter: drop-shadow(0 0 calc(var(--u) * 3) rgba(255,50,40,.6)) drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 6) rgba(6,4,16,.7)); } 50% { filter: drop-shadow(0 0 calc(var(--u) * 13) rgba(255,60,40,1)) drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 6) rgba(6,4,16,.7)); } }
  @keyframes duel-beat { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.45) saturate(1.2); } }
  #duel .life.low .body { animation: duel-low .85s ease-in-out infinite; }
  #duel .life.low .left { animation: duel-beat .85s ease-in-out infinite; }
  #duel .life.low .hp { color: #ff9585; }
  #duel .round { position: absolute; top: calc(var(--u) * 8); left: 50%; width: calc(var(--u) * 74); margin-left: calc(var(--u) * -37); text-align: center; color: #f1d9a4; }
  #duel .round svg { display: block; width: 100%; height: auto; filter: drop-shadow(0 calc(var(--u) * 2) calc(var(--u) * 5) rgba(6,4,16,.65)); }
  #duel .round b { position: absolute; left: 0; right: 0; top: calc(var(--u) * 24); font-size: calc(var(--u) * 26); line-height: 1; font-weight: 700; letter-spacing: .04em; }
  #duel .round small { display: block; margin-top: calc(var(--u) * 3); font-size: calc(var(--u) * 10.5); letter-spacing: .08em; text-transform: uppercase; opacity: .85; }
  #duel .round em { display: block; margin-top: calc(var(--u) * 5); margin-left: -100%; margin-right: -100%; font-style: normal; font-size: calc(var(--u) * 12.5); letter-spacing: .08em; text-transform: uppercase; color: #fff3cf; white-space: nowrap; }
  #duel .said { position: absolute; top: 27%; left: 0; right: 0; text-align: center; font-size: clamp(28px, 5.4vh, 64px); letter-spacing: .2em; text-transform: uppercase; color: #f1d9a4; opacity: 0; transition: opacity .25s; text-shadow: 0 2px 14px rgba(6,4,16,.85); }
  #duel .said.on { opacity: 1; }
  #duel .aim { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
  #duel .aim .dot { position: absolute; left: -3px; top: -3px; width: 6px; height: 6px; border-radius: 50%; background: #fff6dc; box-shadow: 0 0 0 1.5px rgba(17,12,34,.6); }
  #duel .aim svg { position: absolute; left: -48px; top: -48px; width: 96px; height: 96px; overflow: visible; opacity: 0; filter: drop-shadow(0 0 3px rgba(17,12,34,.9)); }
  #duel .aim path { fill: var(--c, #fff6dc); stroke: rgba(17,12,34,.85); stroke-width: .7; }
  #duel .aim circle { fill: none; stroke: var(--c, #fff6dc); stroke-width: 1.4; opacity: 0; }
  /* the spells: each medallion sits in its socket, under the frame's gold, so that the collar holds it; what is said
     about it (a light round it, a line round its rim, a number, what calls it) is over the frame. And under the middle
     of the view, small, only those that are not ready. */
  #duel .set { position: absolute; inset: 0; --s: calc(var(--lw) * ${(MEDAL / FRAME.w).toFixed(5)}); }
  #duel .soon { position: absolute; left: 50%; top: calc(50% + var(--u) * 60); transform: translateX(-50%); display: flex; gap: calc(var(--u) * 7); --s: calc(var(--u) * 36); }
  #duel .sp { position: relative; flex: none; width: var(--s); height: var(--s); }
  #duel .set .sp { position: absolute; margin: calc(var(--s) * -.5) 0 0 calc(var(--s) * -.5); }
  #duel .soon .sp { display: none; opacity: var(--o, 1); transform: scale(var(--z, 1)); } #duel .soon .sp.show { display: block; }
  #duel .sp .art { position: absolute; inset: 0; }
  #duel .sp img { position: absolute; inset: 0; width: 100%; height: 100%; }
  /* (not ready: it is dark and without colour, and its colour comes back round it as a clock's hand goes) */
  #duel .sp .dim { filter: grayscale(.8) brightness(.4); }
  #duel .soon .sp .dim { filter: grayscale(.8) brightness(.4) drop-shadow(0 calc(var(--u) * 2) calc(var(--u) * 4) rgba(6,4,16,.65)); }
  #duel .sp .lit { -webkit-mask-image: conic-gradient(#000 calc(var(--p, 1) * 1turn), transparent 0); mask-image: conic-gradient(#000 calc(var(--p, 1) * 1turn), transparent 0); }
  #duel .sp.on .lit { filter: brightness(1.2) saturate(1.1); }
  #duel .sp .halo { position: absolute; inset: ${(50 * (1 - FRAME.medal.rim)).toFixed(2)}%; border-radius: 50%; opacity: var(--h, 0); box-shadow: 0 0 calc(var(--s) * .2) calc(var(--s) * .045) var(--c), inset 0 0 calc(var(--s) * .16) calc(var(--s) * .02) var(--c); }
  #duel .sp > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; fill: none; transform: scale(var(--z, 1)); }
  #duel .soon .sp > svg { transform: none; }
  #duel .sp .arc { stroke: #fff6dc; stroke-width: 1.8; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: calc(1 - var(--g, 0)); opacity: var(--ga, 0); filter: drop-shadow(0 0 1.6px var(--c)); }
  #duel .sp .flash { stroke: var(--c); stroke-width: 2.6; opacity: var(--f, 0); transform: scale(var(--fs, 1)); filter: drop-shadow(0 0 2.5px var(--c)); }
  #duel .sp b { position: absolute; left: 0; right: 0; top: 50%; transform: translateY(-54%); text-align: center; font-size: calc(var(--s) * .4); font-weight: 700; line-height: 1; color: #fff6dc; font-variant-numeric: lining-nums; text-shadow: 0 calc(var(--u) * 1.5) 0 #0b0716, 0 0 calc(var(--u) * 3) #0b0716, 0 0 calc(var(--u) * 7) #0b0716; }
  /* what calls it, under its socket: a key, or a mouse with one button lit and a word */
  #duel .sp i { position: absolute; left: 50%; top: ${(50 + 100 * (FRAME.strip.collar + 16) / MEDAL).toFixed(1)}%; transform: translateX(-50%); display: flex; align-items: center; justify-content: center; gap: calc(var(--s) * .06); box-sizing: border-box; min-width: calc(var(--s) * .34); height: calc(var(--s) * .34); padding: 0 calc(var(--s) * .1); border-radius: calc(var(--s) * .17); background: rgba(17,12,34,.82); box-shadow: inset 0 0 0 1px rgba(241,217,164,.55); font-style: normal; font-weight: 600; font-size: calc(var(--s) * .2); line-height: 1; letter-spacing: .05em; text-transform: uppercase; white-space: nowrap; color: #f1d9a4; text-shadow: none; }
  #duel .sp i.m { background: none; box-shadow: none; padding: 0; height: calc(var(--s) * .36); }
  #duel .sp i svg { flex: none; display: block; width: calc(var(--s) * .24); height: calc(var(--s) * .36); overflow: visible; filter: drop-shadow(0 calc(var(--u) * 1) calc(var(--u) * 2) rgba(6,4,16,.7)); }
  /* (a pad's mark, with its word under it: two side by side would run into the next socket's) */
  #duel .sp i.pad { flex-direction: column; height: auto; gap: calc(var(--s) * .035); font-size: calc(var(--s) * .215); }
  #duel .sp i.pad svg { width: 100%; height: 100%; filter: none; }
  #duel .sp i.pad em { font-size: calc(var(--s) * .16); letter-spacing: .1em; }
  #duel .sp i em { font-style: normal; font-size: calc(var(--s) * .19); text-shadow: 0 calc(var(--u) * 1) 0 #0b0716, 0 0 calc(var(--u) * 3) #0b0716, 0 0 calc(var(--u) * 6) #0b0716; }
  #duel .struck { position: absolute; inset: 0; box-shadow: inset 0 0 140px 30px rgba(255,40,30,.75); opacity: 0; }
  #duel .chill { position: absolute; inset: 0; box-shadow: inset 0 0 160px 40px rgba(150,215,255,.8); opacity: 0; transition: opacity .2s; }
  #duel .num { position: absolute; left: 0; top: 0; white-space: nowrap; font: 700 32px/1 var(--ui-serif); font-variant-numeric: lining-nums; letter-spacing: .01em; text-shadow: none; will-change: transform, opacity; opacity: 0;
    filter: drop-shadow(0 .07em 0 rgba(17,12,34,.85)) drop-shadow(0 0 .3em var(--g)); }
  #duel .num .edge { position: absolute; left: 0; top: 0; color: #130d26; -webkit-text-stroke: .2em #130d26; }
  #duel .num .face { position: relative; background: linear-gradient(var(--a) 12%, var(--b) 55%, var(--c) 92%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  #duel .ring { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; }
  #duel .ring::before { content: ''; position: absolute; left: -40px; top: -40px; width: 80px; height: 80px; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--c), 0 0 12px var(--g); }
  body.shot #duel { display: none; }`;

export function createDuelHud({ rules, camera }) {
  const hud = document.createElement('div');
  hud.id = 'duel';
  // A spell is its painted medallion (public/ui, one set with the meadow's). In the frame it is in two layers, under
  // the gold and over it; under the middle of the view it is all in one.
  const mouse = (right) => `<svg viewBox="0 0 14 20"><rect x="1" y="1" width="12" height="18" rx="6" fill="rgba(17,12,34,.82)" stroke="#f1d9a4" stroke-width="1.1"/><path d="${right ? 'M7 1 a6 6 0 0 1 6 6 v2 h-6 Z' : 'M7 1 a6 6 0 0 0 -6 6 v2 h6 Z'}" fill="#f1d9a4"/><path d="M7 1 v8 M1 9 h12" stroke="#f1d9a4" stroke-width="1.1"/></svg>`;
  const artOf = (s) => `<span class="art"><img class="dim" src="ui/${s.art}.webp" alt="" draggable="false"><img class="lit" src="ui/${s.art}.webp" alt="" draggable="false"></span>`;
  // (what calls it: by the keys and the mouse, or by the pad in hand, drawn as that pad has it)
  let device = 'keys';
  const capOf = (s, note) => (device !== 'keys' && s.pad ? `<i class="m pad">${glyph(device, s.pad)}${note ? `<em>${note}</em>` : ''}</i>`
    : s.key === 'L' || s.key === 'R' ? `<i class="m">${mouse(s.key === 'R')}${note ? `<em>${note}</em>` : ''}</i>` : `<i>${s.key}</i>`);
  const saidOf = (s, cap) => `<span class="halo"></span><svg viewBox="-20 -20 40 40"><circle class="flash" r="${(RIM * 0.99).toFixed(2)}"/><circle class="arc" r="${(RIM * 0.93).toFixed(2)}" pathLength="1" transform="rotate(-90)"/></svg><b></b>${cap}`;
  const nearOf = (s) => `<div class="sp" data-k="${s.k}" style="--c:${s.c}">${artOf(s)}${saidOf(s, '')}</div>`;
  // A life: the painted frame, and under it, seen through its two windows, the wizard's face and the life itself;
  // three jewels for rounds won, the name, and what is left. Yours has its spells in it as well. (Painted for the
  // left of the screen; the other's is turned over.)
  const lifeOf = (who, name) => {
    const g = `duel-gold-${who}`, mine = who === 'you';
    const jewel = (cx, cy, r) => `<path class="bezel" fill="url(#${g})" d="M${cx - r} ${cy} L${cx} ${cy - r} L${cx + r} ${cy} L${cx} ${cy + r} Z"/><path class="gem" d="M${cx - r * 0.6} ${cy} L${cx} ${cy - r * 0.6} L${cx + r * 0.6} ${cy} L${cx} ${cy + r * 0.6} Z"/><path class="facet" d="M${cx - r * 0.6} ${cy} L${cx} ${cy - r * 0.6} L${cx + r * 0.6} ${cy} Z"/>`;
    return `<div class="life ${who}"><div class="body">
    <div class="face"></div>
    <div class="bar"><i class="bed"></i><i class="lost"></i><i class="left"><i class="flow"></i><i class="flow b"></i><i class="gloss"></i><i class="foot"></i></i><i class="edge"></i><i class="shine"></i></div>
    ${mine ? '<div class="set under"></div>' : ''}
    <img class="frame" src="ui/life-bar.webp" alt="" draggable="false">
    ${mine ? '<canvas class="sockets"></canvas>' : ''}
    <svg viewBox="0 0 ${FRAME.w} ${FRAME.h}"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e0a0"/><stop offset=".45" stop-color="#c8963f"/><stop offset="1" stop-color="#7a5320"/></linearGradient></defs>
      <g class="gems" transform="translate(${GEMS(SPELLS.length)} ${FRAME.border.foot + 50})">${[0, 1, 2].map((k) => jewel(148 - k * 60, 0, 25)).join('')}</g>
    </svg>
    ${mine ? '<div class="set over"></div>' : ''}
    </div><div class="name">${name}</div><div class="hp"></div></div>`;
  };
  const tick = (a) => `<path transform="rotate(${a} 48 48)" d="M48 36 L50 28 L48 21 L46 28 Z"/>`;
  hud.innerHTML = `<style>${CSS}</style>
  <div class="chill"></div><div class="struck"></div>
  ${lifeOf('you', '你')}${lifeOf('foe', '对手')}
  <div class="round"><svg viewBox="0 0 80 80"><defs><linearGradient id="duel-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8dc"/><stop offset=".3" stop-color="#f3d58c"/><stop offset=".62" stop-color="#c99a45"/><stop offset="1" stop-color="#7d5a22"/></linearGradient></defs><circle cx="40" cy="40" r="35" fill="rgba(17,12,34,.86)"/><circle cx="40" cy="40" r="35" fill="none" stroke="url(#duel-gold)" stroke-width="2.6"/><circle cx="40" cy="40" r="30" fill="none" stroke="#fff3cf" stroke-width=".9" opacity=".75"/>${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 40 40)" d="M40 1 l4 4 l-4 4 l-4 -4 Z" fill="url(#duel-gold)" stroke="#130d26" stroke-width=".7"/>`).join('')}</svg><b></b><small>回合</small><em></em></div>
  <div class="said"></div>
  <div class="aim"><svg viewBox="0 0 96 96">${[45, 135, 225, 315].map(tick).join('')}<circle cx="48" cy="48" r="20"/></svg><div class="dot"></div></div>
  <div class="soon">${SPELLS.map(nearOf).join('')}</div>`;
  document.body.appendChild(hud);
  const q = (s) => hud.querySelector(s);
  const el = { name: q('.foe .name'), round: q('.round b'), rules: q('.round em'), said: q('.said'), struck: q('.struck'), chill: q('.chill'), mark: q('.aim svg'), markRing: q('.aim circle') };

  // --- the spells ---
  // Each is shown twice. In its socket in the frame of your life: lit when it can be cast; dark while it cannot, its
  // colour coming back round it, with the seconds left written on it when that is long; lit up and ringed with light
  // while it is in use, with a line round its rim for how far it has gathered or how much of it is left; and a ring
  // leaps from it as it comes back. And small under the middle of the view, where the eye is in a fight: only those
  // that are not ready, and only the ones that are long enough gone to be worth knowing (a second of waiting after a
  // lightning is learned by the hand).
  const put = (e, name, v) => { const had = (e.vars ??= {}); if (had[name] !== v) { had[name] = v; e.style.setProperty(name, v); } };
  const spells = SPELLS.map((s) => { const near = q(`.soon [data-k="${s.k}"]`); return { ...s, near, under: null, over: null, nums: [near.querySelector('b')], total: 0, was: 0, back: 9, lift: 0, said: '', shown: false, on: false }; });
  const BACK = 0.34, WORTH = 1.5;
  // The row of sockets, for the spells there are now: put together from the painted strip a socket's middle to the
  // next one's, so that it is as long as they are many, and the medallions and what calls them set at each socket.
  const S = FRAME.strip, strip = new Image(), sockets = q('.life.you .sockets'), under = q('.set.under'), over = q('.set.over'), gems = q('.life.you .gems');
  let laid = null, parts = [];
  const drawRow = () => {
    if (!strip.complete || !strip.naturalWidth || !parts.length) return;
    const c = sockets.getContext('2d'); c.clearRect(0, 0, sockets.width, sockets.height);
    let x = 0; for (const [a, b] of parts) { c.drawImage(strip, a, 0, b - a, S.h, x, 0, b - a, S.h); x += b - a; }
  };
  strip.onload = drawRow; strip.src = 'ui/life-sockets.webp';
  function lay(list) {
    parts = list.length ? [S.start, ...list.slice(1).map((_, i) => S.joins[i % S.joins.length]), S.end] : [];
    const long = parts.reduce((a, [x0, x1]) => a + x1 - x0, 0);
    sockets.width = Math.max(1, long); sockets.height = S.h; sockets.style.width = FX(long); sockets.style.display = list.length ? '' : 'none';
    drawRow();
    under.innerHTML = ''; over.innerHTML = '';
    let x = S.x + S.start[1];
    for (const s of spells) { s.under = s.over = null; s.nums.length = 1; s.said = null; s.on = false; s.near.classList.remove('on'); }
    list.forEach((s, i) => {
      if (i) x += parts[i][1] - parts[i][0];
      const at = `left:${FX(x)};top:${FY(S.y + S.cy)};--c:${s.c}`;
      under.insertAdjacentHTML('beforeend', `<div class="sp" style="${at}">${artOf(s)}</div>`);
      over.insertAdjacentHTML('beforeend', `<div class="sp" style="${at}">${saidOf(s, capOf(s, s.note && rules.spark.on ? s.note : ''))}</div>`);
      s.under = under.lastElementChild; s.over = over.lastElementChild; s.nums.push(s.over.querySelector('b'));
    });
    gems.setAttribute('transform', `translate(${GEMS(list.length)} ${FRAME.border.foot + 50})`);
  }
  function drawSpells(dt, you) {
    const shown = spells.filter((s) => !s.needs || rules[s.needs].on), key = `${shown.map((s) => s.k).join()} ${rules.spark.on} ${device}`;
    if (key !== laid) { laid = key; lay(shown); }
    for (const s of spells) {
      const k = s.k, left = k === 'dash' ? (you.dashes > 0 ? 0 : you.wait.dash) : you.wait[s.wait ?? k];
      // (how long it has to wait is taken from the wait itself, as it begins: the rules may be changed under it)
      if (left > s.was + 1e-3) s.total = left; else if (left <= 0 && s.was > 0) s.back = 0;
      s.was = left; s.back += dt;
      if (!s.over) { if (s.shown) { s.shown = false; s.near.classList.remove('show'); } continue; }
      const p = left > 0 ? 1 - left / Math.max(s.total, 1e-3) : 1;
      // in use, and how far (the line round its rim)
      let on = false, g = 0;
      if (k === 'spark') on = you.hold >= 0 && you.hold < rules.fire.free;
      else if (k === 'bolt') { on = you.hold >= 0 && (!rules.spark.on || you.hold >= rules.fire.free); g = on ? clamp(you.hold / rules.fire.full, 0, 1) : 0; }
      else if (k === 'ward') { on = you.ward >= 0; g = on ? 1 - you.ward / rules.ward.lasts : 0; }
      else if (k === 'blast') { on = you.gather >= 0; g = on ? you.gather : 0; }
      else if (k === 'frost') { on = you.frost >= 0; g = on ? 1 - you.frost / rules.frost.lasts : 0; }
      else if (k === 'dash') on = you.dash > 0;
      s.lift += ((on ? 1 : 0) - s.lift) * Math.min(1, dt * 18);
      const b = s.back < BACK ? s.back / BACK : 1, leap = 1 - out3(b);
      const text = left > 0 && s.total >= 2 ? String(Math.ceil(left)) : '';
      if (text !== s.said) { s.said = text; for (const n of s.nums) n.textContent = text; }
      if (on !== s.on) { s.on = on; s.under.classList.toggle('on', on); }
      const show = s.total >= WORTH && (left > 0 || b < 1);
      if (show !== s.shown) { s.shown = show; s.near.classList.toggle('show', show); }
      put(s.under, '--p', p.toFixed(3));
      for (const e of [s.over, s.near]) {
        if (e === s.near && !show) continue;
        if (e === s.near) put(e, '--p', p.toFixed(3));
        put(e, '--z', (1 + (e === s.near ? 0.3 : 0.12) * leap).toFixed(3));
        put(e, '--f', (b < 1 ? 1 - b : 0).toFixed(3)); put(e, '--fs', (1 + 0.3 * out3(b)).toFixed(3));
        put(e, '--g', g.toFixed(3)); put(e, '--ga', g > 0 ? '1' : '0');
      }
      put(s.over, '--h', Math.max(s.lift, b < 1 ? 1 - b : 0).toFixed(3));
      if (show) put(s.near, '--o', (left > 0 ? 0.94 : 0.94 * (1 - b * b)).toFixed(3));
    }
  }

  // --- the lives: what is left, and over it for a moment what was just lost ---
  // (energy for the lives to have going through them: streaks of light and dark, drawn once, that join end to end)
  {
    const c = document.createElement('canvas'), W = 512, H = 48; c.width = W; c.height = H;
    const x2 = c.getContext('2d'), im = x2.createImageData(W, H);
    let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const grid = (nx, ny) => { const g = Array.from({ length: nx * ny }, rnd); return (u, v) => { const x = u * nx, y = v * ny, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), at = (a, b) => g[(((b % ny) + ny) % ny) * nx + (((a % nx) + nx) % nx)]; return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy; }; };
    // (few across and many up and down: long streaks, as of something that flows)
    const a = grid(4, 6), b = grid(9, 13), d = grid(21, 22);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, n = a(u + b(u, v) * 0.06, v) * 0.5 + b(u, v + a(u, v) * 0.2) * 0.32 + d(u, v) * 0.18, k = (y * W + x) * 4, t = clamp((n - 0.5) * 4.4 + 0.5, 0, 1);
      im.data[k] = im.data[k + 1] = im.data[k + 2] = 255 * t; im.data[k + 3] = 255;
    }
    x2.putImageData(im, 0, 0);
    hud.style.setProperty('--flow', `url(${c.toDataURL()})`);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, n = b(u * 1.0 + a(u, v) * 0.1, v * 0.7 + 0.3) * 0.6 + d(u, v * 0.5) * 0.4, k = (y * W + x) * 4;
      im.data[k] = 255; im.data[k + 1] = 250; im.data[k + 2] = 225; im.data[k + 3] = 255 * clamp((n - 0.56) * 4.2, 0, 1) * (0.35 + 0.65 * Math.sin(Math.PI * v));
    }
    x2.putImageData(im, 0, 0);
    hud.style.setProperty('--streak', `url(${c.toDataURL()})`);
  }
  const lives = Object.fromEntries(['you', 'foe'].map((who) => [who, { root: q(`.life.${who}`), left: q(`.${who} .left`), lost: q(`.${who} .lost`), shine: q(`.${who} .shine`), edge: q(`.${who} .edge`), hp: q(`.${who} .hp`), gems: [...hud.querySelectorAll(`.${who} .gem`)], anchor: q(`.${who} .frame`), was: rules.health, shown: rules.health, hold: 0, flash: 0, said: -1, won: -1 }]));
  function life(who, hp, won, dt) {
    const L = lives[who];
    if (hp < L.was - 1e-3) { L.hold = 0.42; L.flash = 1; } else if (hp > L.was) { L.shown = hp; L.hold = 0; }
    L.was = hp;
    L.hold -= dt;
    // (what was lost waits, then burns down quickly at first and gently at the end)
    if (L.hold <= 0) L.shown = Math.max(hp, L.shown - Math.max(18, (L.shown - hp) * 5) * dt);
    L.flash = Math.max(0, L.flash - dt * 5);
    const W0 = FRAME.window, L0 = FRAME.life, from = 100 * (L0.x0 - W0.x0) / (W0.x1 - W0.x0), span = 100 * (L0.x1 - L0.x0) / (W0.x1 - W0.x0);
    const long = (v) => `${(from + span * clamp(v / rules.health, 0, 1)).toFixed(2)}%`;
    L.left.style.width = long(hp); L.lost.style.width = long(L.shown); L.shine.style.width = long(L.shown);
    L.shine.style.opacity = (0.95 * L.flash).toFixed(3);
    // (a bright line with a glow at the end of what is left)
    L.edge.style.left = long(hp); L.edge.style.opacity = hp > 0.5 && hp < rules.health - 0.5 ? 1 : 0;
    const n = Math.max(0, Math.ceil(hp - 1e-6));
    if (n !== L.said) { L.said = n; L.hp.textContent = n; L.root.classList.toggle('low', n > 0 && n <= rules.health * 0.25); }
    if (won !== L.won) { L.won = won; L.gems.forEach((g, k) => g.classList.toggle('won', k < won)); }
  }

  // --- the mark round the middle of the view ---
  const mark = { t: 9, lasts: 0.25, power: 0, kind: 'fire', held: 0, now: 0 };
  function drawMark(dt, biting) {
    mark.t += dt; mark.now += dt;
    mark.held += ((biting ? 1 : 0) - mark.held) * Math.min(1, dt * 12);
    const p = mark.t / mark.lasts, on = p < 1 ? 1 - p ** 2.2 : 0, slain = mark.kind === 'slain';
    // (it lands wide and closes to its place; a heavier hit lands wider and bigger)
    const size = p < 1 ? (0.86 + 0.5 * mark.power) * (1 + (0.55 + 0.4 * mark.power) * (1 - out3(Math.min(1, p * 3.2)))) : 0.7;
    const still = mark.held * (0.42 + 0.1 * Math.sin(mark.now * 11));
    const show = Math.max(on, still), ink = INK[on > still ? mark.kind : 'frost'];
    el.mark.style.opacity = show.toFixed(3);
    el.mark.style.transform = `scale(${(on > still ? size : 0.72).toFixed(3)}) rotate(${on > still && slain ? 45 * out3(Math.min(1, p * 2)) : 0}deg)`;
    el.mark.style.setProperty('--c', mark.power > 0.6 || slain ? ink[1] : ink[0]);
    // (the winning hit, and a heavy one, throw a ring out as well)
    const ringOn = p < 1 && (slain || mark.power > 0.6);
    el.markRing.style.opacity = ringOn ? (0.9 * (1 - p)).toFixed(3) : 0;
    el.markRing.setAttribute('r', (16 + (slain ? 26 : 14) * out3(Math.min(1, p))).toFixed(1));
  }

  // --- the numbers ---
  const pool = Array.from({ length: 14 }, () => { const e = document.createElement('span'); e.className = 'num'; e.innerHTML = '<span class="edge"></span><span class="face"></span>'; hud.appendChild(e); return { e, edge: e.firstChild, face: e.lastChild, on: false }; });
  const rings = Array.from({ length: 4 }, () => { const e = document.createElement('div'); e.className = 'ring'; hud.appendChild(e); return { e, t: 9 }; });
  const at2 = new THREE.Vector3();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
  /** Where a place in the world is on the screen (px), kept inside it; what is behind you is put at the nearer edge. */
  function onScreen(p, out) {
    at2.copy(p).project(camera);
    let x = at2.x, y = at2.y;
    if (at2.z > 1) { x = -x; y = -1; x = x >= 0 ? 1 : -1; }
    out.x = clamp((x * 0.5 + 0.5) * innerWidth, 46, innerWidth - 46); out.y = clamp((-y * 0.5 + 0.5) * innerHeight, 70, innerHeight - 130);
    return out;
  }
  function write(n, text, ink, px) {
    n.edge.textContent = text; n.face.textContent = text;
    n.e.style.setProperty('--a', ink[0]); n.e.style.setProperty('--b', ink[1]); n.e.style.setProperty('--c', ink[2]); n.e.style.setProperty('--g', ink[3]);
    n.e.style.fontSize = `${px.toFixed(1)}px`;
  }
  const sizeOf = (amount, big) => clamp(21 + amount * 0.62, 22, 52) * (big ? 1.22 : 1) * clamp(innerHeight / 900, 0.72, 1.5);
  function number({ who, amount, kind, at, slain }) {
    const taken = who === 'you', ink = INK[slain ? 'slain' : taken ? 'taken' : kind];
    // (added to one already there for the same wizard, if that one is young enough: it is struck again, and stays)
    let n = pool.find((m) => m.on && m.who === who && m.word === undefined && m.age < (m.kind === 'frost' && kind === 'frost' ? 9 : 0.55) && m.kind === kind && m.gone === 0);
    if (n) {
      const was = Math.round(n.value); n.value += amount;
      if (Math.round(n.value) !== was || slain) { n.bump = kind === 'frost' ? 0.45 : 1; n.struck = 0; }
      n.hold = kind === 'frost' ? 0.5 : 0.34; n.slain ||= slain;
      if (!taken) n.at.copy(at);
    } else {
      n = pool.find((m) => !m.on) ?? pool.reduce((a, b) => (a.age > b.age ? a : b));
      Object.assign(n, { on: true, who, kind, value: amount, age: 0, struck: 0, bump: 1, hold: kind === 'frost' ? 0.5 : 0.34, gone: 0, slain, word: undefined, at: (n.at ?? new THREE.Vector3()).copy(at), dx: rnd() * 26, lean: rnd() * 5, sx: 0, sy: 0 });
      n.at.x += rnd() * 0.2; n.at.y += 0.55 + rnd() * 0.12; n.at.z += rnd() * 0.2;
    }
    write(n, `${taken ? '−' : ''}${Math.max(1, Math.round(n.value))}`, INK[n.slain ? 'slain' : taken ? 'taken' : kind], sizeOf(n.value, n.slain));
    if ((n.slain || amount >= 30) && !taken) { const r = rings.reduce((a, b) => (a.t > b.t ? a : b)); r.t = 0; r.n = n; r.e.style.setProperty('--c', ink[1]); r.e.style.setProperty('--g', ink[3]); }
  }
  function word(text, at) {
    const n = pool.find((m) => !m.on) ?? pool.reduce((a, b) => (a.age > b.age ? a : b));
    Object.assign(n, { on: true, who: 'foe', kind: 'word', word: text, value: 0, age: 0, struck: 0, bump: 0.7, hold: 0.3, gone: 0, slain: false, at: (n.at ?? new THREE.Vector3()).copy(at), dx: rnd() * 14, lean: 0, sx: 0, sy: 0 });
    n.at.y += 0.6;
    write(n, text, INK.word, 20 * clamp(innerHeight / 900, 0.72, 1.5));
  }
  const spot = { x: 0, y: 0 };
  function drawNumbers(dt) {
    for (const n of pool) {
      if (!n.on) continue;
      n.age += dt; n.struck += dt; n.hold -= dt;
      if (n.hold <= 0) n.gone += dt;
      const lasts = 0.62;
      if (n.gone >= lasts) { n.on = false; n.e.style.opacity = 0; continue; }
      // (where it is: over the place it landed, or past the tip of your own life for what you took)
      if (n.who === 'you' && n.word === undefined) { const r = lives.you.anchor.getBoundingClientRect(); spot.x = r.right + r.height * 0.3; spot.y = r.top + r.height * 0.5; } else onScreen(n.at, spot);
      // (it lands with a pop that goes past its size and comes back; struck again, a smaller one)
      const pop = n.struck < 0.2 ? 1 + n.bump * 0.34 * (1 - n.struck / 0.2) * (n.age < 0.2 ? 1 : 0.8) : 1, arrive = n.age < 0.14 ? back(n.age / 0.14) : 1;
      const g = n.gone / lasts, rise = 62 * out3(g) * clamp(innerHeight / 900, 0.72, 1.5);
      n.e.style.opacity = (n.age < 0.05 ? n.age / 0.05 : 1 - Math.max(0, (g - 0.35) / 0.65) ** 1.4).toFixed(3);
      n.e.style.transform = `translate(${(spot.x + n.dx * (0.35 + 0.65 * out3(g))).toFixed(1)}px, ${(spot.y - 8 - rise).toFixed(1)}px) translate(-50%, -50%) rotate(${(n.lean * (1 - g * 0.5)).toFixed(2)}deg) scale(${(Math.max(0.01, arrive) * pop * (1 - 0.12 * g)).toFixed(3)})`;
      n.sx = spot.x; n.sy = spot.y - 8;
    }
    for (const r of rings) {
      if (r.t > 0.4) { r.e.style.opacity = 0; continue; }
      r.t += dt;
      const p = Math.min(1, r.t / 0.4);
      r.e.style.opacity = (0.95 * (1 - p) ** 1.5).toFixed(3);
      r.e.style.transform = `translate(${r.n.sx.toFixed(1)}px, ${r.n.sy.toFixed(1)}px) scale(${(0.35 + 1.5 * out3(p)).toFixed(3)})`;
    }
  }

  return {
    el: hud, pool, mark, lives,
    get device() { return device; }, set device(v) { device = v || 'keys'; },
    /** A spell has taken so much from a wizard. kind: fire, blast or frost; at: where on them; mine: it was yours;
     *  quiet: it wears them down without a blow (frost); slain: it ended them. */
    harm({ who, amount, kind, at, mine, quiet, slain }) {
      number({ who, amount, kind, at, slain });
      if (!mine || who === 'you') return;
      if (slain) Object.assign(mark, { t: 0, lasts: 0.5, power: 1, kind: 'slain' });
      else if (!quiet) Object.assign(mark, { t: 0, lasts: 0.2 + 0.2 * clamp(amount / 40, 0, 1), power: clamp(amount / 40, 0, 1), kind });
    },
    /** A word over a place: what happened there that took nothing (a ward stopping it). */
    word,
    update(dt, { you, foe, game, mind, biting }) {
      life('you', you.hp, game.won.you, dt); life('foe', foe.hp, game.won.foe, dt);
      el.name.textContent = game.rival ?? (mind.asleep ? '对手 · 静止（T）' : mind.calm ? '对手 · 停止攻击（T）' : '对手');
      el.round.textContent = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][game.round - 1] ?? game.round;
      // (which rules are being tried, and what the left button does by them)
      const ruleName = duelRuleName(game.set);
      if (el.rules.textContent !== ruleName) el.rules.textContent = ruleName;
      const said = game.phase === 'ready' ? `第 ${game.round} 回合` : game.phase === 'over' ? (foe.dead ? '本回合获胜' : '本回合落败') : game.phase === 'done' ? (game.won.you > game.won.foe ? '你赢了' : '你输了') : '';
      if (said) el.said.textContent = said;
      el.said.classList.toggle('on', Boolean(said));
      el.struck.style.opacity = game.hurt * 0.8; el.chill.style.opacity = you.chilled > 0 ? 0.7 : 0;
      drawSpells(dt, you);
      drawMark(dt, biting);
      drawNumbers(dt);
    },
  };
}
