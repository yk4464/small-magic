import { frame, lerp3, norm, rotate, sub } from './physics/builder.ts';

export const LANDMARK_SITES = {
  observatory: [4, 72], aqueduct: [-37, 30], arena: [38, -5], bridge: [-43, 9.2],
  watchtower: [-47.3, 15.7], belltower: [-34, -10],
};

export const LANDMARK_PADS = [
  { name: 'arena', hx: 9.2, hz: 8, fall: 2.1 },
  { name: 'watchtower', hx: 2.1, hz: 2.1, fall: 1.5 },
  { name: 'belltower', hx: 1.9, hz: 1.9, fall: 1.6 },
].map((p) => ({ ...p, x: LANDMARK_SITES[p.name][0], z: LANDMARK_SITES[p.name][1] }));

export const LANDMARK_YARDS = [
  [28.8, -13, 47.2, 3], [-38.2, 17, -35.8, 43], [-49.3, 13.7, -45.3, 17.7],
  [-35.5, -11.5, -32.5, -8.5], [1.8, 69.8, 6.2, 74.2],
];

export const LANDMARK_LANES = [
  [[5, -14], [14, -11.5], [23, -7], [28.8, -5]],
  [[-23, 25], [-29, 24], [-35, 23]],
  [[-29, 20], [-37, 18], [-43, 16]],
  [[-43, 2.4], [-41, -3.5], [-35.5, -9.8], [-22, -12], [0, -13]],
  [[0, 36], [2.5, 48], [0, 60], [4, 70]],
];

export function addLandmarks(b, gnd, floors) {
  const plot = (name, base = gnd(...LANDMARK_SITES[name])) => {
    b.group = name;
    const [wx, wz] = LANDMARK_SITES[name];
    const at = ([x, y, z]) => [wx + x, y - wz, base + z];
    const box = (mat, a, e, role, opts) => b.span(mat, at(a), at(e), { role, ...opts });
    const beam = (mat, a, e, w, h, role) => b.member(mat, at(a), at(e), w, h, 1, { role, manual: true })[0];
    const weld = (a, e, p) => b.weld(a, e, at(p));
    const surface = (x, y) => gnd(wx + x, wz - y) - base;
    // 地脚与地面单独接合，挖走任一地脚下的土，只解除该处支撑。
    const foundation = (x, y, w, d, top) => {
      const z = Math.min(surface(x, y) - 0.06, top - 0.26);
      const sw = [x - w / 2, y - d / 2], ne = [x + w / 2, y + d / 2];
      const ground = box('ground', [...sw, z - 2], [...ne, z], 'ground', { fixed: true, manual: true });
      const foot = box('stone', [...sw, z], [...ne, top], 'base', { manual: true });
      weld(ground, foot, [x, y, z]);
      return foot;
    };
    return { wx, wz, base, at, box, beam, weld, surface, foundation };
  };

  const corners = (d) => [[-d, -d], [d, -d], [d, d], [-d, d]];

  // 每圈横梁在四角搭接；角柱和方正的横梁由 Builder 自动焊接。
  const frameRing = (s, mat, d, w, low, high, role = 'plate') => [-1, 1].map((e) => [
    s.box(mat, [-d - w / 2, e * d - w / 2, low], [d + w / 2, e * d + w / 2, high], role),
    s.box(mat, [e * d - w / 2, -d + w / 2, low], [e * d + w / 2, d - w / 2, high], role),
  ]);

  const bracedPosts = (s, mat, d, w, lo, hi, braceWidth, role = 'brace') => {
    const points = corners(d);
    const posts = points.map(([x, y]) => s.box(mat, [x - w / 2, y - w / 2, lo], [x + w / 2, y + w / 2, hi], 'post'));
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length, a = [...points[i], lo + 0.2], e = [...points[j], hi - 0.2];
      const brace = s.beam(mat, a, e, braceWidth, braceWidth, role);
      s.weld(brace, posts[i], a);
      s.weld(brace, posts[j], e);
    }
    return posts;
  };

  {
    const s = plot('observatory'), d = 1.35, gallery = 2.45;
    const lower = bracedPosts(s, 'steel', d, 0.24, 0.44, 4.05, 0.13);
    corners(d).forEach(([x, y], i) => {
      const foot = s.foundation(x, y, 1.12, 1.12, 0.44);
      s.weld(foot, lower[i], [x, y, 0.44]);
    });
    frameRing(s, 'steel', d, 0.24, 4.05, 4.29);
    const upper = bracedPosts(s, 'steel', d, 0.24, 4.29, 7.4, 0.13);
    const deck = frameRing(s, 'steel', gallery, 0.24, 7.4, 7.69);
    corners(gallery).forEach(([x, y], i) => {
      const a = [...corners(d)[i], 5.7], e = [x * 1.03, y * 1.03, 7.42];
      const brace = s.beam('steel', a, e, 0.19, 0.22, 'brace');
      s.weld(brace, upper[i], a);
      s.weld(brace, deck[y < 0 ? 0 : 1][0], e);
    });
    for (let i = 0; i < 4; i++) {
      const x0 = -2.33 + 4.66 * i / 4, x1 = -2.33 + 4.66 * (i + 1) / 4;
      s.box('steel', [x0, -2.33, 7.40], [x1, 2.33, 7.58], 'floor');
    }
    for (const [x, y] of corners(gallery)) {
      s.box('steel', [x - 0.12, y - 0.12, 7.69], [x + 0.12, y + 0.12, 10.18], 'post');
    }
    for (const sign of [-1, 1]) for (const across of [false, true]) {
      const side = sign * gallery;
      const put = (mat, a, e, half, role) => across
        ? s.box(mat, [side - half, a, 7.69], [side + half, e, 10.18], role)
        : s.box(mat, [a, side - half, 7.69], [e, side + half, 10.18], role);
      put('steel', -0.08, 0.08, 0.09, 'bar');
      put('glass', -2.33, -0.08, 0.04, 'pane');
      put('glass', 0.08, 2.33, 0.04, 'pane');
    }
    const eaves = frameRing(s, 'steel', gallery, 0.24, 10.18, 10.42);
    const ridge = s.box('steel', [-2.57, -0.12, 11.78], [2.57, 0.12, 12.02], 'ridge');
    for (const sign of [-1, 1]) {
      const rafters = [-2.2, 0, 2.2].map((x) => {
        const a = [x, sign * 2.45, 10.37], e = [x, sign * 0.13, 11.82];
        const rafter = s.beam('steel', a, e, 0.2, 0.18, 'rafter');
        s.weld(rafter, eaves[sign < 0 ? 0 : 1][0], a);
        s.weld(rafter, ridge, [x, sign * 0.12, 11.82]);
        return rafter;
      });
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1, x = side * 1.23;
        const a = [x, sign * 2.45, 10.46], e = [x, sign * 0.16, 11.89];
        const pane = s.beam('glass', a, e, 2.46, 0.075, 'pane');
        s.weld(pane, rafters[1], [0, sign * 1.28, 11.14]);
        s.weld(pane, rafters[side < 0 ? 0 : 2], [side * 2.2, sign * 1.28, 11.14]);
      }
    }
    const mount = s.box('steel', [-0.18, -0.18, 7.58], [0.18, 0.18, 8.93], 'post');
    const a = [-0.87, -0.48, 8.4], e = [0.94, 0.53, 9.68], tip = [1.01, 0.57, 9.73];
    const tube = s.beam('steel', a, e, 0.36, 0.36, 'telescope');
    const lens = s.beam('glass', e, tip, 0.35, 0.35, 'pane');
    s.weld(tube, mount, [0, 0, 8.93]);
    s.weld(tube, lens, e);
  }

  // 拱石沿弦线排布，在接缝处逐块焊接，两端落在实体桥墩上。
  const arch = (s, mid, radius, rise, spring, depth, thick, left, right) => {
    const n = 7, points = Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI * i / n;
      return [0, mid - radius * Math.cos(a), spring + rise * Math.sin(a)];
    });
    let previous = left, crown;
    for (let i = 0; i < n; i++) {
      const id = s.beam('stone', points[i], points[i + 1], depth, thick, 'voussoir');
      s.weld(previous, id, points[i]);
      previous = id;
      if (i === (n - 1) / 2) crown = id;
    }
    s.weld(previous, right, points[n]);
    return crown;
  };

  const archway = (s, { spans, gap, width, pier, rise, thick, spring, crossing }) => {
    const mids = Array.from({ length: spans + 1 }, (_, i) => (i - spans / 2) * gap);
    const crownTop = spring + rise * Math.cos(Math.PI / 14) + thick / 2;
    const deckTop = crownTop + (crossing ? 0.24 : 0.38);
    const capHalf = pier / 2 - thick / 2 - 0.1;
    const pierIds = [], tops = [];
    for (const y of mids) {
      const bottom = Math.min(s.surface(0, y) + 0.22, spring - 0.32);
      const foot = s.foundation(0, y, width + 0.25, pier + 0.30, bottom);
      const levels = Math.ceil((spring - bottom) / 1.18);
      let prev = foot;
      for (let k = 0; k < levels; k++) {
        const h = (spring - bottom) / levels, lo = bottom + k * h;
        const id = s.box('stone', [-width / 2, y - pier / 2, lo], [width / 2, y + pier / 2, lo + h], 'quoin', { manual: true });
        s.weld(prev, id, [0, y, lo]);
        prev = id;
      }
      pierIds.push(prev);
      const cap = s.box('stone', [-width / 2, y - capHalf, spring], [width / 2, y + capHalf, crownTop], 'pier', { manual: true });
      s.weld(prev, cap, [0, y, spring]);
      tops.push(cap);
    }
    for (let i = 0; i < spans; i++) {
      const a = mids[i], e = mids[i + 1], mid = (a + e) / 2;
      const crown = arch(s, mid, gap / 2 - pier / 2 + 0.08, rise, spring, width, thick, pierIds[i], pierIds[i + 1]);
      [[a, mid], [mid, e]].forEach(([from, to], j) => {
        const piece = s.box('stone', [-width / 2 - 0.14, from, crownTop], [width / 2 + 0.14, to, deckTop], crossing ? 'bridge-deck' : 'channel', { manual: true });
        const side = j === 0 ? -1 : 1;
        s.weld(crown, piece, [0, mid + side * 0.16, crownTop]);
        s.weld(tops[i + j], piece, [0, mids[i + j] - side * capHalf / 2, crownTop]);
        for (const sign of [-1, 1]) {
          const x = sign * (width / 2 - 0.02);
          const coping = s.box('stone', [x - 0.15, from, deckTop], [x + 0.15, to, deckTop + (crossing ? 0.54 : 0.43)], 'band');
          s.weld(piece, coping, [x - sign * 0.04, (from + to) / 2, deckTop]);
        }
        if (crossing) floors.push({
          x0: s.wx - width / 2 - 0.14, x1: s.wx + width / 2 + 0.14,
          z0: s.wz - to, z1: s.wz - from, y: s.base + deckTop, piece,
        });
      });
    }
    return { mids, tops, deckTop, crownTop, capHalf };
  };

  {
    const s = plot('aqueduct');
    archway(s, { spans: 4, gap: 6, width: 1.7, pier: 0.9, rise: 2.32, thick: 0.43, spring: 3.4 });
  }

  {
    const s = plot('arena');
    const ground = s.box('ground', [-9.1, -7.9, -2], [9.1, 7.9, -0.065], 'ground', { fixed: true, manual: true });
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 2 * i / n, e = Math.PI * 2 * (i + 1) / n, mid = (a + e) / 2;
      if (Math.abs(Math.sin(mid)) < 0.22) continue;
      const start = [7.93 * Math.cos(a), 6.64 * Math.sin(a), 0];
      const end = [7.93 * Math.cos(e), 6.64 * Math.sin(e), 0];
      const q = frame(norm(sub(end, start))), axis = rotate(q, [0, 1, 0]), ctr = lerp3(start, end, 0.5);
      const at = (d, h) => [ctr[0] - axis[0] * d, ctr[1] - axis[1] * d, h];
      const len = Math.hypot(...sub(end, start));
      let prev = ground;
      for (const [d, w, lo, hi, role, scale] of [
        [-0.28, 1.62, -0.065, 0.47, 'base', 0.83],
        [0.02, 1.27, 0.47, 1.03, 'ashlar', 0.91],
        [0.34, 0.98, 1.03, 1.63, 'ashlar', 0.94],
        [0.52, 0.65, 1.63, 2.20, 'band', 0.96],
      ]) {
        const id = b.box('stone', s.at(at(d, (lo + hi) / 2)), [len * scale, w, hi - lo], { rot: q, role });
        s.weld(prev, id, at(d - 0.10, lo));
        prev = id;
      }
      if (i === 1 || i === 6 || i === 9 || i === 14) {
        for (let k = 0; k < 3; k++) {
          const low = 2.20 + k * 0.53, h = k === 2 ? 0.24 : 0.53;
          const id = b.box('stone', s.at(at(0.52, low + h / 2)), [k === 2 ? len * 0.62 : len * 0.45, k === 2 ? 0.64 : 0.53, h], { rot: q, role: k === 2 ? 'cap' : 'quoin' });
          s.weld(prev, id, at(0.52, low));
          prev = id;
        }
      }
    }
  }

  {
    const [x, z] = LANDMARK_SITES.bridge;
    const bank = Math.max(gnd(x, z - 6.4), gnd(x, z + 6.4));
    const s = plot('bridge', bank), width = 2.65, deck = 0.55, rise = 1.31, thick = 0.44;
    const spring = deck - 0.24 - rise * Math.cos(Math.PI / 14) - thick / 2;
    const { mids, tops, deckTop, crownTop, capHalf } = archway(s, { spans: 2, gap: 5, width, pier: 0.95, rise, thick, spring, crossing: true });
    for (const [i, side] of [[0, -1], [2, 1]]) {
      const from = mids[i], to = side * 6.8, [a, e] = side < 0 ? [to, from] : [from, to];
      const piece = s.box('stone', [-width / 2 - 0.14, a, crownTop], [width / 2 + 0.14, e, deckTop], 'bridge-deck', { manual: true });
      s.weld(piece, tops[i], [0, from + side * capHalf / 2, crownTop]);
      floors.push({ x0: x - width / 2 - 0.14, x1: x + width / 2 + 0.14, z0: z - e, z1: z - a, y: s.base + deckTop, piece });
    }
  }

  {
    const s = plot('watchtower'), foot = s.foundation(0, 0, 3.9, 3.9, 0.26);
    for (const [x, y] of corners(1.43)) {
      for (let k = 0; k < 6; k++) {
        const z = 0.26 + k * 0.71;
        const id = s.box('stone', [x - 0.41, y - 0.41, z], [x + 0.41, y + 0.41, z + 0.71], k === 5 ? 'band' : 'quoin');
        if (!k) s.weld(foot, id, [x, y, z]);
      }
    }
    for (const sign of [-1, 1]) {
      const d = sign * 1.43;
      for (let k = 0; k < 6; k++) {
        const z = 0.26 + k * 0.71;
        s.box('stone', [d - 0.35, -1.02, z], [d + 0.35, 1.02, z + 0.71], k === 5 ? 'band' : 'ashlar');
        if (k >= 3 || sign < 0) {
          const ends = k === 4 ? [[-1.02, -0.19], [0.19, 1.02]] : [[-1.02, 1.02]];
          for (const [a, e] of ends) s.box('stone', [a, d - 0.35, z], [e, d + 0.35, z + 0.71], k === 5 ? 'band' : 'ashlar');
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const x0 = -2 + 4 * i / 3, x1 = -2 + 4 * (i + 1) / 3;
      s.box('stone', [x0, -2, 4.52], [x1, 2, 4.84], 'band');
    }
    frameRing(s, 'stone', 1.76, 0.32, 4.84, 5.19, 'band');
    for (const [x, y] of corners(1.67)) s.box('stone', [x - 0.31, y - 0.31, 5.19], [x + 0.31, y + 0.31, 5.81], 'quoin');
  }

  {
    const s = plot('belltower'), d = 0.96, loft = 2.28;
    const first = bracedPosts(s, 'timber', d, 0.24, 0.35, 3.15, 0.13);
    corners(d).forEach(([x, y], i) => {
      const foot = s.foundation(x, y, 0.84, 0.84, 0.35);
      s.weld(foot, first[i], [x, y, 0.35]);
    });
    frameRing(s, 'timber', d, 0.24, 3.15, 3.40);
    const next = bracedPosts(s, 'timber', d, 0.24, 3.40, 6.25, 0.13);
    const deck = frameRing(s, 'timber', loft, 0.28, 6.13, 6.45);
    corners(loft).forEach(([x, y], i) => {
      const a = [...corners(d)[i], 4.65], e = [x * 1.05, y * 1.05, 6.15];
      const brace = s.beam('timber', a, e, 0.22, 0.25, 'brace');
      s.weld(brace, next[i], a);
      s.weld(brace, deck[y < 0 ? 0 : 1][0], e);
      s.box('timber', [x - 0.14, y - 0.14, 6.45], [x + 0.14, y + 0.14, 9.1], 'post');
    });
    for (let i = 0; i < 5; i++) {
      const x0 = -2.14 + 4.28 * i / 5, x1 = -2.14 + 4.28 * (i + 1) / 5;
      s.box('board', [x0, -2.14, 6.25], [x1, 2.14, 6.40], 'floor');
    }
    for (const sign of [-1, 1]) {
      const edge = sign * loft;
      s.box('board', [-2.14, edge - 0.08, 6.45], [2.14, edge + 0.08, 6.99], 'cladding');
      s.box('board', [edge - 0.08, -2.14, 6.45], [edge + 0.08, 2.14, 6.99], 'cladding');
    }
    const eaves = frameRing(s, 'timber', loft, 0.28, 9.10, 9.28);
    const ridge = s.box('timber', [-2.65, -0.13, 11.08], [2.65, 0.13, 11.44], 'ridge');
    s.box('timber', [-0.18, -2.14, 9.10], [0.18, 2.14, 9.28], 'joist');
    s.box('steel', [-0.10, -0.10, 8.82], [0.10, 0.10, 9.10], 'bolt');
    const bell = s.box('steel', [-0.46, -0.46, 8.56], [0.46, 0.46, 8.82], 'bell');
    for (const e of [-1, 1]) for (const across of [true, false]) {
      const start = e * 0.75 - 0.085, end = e * 0.75 + 0.085;
      const p = across ? [start, -0.835, 7.42] : [-0.665, start, 7.42];
      const q = across ? [end, 0.835, 7.96] : [0.665, end, 7.96];
      const lip = s.box('steel', p, q, 'bell');
      const a = across ? [e * 0.32, 0, 8.56] : [0, e * 0.32, 8.56];
      const z = across ? [e * 0.75, 0, 7.96] : [0, e * 0.75, 7.96];
      const shoulder = s.beam('steel', a, z, 0.46, 0.17, 'bell');
      s.weld(bell, shoulder, a);
      s.weld(lip, shoulder, z);
    }
    for (const sign of [-1, 1]) {
      const xs = [-2.03, 0, 2.03];
      const rafters = xs.map((x) => {
        const a = [x, sign * 2.28, 9.28], e = [x, sign * 0.14, 11.206];
        const rafter = s.beam('timber', a, e, 0.16, 0.18, 'rafter');
        s.weld(rafter, eaves[sign < 0 ? 0 : 1][0], a);
        s.weld(rafter, ridge, [x, sign * 0.13, e[2]]);
        return rafter;
      });
      for (let i = 0; i < 4; i++) {
        const x = -1.875 + i * 1.25;
        const a = [x, sign * 2.60, 9.202], e = [x, sign * 0.17, 11.389];
        const tile = s.beam('tile', a, e, 1.25, 0.12, 'tile');
        const rafter = Math.floor((i + 1) / 2);
        s.weld(tile, rafters[rafter], [xs[rafter], sign * 1.14, 10.43]);
      }
    }
  }
}
