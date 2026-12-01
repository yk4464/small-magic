import * as THREE from 'three';
import { AIR } from './air.js';
import { conj, frame, len, lerp3, rotate, sub } from './physics/builder.ts';

export const LANDMARK_SITES = {
  observatory: [4, 72], aqueduct: [-49, 39], arena: [54, -32],
  bridge: [-43, 8.55], belltower: [-31, 34],
};

export const LANDMARK_PADS = [
  { name: 'observatory', hx: 4.2, hz: 4.2, fall: 3 },
  { name: 'belltower', hx: 2.55, hz: 2.65, fall: 2.3 },
  { name: 'arena', radius: 16, fall: 6 },
].map((p) => ({ ...p, x: LANDMARK_SITES[p.name][0], z: LANDMARK_SITES[p.name][1] }));
for (const side of [-1, 1]) {
  const [x, z] = LANDMARK_SITES.bridge;
  LANDMARK_PADS.push({ name: `bridge-${side}`, x, z: z + side * 6.2, hx: 1.9, hz: 0.9, fall: 3.05, level: 1.62 });
}

export const LANDMARK_YARDS = [
  [-50.2, 21.35, -47.8, 56.65], [-33.4, 31.1, -28.5, 36.3], [0.15, 67.7, 7.85, 75.85],
  [-44.55, 1.8, -41.45, 4.3], [-44.55, 12.8, -41.45, 15.3],
];

export const LANDMARK_LANES = [
  [[3, -22], [13, -21.7], [24, -22], [36, -26.6], [42, -31], [48, -32]],
  [[-22, 26.2], [-27, 28.6], [-31, 31.6]],
  [[-27, 28.6], [-33.3, 25.4], [-40, 22.4], [-46, 19.1], [-47.45, 16.8]],
  [[-35, 23.8], [-40.6, 20.5], [-43, 16.5], [-43, 14.75]],
  [[-43, 2.35], [-43, -0.4], [-38, -6.8], [-28, -10.6], [-16, -12.6], [0.6, -12]],
  [[0, 36], [3.6, 46], [6.1, 55.8], [2.8, 63.7], [4, 68.75]],
];

const TAU = 2 * Math.PI;
const UP = [0, 0, 1];
const polygon = (radius, count, change = 0) => Array.from({ length: count }, (_, i) => {
  const a = TAU * i / count + change;
  return [radius * Math.cos(a), radius * Math.sin(a)];
});

// 将外观顶点一次性换到物理块的局部坐标。整块移动时仍使用原有的刚体矩阵。
function fit(points, rot) {
  const local = points.map((p) => rotate(conj(rot), p));
  const low = UP.map((_, i) => Math.min(...local.map((p) => p[i])));
  const high = UP.map((_, i) => Math.max(...local.map((p) => p[i])));
  const middle = lerp3(low, high, 0.5), size = sub(high, low).map((v) => Math.max(v, 0.035));
  return {
    size, centre: rotate(rot, middle),
    local: local.map((p) => sub(p, middle).map((v, i) => v / size[i])),
  };
}

function faceGeometry(points, faces, smooth = false) {
  const indices = [];
  for (const face of faces) {
    const [a, ...rest] = face;
    for (let i = 1; i < rest.length; i++) indices.push(a, rest[i - 1], rest[i]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(smooth ? points.flat() : indices.flatMap((i) => points[i]), 3));
  if (smooth) geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if (smooth) {
    const result = geometry.toNonIndexed();
    geometry.dispose();
    return result;
  }
  return geometry;
}

export function addLandmarks(b, gnd, floors) {
  const shapes = new Map();
  const skin = (id, key, make, glass = false) => {
    if (!shapes.has(key)) {
      const geometry = make();
      shapes.set(key, { geometry: geometry.index ? geometry.toNonIndexed() : geometry, glass, ids: [] });
      if (geometry.index) geometry.dispose();
    }
    const shape = shapes.get(key);
    shape.ids.push(id);
    return id;
  };

  const plot = (name, base = gnd(...LANDMARK_SITES[name])) => {
    b.group = name;
    const [wx, wz] = LANDMARK_SITES[name];
    const at = ([x, y, z]) => [wx + x, y - wz, base + z];
    const box = (mat, a, e, role, opts) => b.span(mat, at(a), at(e), { role, ...opts });
    const beam = (mat, a, e, w, h, role) => b.member(mat, at(a), at(e), w, h, 1, { role, manual: true })[0];
    const weld = (a, e, p) => b.weld(a, e, at(p));
    const join = (a, e) => b.weld(a, e, lerp3(b.pieces[a].pos, b.pieces[e].pos, 0.5));
    const cut = (mat, points, faces, rot, role, glass = false) => {
      const { size, centre, local } = fit(points, rot);
      const key = `${mat}|${faces.length}|${local.flat().map((v) => Math.round(v * 10000)).join(',')}`;
      const id = b.box(mat, at(centre), size, { rot, role });
      return skin(id, key, () => faceGeometry(local, faces, glass), glass);
    };
    const surface = (x, y) => gnd(wx + x, wz - y) - base;
    const foundation = (x, y, w, d, top) => {
      const buried = Math.min(top - 0.24, ...[-0.5, 0, 0.5].flatMap((u) => [-0.5, 0, 0.5].map((v) => surface(x + u * w, y + v * d)))) - 0.08;
      const sw = [x - w / 2, y - d / 2], ne = [x + w / 2, y + d / 2];
      const ground = box('ground', [...sw, buried - 2], [...ne, buried], 'ground', { fixed: true, manual: true });
      const foot = box('stone', [...sw, buried], [...ne, top], 'base');
      weld(ground, foot, [x, y, buried]);
      return foot;
    };
    return { wx, wz, base, at, box, beam, weld, join, cut, surface, foundation };
  };

  // 拱石截面沿径向收分。上下砌块贴合拱背，在顶板下一直砌到同一高度。
  function arch(s, { mid, half, rise, spring, depth, thick, n, at, supports, fill, role = 'ashlar' }) {
    const radius = (half * half + rise * rise) / (2 * rise);
    const angle = Math.asin(Math.min(1, half / radius)), centre = spring + rise - radius;
    const rim = (a, r) => [mid + Math.sin(a) * r, centre + Math.cos(a) * r];
    const intrados = [], extrados = [];
    for (let i = 0; i <= n; i++) {
      const a = -angle + 2 * angle * i / n;
      intrados.push(rim(a, radius));
      extrados.push(rim(a, radius + thick));
    }
    const prism = (profile, tangent, materialRole) => {
      const points = [-depth / 2, depth / 2].flatMap((d) => profile.map(([u, z]) => at(u, d, z)));
      const a = at(0, 0, 0), e = at(...tangent);
      const k = profile.length;
      const faces = [[...profile.keys()].reverse(), [...profile.keys()].map((i) => i + k)];
      for (let i = 0; i < k; i++) {
        const j = (i + 1) % k;
        faces.push([i, j, j + k, i + k]);
      }
      // 两个放置方向的手性不同，保证内外两侧都使用向外的面法线。
      const [tx, ty] = at(1, 0, 0).map((v, i) => v - a[i]);
      const [dx, dy] = at(0, 1, 0).map((v, i) => v - a[i]);
      if (tx * dy - ty * dx > 0) faces.forEach((face) => face.reverse());
      return s.cut('stone', points, faces, frame(sub(e, a)), materialRole);
    };
    const laid = [], top = [];
    let previous = supports[0], lastSpandrel;
    for (let i = 0; i < n; i++) {
      const a = intrados[i], e = intrados[i + 1], f = extrados[i + 1], d = extrados[i];
      const id = prism([a, e, f, d], [e[0] - a[0], 0, e[1] - a[1]], i === (n - 1) / 2 ? 'quoin' : role);
      const [u, z] = lerp3([...a, 0], [...d, 0], 0.5);
      s.weld(previous, id, at(u, 0, z));
      previous = id;
      laid.push(id);
      if (fill != null) {
        const u = (d[0] + f[0]) / 2;
        let carry = id, below = [d[1], f[1]], first;
        const steps = Math.ceil((fill - Math.min(...below)) / 0.61);
        for (let k = 1; k <= steps; k++) {
          const above = below.map((h) => h + (fill - h) / (steps - k + 1));
          const piece = prism([[d[0], below[0]], [f[0], below[1]], [f[0], above[1]], [d[0], above[0]]], [1, 0, 0], k === steps ? 'ashlar' : 'fieldstone');
          s.weld(carry, piece, at(u, 0, (below[0] + below[1]) / 2));
          first ??= piece;
          carry = piece;
          below = above;
        }
        if (lastSpandrel != null) s.weld(lastSpandrel, first, at(d[0], 0, d[1] + 0.06));
        lastSpandrel = first;
        top.push([carry, u]);
      }
    }
    const a = intrados[n], d = extrados[n];
    s.weld(previous, supports[1], at((a[0] + d[0]) / 2, 0, (a[1] + d[1]) / 2));
    return { laid, top, ends: [extrados[0][0], extrados[n][0]] };
  }

  function lathe(s, pos, size, profile, key, role, rot) {
    const id = b.box('steel', s.at(pos), size, { role, rot, manual: true, density: 3.2 });
    return skin(id, key, () => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), 36).rotateX(Math.PI / 2));
  }

  {
    const s = plot('observatory'), wall = 0.66, head = [], masonry = [];
    const foot = s.foundation(0, 0, 5.65, 5.65, 0.22);
    const faces = polygon(1, 8, Math.PI / 2);
    faces.forEach(([dx, dy], k) => {
      const u = [-dy, dx, 0], at = (x, d, z) => [x * u[0] + d * dx, x * u[1] + d * dy, z];
      const rot = frame(u);
      const lay = (a, e, radius, thick, lo, hi, role, A, E) => {
        const inside = radius - thick, miter = thick * Math.tan(Math.PI / 8);
        const points = [[a, radius], [e, radius], [E ? e - miter : e, inside], [A ? a + miter : a, inside]];
        return s.cut('stone', [lo, hi].flatMap((z) => points.map(([x, d]) => at(x, d, z))),
          [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], rot, role);
      };
      const opening = k === 0 ? { sill: 0.22, spring: 1.89, r: 0.68, top: 2.81 } :
        k % 2 === 0 ? { sill: 4.36, spring: 5.48, r: 0.37, top: 6.19 } : null;
      // 把窗券外缘留给拱石，墙的每一皮横向错缝。
      const levels = [0.22, 0.57, 0.94, 1.42, 1.89, 2.41, 2.81, 3.27, 3.76, 4.09, 4.36, 4.91, 5.48, 5.89, 6.19, 6.66, 7.13, 7.55, 7.96, 8.26, 8.52, 8.76];
      let below = [{ id: foot, a: -3, e: 3 }], springRow;
      const courses = [];
      for (let row = 0; row < levels.length - 1; row++) {
        const lo = levels[row], hi = levels[row + 1];
        const trim = lo < 0.57 || lo === 3.76 || lo >= 7.96;
        const radius = lo < 0.57 ? 2.81 : lo < 4.09 ? 2.65 + (trim ? 0.08 : 0) : 2.48 + (trim ? 0.23 : 0);
        const half = radius * Math.tan(Math.PI / 8);
        const archHalf = opening ? opening.r + 0.21 : 0;
        const open = opening && lo >= opening.sill && lo < opening.top;
        const gap = !open ? 0 : lo < opening.spring ? opening.r : archHalf;
        const spans = open ? [[-half, -gap], [gap, half]] : [[-half, row % 2 ? -0.37 : 0.34], [row % 2 ? -0.37 : 0.34, half]];
        const rowBlocks = spans.flatMap(([a, e], i) => {
          const cuts = e - a > 1.34 ? [a, (a + e) / 2 + 0.12 * Math.sin(row + i), e] : [a, e];
          return cuts.slice(1).map((end, j) => {
            const start = cuts[j], role = trim ? 'band' : row % 4 === 1 ? 'ashlar' : 'fieldstone';
            const id = lay(start, end, radius, wall, lo, hi, open && lo < opening.spring ? 'ashlar' : role, start === -half, end === half);
            for (const p of below) {
              const x0 = Math.max(p.a, start), x1 = Math.min(p.e, end);
              if (x1 - x0 > 0.035) s.weld(p.id, id, at((x0 + x1) / 2, radius - wall / 2, lo));
            }
            return { id, a: start, e: end };
          });
        });
        if (open && hi === opening.spring) springRow = rowBlocks;
        if (row === levels.length - 2) head.push(rowBlocks);
        courses.push(rowBlocks);
        if (opening && hi === opening.top) {
          const surround = arch(s, { mid: 0, half: opening.r, rise: opening.r, spring: opening.spring, depth: wall + 0.05,
            thick: 0.21, n: 7, at: (u, d, z) => at(u, d + radius - wall / 2, z),
            supports: [springRow[0].id, springRow.at(-1).id], fill: opening.top, role: 'quoin' });
          if (opening.sill > 1) {
            const sill = lay(-gap - 0.12, gap + 0.12, radius + 0.13, wall + 0.1, opening.sill, opening.sill + 0.12, 'quoin', false, false);
            s.join(sill, courses[levels.indexOf(opening.sill) - 1][0].id);
          }
          s.join(surround.laid[0], rowBlocks[0].id);
          s.join(surround.laid.at(-1), rowBlocks.at(-1).id);
          rowBlocks.push(...surround.top.map(([id, u]) => ({ id, a: u - 0.12, e: u + 0.12 })));
        }
        below = rowBlocks;
      }
      masonry.push(courses);
      for (const t of [-0.72, 0.72]) {
        const merlon = lay(t - 0.25, t + 0.25, 2.73, 0.42, 8.76, 9.14, 'quoin', false, false);
        const cope = lay(t - 0.29, t + 0.29, 2.77, 0.49, 9.14, 9.25, 'band', false, false);
        s.join(merlon, below[t < 0 ? 0 : below.length - 1].id); s.join(cope, merlon);
      }
    });
    for (let side = 0; side < 8; side++) for (const [course, stones] of masonry[side].entries()) {
      s.join(stones[0].id, masonry[(side + 1) % 8][course].at(-1).id);
    }
    const door = s.box('board', [-0.69, 2.04, 0.22], [0.69, 2.17, 1.89], 'door');
    s.weld(foot, door, [0, 2.11, 0.22]);
    const arcDoor = Array.from({ length: 11 }, (_, i) => [0.68 * Math.cos(i * Math.PI / 10), 1.89 + 0.68 * Math.sin(i * Math.PI / 10)]);
    const cap = s.cut('board', [2.04, 2.17].flatMap((y) => arcDoor.map(([x, z]) => [x, y, z])),
      [[...arcDoor.keys()], [...arcDoor.keys()].reverse().map((i) => i + 11), ...arcDoor.map((_, i) => [i, (i + 1) % 11, (i + 1) % 11 + 11, i + 11]).map((face) => face.reverse())], [0, 0, 0, 1], 'door');
    s.weld(door, cap, [0, 2.1, 1.89]);
    for (let i = 0; i < 3; i++) {
      const tread = s.box('stone', [-0.97, 2.6 + 0.32 * i, -0.09], [0.97, 2.92 + 0.32 * i, 0.22 - 0.07 * i], 'quoin');
      s.join(foot, tread);
    }
    const floor = [];
    for (let i = 0; i < 6; i++) {
      const y = -1.86 + 0.62 * i, x = i === 0 || i === 5 ? 1.36 : i === 1 || i === 4 ? 1.88 : 2.02;
      floor.push(s.box('board', [-x, y, 8.31], [x, y + 0.62, 8.49], 'floor'));
      if (i) s.join(floor[i], floor[i - 1]);
    }
    const dome = (az, el, offset = 0) => [(2.31 + offset) * Math.cos(el) * Math.cos(az), (2.31 + offset) * Math.cos(el) * Math.sin(az), 8.58 + (2.43 + offset) * Math.sin(el)];
    const crown = lathe(s, [0, 0, 11.02], [0.39, 0.39, 0.28], [[0, -0.5], [0.49, -0.5], [0.5, -0.12], [0.27, 0.2], [0, 0.5]], 'dome-crown', 'finial');
    const bands = [0, Math.PI / 6, Math.PI / 3, Math.PI / 2];
    const ribs = [], hoops = [];
    for (let i = 0; i < 12; i++) {
      const az = TAU * i / 12;
      const wallHead = head[Math.round(((az - Math.PI / 2 + TAU) % TAU) / (Math.PI / 4)) % 8];
      const seat = s.beam('steel', dome(az, 0), dome(az + TAU / 12, 0), 0.20, 0.21, 'plate');
      s.join(seat, wallHead[Math.cos(az) > 0 ? 0 : wallHead.length - 1].id);
      s.join(seat, floor[Math.min(5, Math.max(0, Math.floor((2.31 * Math.sin(az) + 1.98) / 0.66)))]);
      const row = [seat];
      for (let j = 0; j < 9; j++) {
        const a = dome(az, j * Math.PI / 18), e = dome(az, (j + 1) * Math.PI / 18);
        const rib = s.beam('steel', a, e, 0.12, 0.135, 'rib');
        s.weld(row.at(-1), rib, a); row.push(rib);
      }
      s.weld(row.at(-1), crown, dome(az, Math.PI / 2));
      ribs.push(row);
      hoops.push(bands.slice(1, -1).map((el, j) => {
        const a = dome(az, el), e = dome(az + TAU / 12, el);
        const ring = s.beam('steel', a, e, 0.067, 0.087, 'rib');
        s.weld(row[3 * (j + 1)], ring, a);
        return ring;
      }));
    }
    for (let i = 0; i < ribs.length; i++) {
      const a = TAU * i / 12, e = TAU * (i + 1) / 12, m = (a + e) / 2;
      const next = ribs[(i + 1) % ribs.length];
      for (let j = 0; j < bands.length - 1; j++) {
        const lo = bands[j], hi = bands[j + 1], pts = [], triangles = [], steps = 5;
        const panePoint = (u, el) => {
          const p = dome(u, el);
          // 玻璃边缘沿直横梁落座，板面仍略有弧度。
          const ratio = Math.cos(Math.PI / 12) / Math.cos(u - m);
          const bend = 1 - (1 - ratio) * (0.34 + 0.66 * Math.cos(el * 6) ** 2);
          return [p[0] * bend, p[1] * bend, p[2]];
        };
        for (let v = 0; v <= steps; v++) for (let u = 0; u <= steps; u++) pts.push(panePoint(a + (e - a) * u / steps, lo + (hi - lo) * v / steps));
        for (let v = 0; v < steps; v++) for (let u = 0; u < steps; u++) {
          const k = v * (steps + 1) + u;
          triangles.push([k, k + 1, k + steps + 2], [k, k + steps + 2, k + steps + 1]);
        }
        const rot = frame([-Math.sin(m), Math.cos(m), 0], [Math.cos(m) * Math.cos((lo + hi) / 2), Math.sin(m) * Math.cos((lo + hi) / 2), Math.sin((lo + hi) / 2)]);
        const pane = s.cut('glass', pts, triangles, rot, 'pane', true);
        s.weld(pane, ribs[i][j * 3 + 2], dome(a, (lo + hi) / 2));
        s.weld(pane, next[j * 3 + 2], dome(e, (lo + hi) / 2));
        if (j < 2) s.weld(pane, hoops[i][j], panePoint(m, hi));
        if (j > 0) s.weld(hoops[i][j - 1], next[j * 3], dome(e, lo));
      }
    }
    const pillar = lathe(s, [0, 0, 9.09], [0.75, 0.75, 1.20], [[0, -0.5], [0.5, -0.5], [0.5, -0.38], [0.24, -0.33], [0.21, 0.4], [0.32, 0.48], [0, 0.5]], 'scope-pier', 'telescope');
    s.weld(pillar, floor[2], [0, 0, 8.49]); s.weld(pillar, floor[3], [0, 0, 8.49]);
    const a = [-1.15, -0.47, 9.22], e = [1.17, 0.49, 10.31], delta = sub(e, a);
    const aim = frame([delta[1], -delta[0], 0], delta);
    const tube = lathe(s, lerp3(a, e, 0.5), [0.64, 0.64, len(delta)],
      [[0.10, -0.5], [0.24, -0.5], [0.24, -0.43], [0.18, -0.39], [0.28, -0.17], [0.33, -0.13], [0.33, -0.07], [0.38, 0.11], [0.37, 0.15], [0.46, 0.37], [0.5, 0.39], [0.5, 0.5], [0.39, 0.5], [0.38, 0.37]],
      'scope-tube', 'telescope', aim);
    s.weld(tube, pillar, [0, 0, 9.67]);
    const lens = lathe(s, lerp3(a, e, 0.985), [0.48, 0.48, 0.045], [[0, -0.5], [0.5, -0.5], [0.5, 0.29], [0.29, 0.45], [0, 0.5]], 'scope-lens', 'lens', aim);
    s.weld(tube, lens, lerp3(a, e, 0.96));
  }

  function arcade(s, { spans, gap, radius, rise, spring, depth, thick, deck, bridge = false }) {
    const start = -gap * spans / 2, at = (u, d, z) => [d, u, z];
    const pierHalf = gap / 2 - radius;
    const reach = radius * (1 + thick / ((radius * radius + rise * rise) / (2 * rise)));
    const piers = Array.from({ length: spans + 1 }, (_, i) => {
      const y = start + i * gap;
      const w = bridge ? 3.72 : depth + 0.66, d = bridge ? 2.28 : pierHalf * 2 + 0.64;
      const footTop = bridge ? spring - 0.38 : Math.min(s.surface(0, y) + 0.3, spring - 0.5);
      s.foundation(0, y, w, d, footTop);
      const shaft = pierHalf + (bridge ? 0.08 : 0);
      const count = Math.ceil((spring - footTop) / 0.51), pier = [];
      for (let k = 0; k < count; k++) {
        const lo = footTop + (spring - footTop) * k / count, hi = footTop + (spring - footTop) * (k + 1) / count;
        const split = k % 2 ? 0.24 : -0.24, outer = depth / 2 + (k === 0 ? 0.13 : 0);
        const course = [[-outer, split], [split, outer]].map(([x0, x1]) =>
          s.box('stone', [x0, y - shaft, lo], [x1, y + shaft, hi], k === count - 1 ? 'quoin' : 'fieldstone'));
        pier.push(course);
      }
      const half = gap / 2 - reach;
      const stack = [];
      const courses = Math.ceil((deck - 0.25 - spring) / 0.54);
      for (let k = 0; k < courses; k++) {
        const h = (deck - 0.25 - spring) / courses;
        const id = s.box('stone', [-depth / 2, y - half, spring + k * h], [depth / 2, y + half, spring + (k + 1) * h], i === 0 || i === spans ? 'quoin' : 'fieldstone');
        if (k === 0) for (const p of pier.at(-1)) s.join(p, id);
        stack.push(id);
      }
      return { y, shoulder: pier.at(-1), top: stack.at(-1) };
    });
    const floor = [];
    for (let i = 0; i < spans; i++) {
      const left = piers[i], right = piers[i + 1], mid = (left.y + right.y) / 2;
      const barrel = arch(s, { mid, half: radius, rise, spring, depth, thick, n: bridge ? 13 : 11, at,
        supports: [left.shoulder[0], right.shoulder[0]], fill: deck - 0.25 });
      s.join(left.shoulder[1], barrel.laid[0]); s.join(right.shoulder[1], barrel.laid.at(-1));
      for (const [a, e, pier] of [[left.y, mid, left], [mid, right.y, right]]) {
        const id = s.box('stone', [-depth / 2 - 0.12, a, deck - 0.25], [depth / 2 + 0.12, e, deck], bridge ? 'paving' : 'band');
        s.weld(pier.top, id, [0, pier.y, deck - 0.25]);
        for (const [p, u] of barrel.top) if (u >= a - 0.012 && u <= e + 0.012) s.weld(p, id, [0, u, deck - 0.25]);
        floor.push([a, e, id]);
      }
    }
    return { piers, floor };
  }

  {
    const s = plot('aqueduct'), deck = 6.63, depth = 1.68;
    const { floor } = arcade(s, { spans: 5, gap: 6.8, radius: 2.67, rise: 2.67, spring: 3.18, depth, thick: 0.46, deck });
    for (const [a, e, i] of floor) {
      for (const sign of [-1, 1]) {
        const x = sign * 0.72;
        const lip = s.box('stone', [x - 0.18, a, deck], [x + 0.18, e, deck + 0.39], 'ashlar');
        const cap = s.box('stone', [x - 0.22, a, deck + 0.39], [x + 0.22, e, deck + 0.53], 'band');
        s.weld(i, lip, [x, (a + e) / 2, deck]);
        s.weld(lip, cap, [x, (a + e) / 2, deck + 0.39]);
      }
    }
  }

  {
    const s = plot('bridge', 0), deck = 1.90, width = 3.06;
    const { floor, piers } = arcade(s, { spans: 1, gap: 10.65, radius: 4.20, rise: 1.58, spring: -0.32, depth: width, thick: 0.33, deck, bridge: true });
    for (const [i, sign] of [[0, -1], [1, 1]]) {
      const p = piers[i], a = Math.min(sign * 6.22, p.y), e = Math.max(sign * 6.22, p.y);
      const end = s.foundation(0, sign * 5.91, 3.52, 0.92, deck - 0.25);
      const id = s.box('stone', [-1.65, a, deck - 0.25], [1.65, e, deck], 'paving');
      s.weld(end, id, [0, sign * 5.87, deck - 0.25]);
      s.weld(p.top, id, [0, p.y, deck - 0.25]);
      floor.push([a, e, id]);
    }
    for (const [a, e, id] of floor) {
      const n = Math.ceil((e - a) / 1.42);
      for (const sign of [-1, 1]) for (let k = 0; k < n; k++) {
        const x = sign * 1.5, p = a + (e - a) * k / n, q = a + (e - a) * (k + 1) / n, u = (p + q) / 2;
        const rail = s.box('stone', [x - 0.16, p, deck], [x + 0.16, q, deck + 0.47], 'fieldstone');
        const cap = s.box('stone', [x - 0.23, p, deck + 0.47], [x + 0.23, q, deck + 0.62], 'quoin');
        s.weld(id, rail, [x, u, deck]); s.weld(rail, cap, [x, u, deck + 0.47]);
      }
      floors.push({ x0: s.wx - 1.61, x1: s.wx + 1.61, z0: s.wz - e, z1: s.wz - a, y: deck, piece: id });
    }
  }

  {
    const s = plot('arena');
    const columns = [
      [-12.4, -6.9, 5], [-6.9, -12.3, 2], [1.5, -13.9, 6], [9.7, -10.7, 4],
      [13.8, -3.8, 6], [12.1, 7.1, 2], [5.5, 13.1, 5], [-3.4, 13.7, 3], [-10.2, 9.5, 6],
    ];
    const brokenDrum = () => {
      const ring = polygon(0.46, 12), n = ring.length;
      const points = [...polygon(0.50, n).map(([x, y]) => [x, y, -0.5]), ...ring.map(([x, y], i) => [x, y, 0.10 + 0.66 * x + 0.14 * Math.cos(i * 2.7)]), [0.04, -0.06, 0.21]];
      const faces = [Array.from({ length: n }, (_, i) => n - 1 - i)];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        faces.push([i, j, j + n, i + n], [i + n, j + n, 2 * n]);
      }
      return faceGeometry(points, faces);
    };
    const drum = (x, y, z, w, h, top, key, role, angle = 0) => {
      const id = b.box('stone', s.at([x, y, z + h / 2]), [w, w, h], { role, rot: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)] });
      return skin(id, key, key === 'column-broken' ? brokenDrum : () => new THREE.CylinderGeometry(top / 2, 0.5, 1, 16, 1).rotateX(Math.PI / 2));
    };
    for (const [i, [x, y, n]] of columns.entries()) {
      const foot = s.foundation(x, y, 1.98, 1.98, 0.18), base = drum(x, y, 0.18, 1.75, 0.32, 0.76, 'column-base', 'quoin');
      s.weld(foot, base, [x, y, 0.18]);
      let z = 0.50, prev = base;
      for (let k = 0; k < n; k++) {
        const last = k === n - 1 && n < 5, h = last ? 0.43 + 0.12 * (i % 3) : 0.78;
        const id = drum(x, y, z, 1.33 * 0.96 ** k, h, 0.96, last ? 'column-broken' : 'column-drum', k % 3 === 1 ? 'ashlar' : 'drum', i * 0.27);
        s.weld(prev, id, [x, y, z]); prev = id; z += h;
      }
      if (n >= 5) {
        const neck = drum(x, y, z, 1.33 * 0.96 ** n, 0.17, 1.08, 'column-neck', 'band');
        const capital = drum(x, y, z + 0.17, 1.57, 0.30, 1, 'column-capital', 'quoin', i * 0.27);
        s.weld(prev, neck, [x, y, z]); s.weld(neck, capital, [x, y, z + 0.17]);
        s.box('stone', [x - 0.89, y - 0.89, z + 0.47], [x + 0.89, y + 0.89, z + 0.63], 'quoin');
        s.weld(capital, b.pieces.length - 1, [x, y, z + 0.47]);
      } else {
        const a = [x + 1.6, y + 0.3, 0.46], e = [x + 2.32, y - 0.55, 0.63], d = sub(e, a);
        const id = b.box('stone', s.at(lerp3(a, e, 0.5)), [0.90, 0.90, len(d)], { role: 'drum', rot: frame([d[1], -d[0], 0], d) });
        skin(id, 'column-broken', brokenDrum);
      }
    }
  }

  {
    const s = plot('belltower'), sides = [-1, 1];
    s.foundation(0, 0, 4.05, 4.05, 0.27);
    for (let k = 0; k < 6; k++) {
      const lo = 0.27 + k * 0.37, hi = lo + 0.37, r = k === 0 || k === 5 ? 1.93 : 1.80, width = 0.49;
      for (const across of sides) for (const e of sides) {
        const full = (k % 2 === 0) === (across > 0), a = full ? r : r - width;
        const edges = [-a, -0.67, k % 2 ? -0.08 : 0.15, 0.67, a];
        for (let j = 0; j < edges.length - 1; j++) {
          const lowerDoor = e === 1 && across === 1 && k < 4 && (j === 1 || j === 2);
          if (lowerDoor) continue;
          const p = edges[j], q = edges[j + 1], d0 = e > 0 ? r - width : -r, d1 = d0 + width;
          const role = k === 0 || k === 5 ? 'band' : j === 0 || j === 3 ? 'ashlar' : 'fieldstone';
          if (across > 0) s.box('stone', [p, d0, lo], [q, d1, hi], role);
          else s.box('stone', [d0, p, lo], [d1, q, hi], role);
        }
      }
    }
    s.box('board', [-0.67, 1.37, 0.27], [0.67, 1.48, 1.74], 'door');
    const r = 1.53, corners = [[-r, -r], [r, -r], [r, r], [-r, r]];
    const framePosts = (lo, hi, w) => corners.map(([x, y]) => s.box('timber', [x - w / 2, y - w / 2, lo], [x + w / 2, y + w / 2, hi], 'post'));
    const plate = (lo, hi, w) => corners.map(([x, y], i) => {
      const [a, e] = corners[(i + 1) % 4];
      return x === a ? s.box('timber', [x - w / 2, y, lo], [a + w / 2, e, hi], 'plate') :
        s.box('timber', [x, y - w / 2, lo], [a, e + w / 2, hi], 'plate');
    });
    const lower = framePosts(2.49, 5.09, 0.30), upper = framePosts(5.32, 8.29, 0.28);
    const middle = plate(5.09, 5.32, 0.32), top = plate(8.29, 8.52, 0.32);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, a = corners[i], e = corners[j];
      for (const [p, low, high, ends] of [[i, 2.49, 5.09, lower], [j, 7.39, 8.23, upper]]) {
        const from = corners[p], to = corners[(i + j) - p], frac = ends === lower ? 0.91 : 0.31;
        const tip = lerp3([...from, low + 0.14], [...to, high], frac);
        tip[2] = high;
        const brace = s.beam('timber', [...from, low + 0.13], tip, 0.155, 0.20, 'brace');
        s.weld(ends[p], brace, [...from, low + 0.13]);
        s.weld(ends === lower ? middle[i] : top[i], brace, tip);
      }
      s.weld(lower[i], middle[i], [...a, 5.09]); s.weld(lower[j], middle[i], [...e, 5.09]);
      s.weld(upper[i], middle[i], [...a, 5.32]); s.weld(upper[j], middle[i], [...e, 5.32]);
      s.weld(upper[i], top[i], [...a, 8.29]); s.weld(upper[j], top[i], [...e, 8.29]);
      const at = (d, v, z) => lerp3([...a, z], [...e, z], v / (2 * r)).map((x, k) => x + (k < 2 ? a[k] === e[k] ? Math.sign(a[k]) * d : 0 : 0));
      for (let k = 0; k < 5; k++) {
        const p = 0.22 + k * 0.526, q = p + 0.526;
        const siding = s.box('board', at(0.04, p, 2.49), at(-0.04, q, 3.23), 'cladding');
        if (k === 0 || k === 4) s.join(siding, lower[k === 0 ? i : j]);
        const rail = s.box('board', at(0.13, p, 5.30), at(-0.04, q, 5.71), 'cladding');
        s.join(rail, middle[i]);
      }
      const rail = s.box('timber', at(0.08, 0, 3.23), at(-0.08, 2 * r, 3.37), 'rail');
      s.join(rail, lower[i]); s.join(rail, lower[j]);
    }
    for (let i = 0; i < 6; i++) {
      const x = -1.67 + i * 0.556;
      s.box('board', [x, -1.64, 5.32], [x + 0.556, 1.64, 5.44], 'floor');
    }
    const beam = s.box('timber', [-0.18, -1.70, 7.94], [0.18, 1.70, 8.25], 'bell-yoke');
    for (const [i, e] of sides.entries()) {
      const tie = s.box('timber', [-1.63, e * r - 0.14, 7.93], [1.63, e * r + 0.14, 8.25], 'joist');
      s.weld(beam, tie, [0, e * r, 8.08]); s.join(tie, upper[2 * i]); s.join(tie, upper[2 * i + 1]);
    }
    const bell = lathe(s, [0, 0, 6.91], [1.98, 1.98, 2.06],
      [[0.445, -0.5], [0.491, -0.5], [0.5, -0.47], [0.492, -0.435], [0.461, -0.42], [0.425, -0.36], [0.371, -0.27], [0.326, -0.13], [0.306, 0.08], [0.28, 0.20], [0.286, 0.23], [0.277, 0.258], [0.25, 0.28], [0.19, 0.34], [0.095, 0.37], [0.085, 0.48], [0.067, 0.5], [0, 0.5], [0, 0.34], [0.16, 0.30], [0.223, 0.22], [0.25, 0.08], [0.27, -0.13], [0.31, -0.27], [0.375, -0.40], [0.445, -0.5]], 'bell-profile', 'bell');
    s.weld(beam, bell, [0, 0, 7.94]);
    const clapper = lathe(s, [0, 0, 5.94], [0.32, 0.32, 0.98], [[0, -0.5], [0.39, -0.44], [0.5, -0.35], [0.42, -0.25], [0.19, -0.16], [0.13, 0.5], [0, 0.5]], 'bell-clapper', 'bell-clapper');
    s.weld(bell, clapper, [0, 0, 6.43]);
    const ridge = s.box('timber', [-2.10, -0.13, 10.74], [2.10, 0.13, 10.98], 'ridge');
    for (const [i, e] of sides.entries()) {
      const rafters = [-1.52, 0, 1.52].map((x) => {
        const a = [x, e * 1.58, 8.52], b = [x, 0, 10.83], id = s.beam('timber', a, b, 0.17, 0.19, 'rafter');
        s.weld(id, top[i * 2], a); s.weld(id, ridge, b);
        return id;
      });
      for (const [row, [a, eave]] of [[2.02, 1.31], [1.32, 0.62], [0.63, 0.04]].entries()) for (let j = 0; j < 4; j++) {
        const x = -1.53 + 1.02 * j;
        const h = (y) => 11.00 - 1.41 * y + 0.055 * row;
        const id = s.beam('tile', [x, e * a, h(a)], [x, e * eave, h(eave)], 1.04, 0.12, 'tile-x');
        const y = (a + eave) / 2;
        s.weld(id, rafters[Math.floor((j + 1) / 2)], [x, e * y, h(y) - 0.08]);
      }
      for (const x of [-2.04, 2.04]) {
        const a = [x, e * 2.05, 8.09], t = [x, 0, 11.03];
        const verge = s.beam('timber', a, t, 0.12, 0.19, 'rafter');
        s.weld(verge, rafters[x < 0 ? 0 : 2], [x, e * 0.87, 9.77]);
      }
    }
    s.box('tile', [-2.11, -0.15, 11.05], [2.11, 0.15, 11.24], 'ridge');
    s.weld(ridge, b.pieces.length - 1, [0, 0, 11.03]);
  }

  return [...shapes.values()];
}

const SLOTS_PER_ROW = 64;
const poseShader = /* glsl */ `
  attribute float aPiece;
  uniform sampler2D tLandmarkPose;
  ivec2 landmarkTexel(int stride, int offset) {
    int i = int(aPiece + 0.5);
    return ivec2((i % ${SLOTS_PER_ROW}) * stride + offset, i / ${SLOTS_PER_ROW});
  }
  mat4 landmarkPose() {
    return mat4(texelFetch(tLandmarkPose, landmarkTexel(4, 0), 0), texelFetch(tLandmarkPose, landmarkTexel(4, 1), 0),
      texelFetch(tLandmarkPose, landmarkTexel(4, 2), 0), texelFetch(tLandmarkPose, landmarkTexel(4, 3), 0));
  }`;

// 原方盒继续负责碰撞与焊点。异形块按材质合批，读取原方盒的位姿、调色和切面。
export function paintLandmarks(scene, air, shapes, pieces) {
  const before = scene.onBeforeRender;
  let ready = false;
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    if (ready) return;
    const source = scene.children.find((o) => o.isInstancedMesh && o.material.customProgramCacheKey() === 'piece' && o.geometry.hasAttribute('aClip'));
    if (!source) return;
    ready = true;
    scene.onBeforeRender = before;
    bindLandmarkSurfaces(scene, air, source, shapes, pieces);
  };
}

function bindLandmarkSurfaces(scene, air, source, shapes, pieces) {
  const look = source.geometry.getAttribute('aLook'), tint = source.geometry.getAttribute('aTint');
  const cut = source.geometry.getAttribute('aCut'), clip = source.geometry.getAttribute('aClip');
  const stockCount = source.count;
  const slotOf = new Map();
  for (const p of pieces) if (!p.fixed || p.role === 'tree') slotOf.set(p.id, slotOf.size);
  const rows = Math.ceil(look.count / SLOTS_PER_ROW), capacity = rows * SLOTS_PER_ROW;
  const shapesAt = new Map(), paint = new Float32Array(capacity * 12), pose = new Float32Array(capacity * 16);
  const makeTexture = (data, stride) => new THREE.DataTexture(data, SLOTS_PER_ROW * stride, rows, THREE.RGBAFormat, THREE.FloatType);
  const tLandmarkPose = { value: makeTexture(pose, 4) };
  const tLandmarkPaint = { value: makeTexture(paint, 3) };
  for (const [i, shape] of shapes.entries()) {
    shape.code = -1 - i;
    shape.look = look.getX(slotOf.get(shape.ids[0]));
    for (const id of shape.ids) {
      const slot = slotOf.get(id);
      shapesAt.set(slot, shape);
      look.setX(slot, shape.code);
    }
  }
  look.needsUpdate = true;

  // 让原实例保留矩阵、切面与颜色，仅收起被异形块替换的方盒及其阴影。
  const hide = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', 'transformed *= step(-0.5, aLook);\n#include <project_vertex>');
  };
  const opaque = source.material.clone(), paintStock = source.material.onBeforeCompile;
  source.material.onBeforeCompile = (shader) => { paintStock(shader); hide(shader); };
  source.material.customProgramCacheKey = () => 'piece-with-landmarks';
  source.material.needsUpdate = true;
  source.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  source.customDepthMaterial.onBeforeCompile = (shader) => { shader.vertexShader = 'attribute float aLook;\n' + shader.vertexShader; hide(shader); };

  const transform = (shader) => {
    shader.uniforms.tLandmarkPose = tLandmarkPose;
    shader.vertexShader = poseShader + '\n' + shader.vertexShader
      .replace('void main() {', 'void main() {\nmat4 piecePose = landmarkPose();')
      .replace('#include <project_vertex>', 'transformed = (piecePose * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
  };
  opaque.onBeforeCompile = (shader) => {
    paintStock(shader);
    transform(shader);
    shader.uniforms.tLandmarkPaint = tLandmarkPaint;
    shader.vertexShader = 'uniform sampler2D tLandmarkPaint;\n' + shader.vertexShader
      .replace('attribute float aLook; attribute vec3 aTint; attribute vec4 aCut; attribute vec4 aClip;', '')
      .replace('mat4 piecePose = landmarkPose();', `mat4 piecePose = landmarkPose();
        vec4 ink = texelFetch(tLandmarkPaint, landmarkTexel(3, 0), 0);
        float aLook = ink.w; vec3 aTint = ink.rgb;
        vec4 aCut = texelFetch(tLandmarkPaint, landmarkTexel(3, 1), 0);
        vec4 aClip = texelFetch(tLandmarkPaint, landmarkTexel(3, 2), 0);`)
      .replaceAll('instanceMatrix', 'piecePose').replaceAll('float(gl_InstanceID)', 'aPiece')
      .replace('#include <defaultnormal_vertex>', `
        objectNormal = mat3(piecePose) * (objectNormal / vec3(dot(piecePose[0].xyz, piecePose[0].xyz), dot(piecePose[1].xyz, piecePose[1].xyz), dot(piecePose[2].xyz, piecePose[2].xyz)));
        #include <defaultnormal_vertex>`);
  };
  opaque.customProgramCacheKey = () => 'landmark-stone-and-metal';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (shader) => {
    transform(shader);
    shader.uniforms.tLandmarkPaint = tLandmarkPaint;
    shader.vertexShader = 'uniform sampler2D tLandmarkPaint;\nflat varying vec4 vLandmarkClip; varying vec3 vLandmarkLocal;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLandmarkClip = texelFetch(tLandmarkPaint, landmarkTexel(3, 2), 0);
        vLandmarkLocal = position * vec3(length(piecePose[0].xyz), length(piecePose[1].xyz), length(piecePose[2].xyz));`);
    shader.fragmentShader = 'flat varying vec4 vLandmarkClip; varying vec3 vLandmarkLocal;\n' + shader.fragmentShader
      .replace('void main() {', 'void main() {\n if (dot(vLandmarkClip.xyz, vLandmarkClip.xyz) > 0.5 && dot(vLandmarkLocal, vLandmarkClip.xyz) < vLandmarkClip.w) discard;');
  };

  const glass = new THREE.ShaderMaterial({
    name: 'Observatory glass', transparent: true, depthWrite: false,
    uniforms: { ...air.uniforms, tLandmarkPose, tLandmarkPaint,
      skyBlue: { value: new THREE.Color('#397bc9') }, skyMilk: { value: new THREE.Color('#c6e2f2') } },
    vertexShader: poseShader + /* glsl */ `
      varying vec3 vGlassWorld, vGlassNormal, vGlassLocal;
      flat varying vec4 vGlassClip;
      uniform sampler2D tLandmarkPaint;
      void main() {
        mat4 pose = landmarkPose();
        vec3 scale = vec3(length(pose[0].xyz), length(pose[1].xyz), length(pose[2].xyz));
        vGlassWorld = (modelMatrix * pose * vec4(position, 1.0)).xyz;
        vGlassNormal = normalize(mat3(modelMatrix * pose) * (normal / scale));
        vGlassLocal = position * scale;
        vGlassClip = texelFetch(tLandmarkPaint, landmarkTexel(3, 2), 0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vGlassWorld, 1.0);
      }`,
    fragmentShader: AIR + /* glsl */ `
      varying vec3 vGlassWorld, vGlassNormal, vGlassLocal;
      flat varying vec4 vGlassClip;
      uniform vec3 skyBlue, skyMilk;
      void main() {
        // 只按真实切面裁去破片。玻璃的透明度在整个面上连续混合。
        if (dot(vGlassClip.xyz, vGlassClip.xyz) > 0.5 && dot(vGlassLocal, vGlassClip.xyz) < vGlassClip.w) discard;
        vec3 n = normalize(vGlassNormal), eye = normalize(cameraPosition - vGlassWorld), reflected = reflect(-eye, n);
        float grazing = pow(1.0 - clamp(dot(eye, n), 0.0, 1.0), 4.2);
        float glint = pow(max(0.0, dot(reflected, uSun)), 55.0);
        float up = smoothstep(-0.12, 0.78, reflected.y);
        vec3 sky = mix(skyMilk, skyBlue, up);
        vec2 p = reflected.xz / (abs(reflected.y) + 0.32);
        float cloud = smoothstep(0.57, 0.76, aNoise(p * 1.46 + 3.0) * 0.76 + aNoise(p * 3.6 + 9.0) * 0.24);
        sky = mix(sky, vec3(0.82, 0.875, 0.90), cloud * smoothstep(-0.05, 0.17, reflected.y) * 0.84);
        sky = mix(sky, vec3(0.16, 0.23, 0.16), 1.0 - smoothstep(-0.36, -0.025, reflected.y));
        vec3 colour = air(sky * (0.77 + 0.30 * grazing) + uSunCol * 1.38 * glint, vGlassWorld);
        gl_FragColor = vec4(colour, min(0.88, 0.105 + 0.57 * grazing + 0.16 * cloud + 0.53 * glint));
      }`,
  });

  const opaqueMesh = new THREE.Mesh(new THREE.BufferGeometry(), opaque), glassMesh = new THREE.Mesh(new THREE.BufferGeometry(), glass);
  opaqueMesh.castShadow = opaqueMesh.receiveShadow = true;
  opaqueMesh.customDepthMaterial = depth;
  opaqueMesh.name = 'Landmark masonry and cast metal';
  glassMesh.name = 'Observatory glass';
  glassMesh.renderOrder = 3;
  for (const mesh of [opaqueMesh, glassMesh]) mesh.frustumCulled = false;
  scene.add(opaqueMesh, glassMesh);

  let poseVersion = -1, clipVersion = -1, cutVersion = -1, oldCount = -1;
  const refresh = () => {
    if (source.instanceMatrix.version !== poseVersion) {
      poseVersion = source.instanceMatrix.version;
      pose.set(source.instanceMatrix.array);
      tLandmarkPose.value.needsUpdate = true;
    }
    if (oldCount !== source.count) {
      oldCount = source.count;
      for (const i of shapesAt.keys()) if (i >= stockCount) shapesAt.delete(i);
      for (let i = stockCount; i < source.count; i++) {
        const shape = shapes[-1 - look.getX(i)];
        if (shape) shapesAt.set(i, shape);
      }
      for (const [isGlass, mesh] of [[false, opaqueMesh], [true, glassMesh]]) {
        const members = [...shapesAt].filter(([, shape]) => shape.glass === isGlass);
        const n = members.reduce((sum, [, shape]) => sum + shape.geometry.attributes.position.count, 0);
        const p = new Float32Array(n * 3), norms = new Float32Array(n * 3), which = new Float32Array(n);
        let v = 0;
        for (const [i, shape] of members) {
          const { position, normal } = shape.geometry.attributes;
          p.set(position.array, v * 3); norms.set(normal.array, v * 3); which.fill(i, v, v + position.count);
          v += position.count;
        }
        mesh.geometry.dispose();
        mesh.geometry = new THREE.BufferGeometry();
        mesh.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3));
        mesh.geometry.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
        mesh.geometry.setAttribute('aPiece', new THREE.BufferAttribute(which, 1));
      }
      clipVersion = -1;
    }
    if (clip.version !== clipVersion || cut.version !== cutVersion) {
      clipVersion = clip.version; cutVersion = cut.version;
      for (const [i, shape] of shapesAt) {
        paint.set(tint.array.subarray(i * 3, i * 3 + 3), i * 12);
        paint[i * 12 + 3] = shape.look;
        paint.set(cut.array.subarray(i * 4, i * 4 + 4), i * 12 + 4);
        paint.set(clip.array.subarray(i * 4, i * 4 + 4), i * 12 + 8);
      }
      tLandmarkPaint.value.needsUpdate = true;
    }
  };
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) { before.apply(this, args); refresh(); };
  refresh();
}
