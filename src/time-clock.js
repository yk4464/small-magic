import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLOCK_REST, CLOCK_RELEASE, TIME_BEAT } from './time-visual.js';

const TURN = Math.PI * 2;
const { clamp, smoothstep } = THREE.MathUtils;
const polar = (r, a) => [r * Math.sin(a), r * Math.cos(a)];
const local = (a, r, x, y = 0) => [
  (r + y) * Math.sin(a) + x * Math.cos(a),
  (r + y) * Math.cos(a) - x * Math.sin(a),
];
const ROLES = { dial: 1, minute: 2, hour: 3, wheel: 4, pinion: 5 };
const INK = [
  [0.049, 0.023, 0.020], // 深棕衬线
  [0.43, 0.19, 0.052],  // 铜金
  [1.20, 0.55, 0.16],   // 金箔
  [2.26, 1.36, 0.52],   // 亮边
  [2.48, 1.81, 0.91],   // 刻度与数字
];
const ROMANS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const GLYPHS = {
  I: { width: 0.33, forms: [[[-0.16, -0.47], [0.16, -0.47], [0.16, -0.42], [0.073, -0.37],
    [0.067, 0.38], [0.16, 0.42], [0.16, 0.47], [-0.16, 0.47], [-0.16, 0.42], [-0.072, 0.38],
    [-0.077, -0.37], [-0.16, -0.42]]] },
  V: { width: 0.61, forms: [[[-0.30, 0.47], [-0.014, 0.47], [-0.014, 0.42], [-0.083, 0.38],
    [0.074, -0.23], [0.218, 0.375], [0.15, 0.42], [0.15, 0.47], [0.33, 0.47], [0.33, 0.42],
    [0.275, 0.375], [0.041, -0.49], [-0.014, -0.49], [-0.237, 0.38], [-0.30, 0.42]]] },
  X: { width: 0.62, forms: [[[-0.31, 0.47], [-0.016, 0.47], [-0.016, 0.42], [-0.083, 0.385],
    [0.226, -0.385], [0.30, -0.42], [0.30, -0.47], [0.008, -0.47], [0.008, -0.42],
    [0.073, -0.385], [-0.237, 0.385], [-0.31, 0.42]],
  [[-0.31, -0.47], [-0.098, -0.47], [-0.098, -0.42], [-0.18, -0.386], [0.218, 0.382],
    [0.30, 0.42], [0.30, 0.47], [0.084, 0.47], [0.084, 0.42], [0.154, 0.382],
    [-0.251, -0.386], [-0.31, -0.42]]] },
};

const curve = (start, a, b, end, n = 18) => {
  const path = new THREE.CubicBezierCurve(...[start, a, b, end].map(([x, y]) => new THREE.Vector2(x, y)));
  return path.getPoints(n).map((p) => [p.x, p.y]);
};
const mirror = (points) => points.concat(points.slice(1, -1).reverse().map(([x, y]) => [-x, y]));
const circle = (r, n = 192) => Array.from({ length: n }, (_, i) => polar(r, TURN * i / n));

function buildDial() {
  const parts = [];
  function sheet(z, stage, role = 0, pivot = [0, 0]) {
    const xyz = [], ink = [], binding = [], reveal = [];
    function triangle(a, b, c, tone, opacity, order, rise) {
      for (const [x, y] of [a, b, c]) {
        xyz.push(x, y, z + rise);
        ink.push(...INK[tone], opacity);
        binding.push(...pivot, role, stage);
        reveal.push(order);
      }
    }
    function line(points, width, tone, opacity = 1, closed = false, order = -1, rise = 0) {
      const n = points.length;
      const pair = points.map(([x, y], i) => {
        const a = points[i === 0 && !closed ? i : (i + n - 1) % n];
        const b = points[i === n - 1 && !closed ? i : (i + 1) % n];
        const f = width / (2 * Math.hypot(b[0] - a[0], b[1] - a[1]));
        const u = (b[1] - a[1]) * f, v = (a[0] - b[0]) * f;
        return [[x + u, y + v], [x - u, y - v]];
      });
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const [a, b] = pair[i], [c, d] = pair[(i + 1) % n];
        triangle(a, b, d, tone, opacity, order, rise);
        triangle(a, d, c, tone, opacity, order, rise);
      }
    }
    function fill(points, tone, opacity = 1, holes = [], order = -1, rise = 0) {
      const vec = (path) => path.map(([x, y]) => new THREE.Vector2(x, y));
      const all = points.concat(...holes);
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(vec(points), holes.map(vec))) {
        triangle(all[a], all[b], all[c], tone, opacity, order, rise);
      }
    }
    function ring(r, width, tone, opacity = 1, rise = 0) {
      line(circle(r), width, tone, opacity, true, -1, rise);
    }
    function arc(r, a, b, width, tone, opacity = 1) {
      line(Array.from({ length: 19 }, (_, i) => polar(r, a + (b - a) * i / 18)), width, tone, opacity);
    }
    parts.push(() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      g.setAttribute('aInk', new THREE.Float32BufferAttribute(ink, 4));
      g.setAttribute('aPivot', new THREE.Float32BufferAttribute(binding, 4));
      g.setAttribute('aOrder', new THREE.Float32BufferAttribute(reveal, 1));
      return g;
    });
    return { line, fill, ring, arc };
  }

  const rear = sheet(-1.8, 0);
  rear.ring(9.53, 0.038, 2, 0.71);
  rear.ring(10.13, 0.041, 2, 0.73);
  const crown = sheet(-0.43, 0);
  crown.ring(9.17, 0.16, 1, 0.96);
  crown.ring(9.24, 0.052, 3, 1, 0.025);
  crown.ring(9.09, 0.040, 3, 0.91, 0.025);
  crown.ring(8.94, 0.032, 2, 0.88);

  const dial = sheet(0, 1, ROLES.dial);
  dial.ring(7.70, 1.31, 0, 0.78);
  for (const r of [7.00, 8.39]) {
    dial.ring(r, 0.125, 1, 0.96, 0.035);
    dial.ring(r + 0.053, 0.036, 3, 0.99, 0.045);
    dial.ring(r - 0.059, 0.023, 2, 0.89, 0.046);
  }
  dial.ring(8.67, 0.025, 2, 0.80);
  for (let i = 0; i < 120; i++) {
    const a = i * TURN / 120, major = i % 10 === 0;
    dial.line([polar(8.44, a), polar(major ? 8.67 : i % 2 === 0 ? 8.60 : 8.54, a)],
      major ? 0.074 : 0.031, major ? 4 : 2, 0.95);
  }

  const numerals = sheet(0.075, 2, ROLES.dial);
  const pier = mirror(curve([0, -0.34], [0.055, -0.2], [0.32, -0.08], [0.33, 0.04])
    .concat(curve([0.33, 0.04], [0.17, 0.03], [0.086, 0.15], [0, 0.42]).slice(1)));
  const lancet = mirror(curve([0, -0.59], [0.10, -0.16], [0.57, -0.25], [0.36, 0.06])
    .concat(curve([0.36, 0.06], [0.24, 0.33], [0.06, 0.29], [0, 0.66]).slice(1)));
  const crest = mirror(curve([0, -0.78], [0.19, -0.32], [0.68, -0.37], [0.46, 0.08])
    .concat(curve([0.46, 0.08], [0.18, 0.29], [0.12, 0.35], [0, 0.89]).slice(1)));
  for (let i = 0; i < 12; i++) {
    const a = i * TURN / 12, between = a + TURN / 24;
    const ornament = (path, r, angle = a) => path.map(([x, y]) => local(angle, r, x, y));
    if (i % 3 === 0) {
      crown.line(ornament(crest, 9.63), 0.057, 3, 0.95, true);
      crown.line(ornament([[0, -0.52], [0, 0.61]], 9.63), 0.036, 2, 0.91);
    } else crown.line(ornament(lancet, 9.57), 0.051, 2, 0.93, true);
    crown.fill(ornament(pier, 9.57), 2, 0.82);
    crown.line(ornament([[0, -0.36], [0, 0.43]], 9.57, between), 0.048, 2, 0.79);
    crown.fill(ornament(pier.map(([x, y]) => [x * 0.56, y * 0.48]), 10.19, between), 3);
    rear.arc(9.86, a + 0.06, between + 0.09, 0.034, 2, 0.76);
    dial.fill(ornament(pier.map(([x, y]) => [x * 0.59, y * 0.51]), 7.71, between), 2, 0.94, [], -1, 0.06);

    const name = ROMANS[i], tracking = 0.10;
    let x = -([...name].reduce((w, letter) => w + GLYPHS[letter].width, 0) + (name.length - 1) * tracking) * 0.5;
    const [cx, cy] = polar(7.71, a);
    for (const letter of name) {
      const { width, forms } = GLYPHS[letter];
      for (const form of forms) {
        const points = form.map(([u, v]) => [cx + x + width * 0.5 + u, cy + v]);
        numerals.line(points, 0.065, 0, 0.92, true, i / 12);
        numerals.fill(points, 4, 1, [], i / 12, 0.012);
      }
      x += width + tracking;
    }
  }

  const rose = sheet(-0.64, 3);
  rose.ring(6.69, 0.050, 2, 0.84);
  rose.ring(6.52, 0.024, 3, 0.76);
  rose.ring(2.93, 0.041, 2, 0.84);
  rose.ring(2.79, 0.021, 2, 0.62);
  const petal = mirror(curve([0, -1.93], [0.33, -0.79], [1.73, -0.16], [0, 1.96], 30));
  const leaf = mirror(curve([0, -0.70], [0.18, -0.11], [0.64, 0.17], [0, 0.80]));
  const curl = curve([0, -0.16], [0.49, -0.07], [0.88, 0.29], [0.65, 0.57])
    .concat(curve([0.65, 0.57], [0.47, 0.76], [0.22, 0.49], [0.46, 0.34]).slice(1));
  for (let i = 0; i < 12; i++) {
    const a = i * TURN / 12, mid = a + TURN / 24;
    rose.line(petal.map(([x, y]) => local(a, 4.68, x, y)), 0.09, 1, 0.89, true);
    rose.line(petal.map(([x, y]) => local(a, 4.68, x, y)), 0.036, 3, 0.88, true, -1, 0.008);
    rose.line(leaf.map(([x, y]) => local(a, 5.22, x, y)), 0.040, 2, 0.86, true);
    rose.line([polar(3.16, mid), polar(5.94, mid)], 0.034, 2, 0.72);
    for (const side of [-1, 1]) {
      rose.line(curl.map(([x, y]) => local(mid, 4.92, x * side * 0.70, y)), 0.039, 2, 0.89);
    }
    rose.fill(pier.map(([x, y]) => local(mid, 6.26, 0.59 * x, 0.52 * y)), 3, 0.9);
    rose.arc(3.19, a + 0.055, a + TURN / 12 - 0.055, 0.034, 2, 0.85);
    if (i % 3 === 0) rose.line([polar(6.68, a), polar(7.05, a)], 0.081, 3, 0.95);
  }

  const frame = sheet(-0.15, 3);
  frame.ring(2.53, 0.043, 1, 0.96);
  frame.ring(2.46, 0.024, 3, 0.89);
  for (let i = 0; i < 8; i++) {
    const a = i * TURN / 8;
    frame.fill(pier.map(([x, y]) => local(a, 2.48, x * 0.44, y * 0.66)), 2, 0.90);
  }

  // 同模数的一对轮。在接触点让大轮齿尖对准小轮齿谷。
  const pinions = [[18, ROLES.wheel, [-0.72, -1.28]], [12, ROLES.pinion, [0.72, -1.28]]];
  for (const [n, role, pivot] of pinions) {
    const r = n * 0.048, wheel = sheet(0.07, 4, role, pivot), edge = [];
    for (let i = 0; i < n; i++) {
      for (const [x, y] of [[-0.50, -0.067], [-0.34, -0.067], [-0.21, 0.047], [0.21, 0.047], [0.34, -0.067]]) {
        const a = (i + x) * TURN / n;
        edge.push([(r + y) * Math.cos(a), (r + y) * Math.sin(a)]);
      }
    }
    const holes = [circle(r * 0.135, 24)];
    for (let i = 0; i < n / 3; i++) {
      const a = (i + 0.5) * TURN / (n / 3);
      holes.push(leaf.map(([x, y]) => local(a, r * 0.49, x * r * 0.52, y * r * 0.29)));
    }
    wheel.fill(edge, 1, 1, holes);
    wheel.line(edge, 0.019, 2, 1, true, -1, 0.014);
    wheel.ring(r * 0.755, 0.021, 3, 0.95, 0.022);
    wheel.ring(r * 0.176, 0.026, 3, 0.95, 0.022);
    for (const cut of holes) wheel.line(cut, 0.015, 2, 0.88, true, -1, 0.019);
  }

  for (const [role, height, width, z] of [[ROLES.hour, 4.58, 0.46, 0.22], [ROLES.minute, 6.46, 0.34, 0.37]]) {
    const hand = sheet(z, 4, role);
    const blade = mirror([[0, -1.11], [0.24, -0.71], [0.15, -0.41], [0.15, 0.23], [width * 0.54, height * 0.49],
      [width * 0.92, height * 0.56], [width, height * 0.66], [width * 0.63, height * 0.70],
      [width * 0.48, height * 0.85], [0, height]]);
    const cut = leaf.map(([x, y]) => [x * width * 2.0, height * (0.645 + y * 0.118)]);
    hand.fill(blade, 1, 1, [cut]);
    hand.line(blade, 0.065, 3, 1, true, -1, 0.028);
    hand.line(cut, 0.037, 3, 0.98, true, -1, 0.029);
    hand.line([[0, 0.24], [0, height * 0.52]], 0.061, 4, 0.96, false, -1, 0.030);
    hand.line([[0, height * 0.752], [0, height * 0.966]], 0.055, 4, 1, false, -1, 0.030);
  }
  const hub = sheet(0.52, 4);
  hub.fill(circle(0.48, 40), 0);
  hub.ring(0.47, 0.072, 3, 1, 0.022);
  hub.ring(0.35, 0.037, 2, 1, 0.027);
  hub.fill(pier.map(([x, y]) => [x * 0.80, y * 0.75]), 4, 1, [], -1, 0.036);

  const geometries = parts.map((make) => make());
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

// 颜色按常规透明度混合，半浮点目标的负 alpha 标记钟纹在当前像素的覆盖。
const CLOCK_BLEND = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, forceSinglePass: true,
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquationAlpha: THREE.ReverseSubtractEquation,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

const FOIL = /* glsl */ `
  vec3 foil(vec3 base, vec3 p, float cold) {
    float grain = 0.5 + 0.5 * sin(123.0 * p.x + 96.0 * p.y + 2.5 * sin(51.0 * p.y - p.x * 22.0));
    float leaf = 0.53 + 0.25 * sin(p.x * 6.3 + p.y * 3.2) + 0.19 * sin(p.y * 14.8 - p.x * 10.2);
    vec3 gilt = base * (0.83 + 0.25 * leaf + 0.12 * grain);
    float light = dot(gilt, vec3(0.22, 0.70, 0.08));
    return mix(gilt, light * vec3(1.48, 1.37, 1.19) + gilt * 0.14, cold);
  }
`;

export function createTimeClock({ air, scene }) {
  const root = new THREE.Group();
  root.name = 'Time clock';
  root.visible = false;
  root.scale.setScalar(3.65);
  scene.add(root);

  const uniforms = {
    uAge: { value: 0 }, uRelease: { value: 0 }, uCold: { value: 0 }, uBack: { value: 0 },
    uAngle: { value: new Float32Array(6) }, tRunes: air.uniforms.tRunes,
  };
  const plate = new THREE.Mesh(buildDial(), new THREE.ShaderMaterial({
    ...CLOCK_BLEND, side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aInk, aPivot;
      attribute float aOrder;
      uniform float uAngle[6];
      varying vec4 vInk;
      varying vec3 vLocal, vMark;
      varying float vStage, vOrder;
      void main() {
        float a = uAngle[int(aPivot.z)], c = cos(a), s = sin(a);
        vec2 p = mat2(c,s,-s,c) * position.xy + aPivot.xy;
        vInk = aInk; vLocal = vec3(p, position.z); vMark = position;
        vStage = aPivot.w; vOrder = aOrder;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAge, uCold, uRelease;
      varying vec4 vInk;
      varying vec3 vLocal, vMark;
      varying float vStage, vOrder;
      ${FOIL}
      void main() {
        float a = fract(atan(vMark.x, vMark.y + 1e-5) / 6.2831853 + 1.0);
        float start = vStage < 0.5 ? 1.0 : vStage < 1.5 ? 3.0 : vStage < 2.5 ? 6.0 : vStage < 3.5 ? 7.0 : 10.0;
        float span = vStage < 0.5 ? 7.0 : vStage < 1.5 ? 9.0 : vStage < 2.5 ? 8.0 : vStage < 3.5 ? 8.0 : 7.0;
        float pen = (uAge - start) / span;
        float at = vOrder >= 0.0 ? vOrder : a;
        float written = vStage > 3.5 ? smoothstep(0.04, 0.88, pen) : smoothstep(-0.045, 0.065, pen - at);
        float leading = vStage > 3.5 ? 0.0 : exp(-abs(pen - at) * 31.0) * step(0.0, pen) * step(pen, 1.0);
        vec2 cell = floor(vLocal.xy * vec2(12.0, 19.0));
        float chip = fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
        float gone = 0.03 + 0.28 * fract(a * 4.0 + 0.2 * vStage) + 0.30 * length(vLocal.xy) / 10.5 + chip * 0.25;
        float fade = 1.0 - smoothstep(gone - 0.07, gone + 0.10, uRelease);
        float ember = (1.0 - smoothstep(0.0, 0.12, abs(uRelease - gone))) * step(0.001, uRelease);
        float alpha = vInk.w * written * fade;
        if (alpha < 0.008) discard;
        vec3 col = foil(vInk.rgb, vMark, uCold);
        col += vec3(2.20, 1.19, 0.47) * (0.55 * leading + 0.75 * ember) * min(1.0, vInk.r);
        gl_FragColor = vec4(col, alpha);
      }`,
  }));
  plate.renderOrder = 5;
  plate.frustumCulled = false;
  root.add(plate);

  const light = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.ShaderMaterial({
    ...CLOCK_BLEND, side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tRunes;
      uniform float uAge, uRelease, uCold, uAngle[6];
      varying vec2 vP;
      float rune(vec2 p, float id) {
        vec2 uv = clamp(p, 0.0, 1.0);
        return texture2D(tRunes, (vec2(mod(id, 8.0), 3.0 - floor(id / 8.0)) + uv) / vec2(8.0,4.0)).r
          * step(0.0, min(p.x, p.y)) * step(max(p.x, p.y), 1.0);
      }
      void main() {
        float r = length(vP);
        if (r > 10.9 || uAge < 1.0) discard;
        float a = atan(vP.x, vP.y + 1e-5) / 6.2831853;
        float sweep = smoothstep(-0.05, 0.08, (uAge - 1.0) / 7.0 - fract(a + 1.0));
        float crown = 0.22 * exp(-pow((r - 8.2) * 0.55, 2.0)) * sweep;
        float centre = 0.16 * exp(-r * r * 0.026) * smoothstep(3.0, 13.0, uAge);
        float k = (a + uAngle[1] / 6.2831853) * 36.0;
        float letters = rune(vec2((fract(k) - 0.5) * 2.9 + 0.5, (r - 3.28) / 0.37), mod(floor(k) * 5.0 + 31.0, 32.0));
        letters *= smoothstep(-0.03, 0.04, (uAge - 8.0) / 7.0 - fract(a + 1.0));
        float waveR = 1.5 + uRelease * 13.0;
        float wave = exp(-pow((r - waveR) * 8.0, 2.0)) * sin(uRelease * 3.14159);
        float body = (crown + centre + letters * 0.67) * (1.0 - smoothstep(0.0, 0.66, uRelease));
        float alpha = min(1.0, body + wave * 0.55);
        if (alpha < 0.007) discard;
        vec3 gilt = mix(vec3(0.23, 0.10, 0.079), vec3(1.34, 0.76, 0.29), max(letters, wave));
        gl_FragColor = vec4(mix(gilt, gilt * vec3(1.01, 1.32, 1.77), uCold), alpha);
      }`,
  }));
  light.position.z = -1.65;
  light.renderOrder = 4;
  root.add(light);

  const sparks = new THREE.BufferGeometry();
  let seed = 749;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  sparks.setAttribute('position', new THREE.Float32BufferAttribute(
    Array.from({ length: 108 }, (_, i) => [i < 12 ? i / 12 : random(), random(), random()]).flat(), 3));
  const dust = new THREE.Points(sparks, new THREE.ShaderMaterial({
    ...CLOCK_BLEND, uniforms,
    vertexShader: /* glsl */ `
      uniform float uAge, uRelease, uBack, uCold;
      varying float vAlpha, vSeed, vStar;
      void main() {
        vStar = 1.0 - step(12.0, float(gl_VertexID));
        float a = position.x * 6.2831853, sweep = (uAge - 1.0) / 7.0 - position.x;
        float outgoing = clamp((uRelease - position.y * 0.29 - position.z * 0.16) * 2.0, 0.0, 1.0);
        float r = mix(3.8 + position.y * 6.4, 9.60, vStar);
        a += uBack + outgoing * (0.28 + position.z * 0.43);
        r += outgoing * (0.98 + position.z * 3.6);
        vec4 eye = modelViewMatrix * vec4(r * sin(a), r * cos(a), 0.77 + outgoing * position.y * 4.0, 1.0);
        float written = exp(-abs(sweep) * 16.0) * step(-0.05, sweep);
        float held = vStar * (0.23 + 0.17 * position.z) * smoothstep(0.0, 0.25, sweep) + written * 0.66;
        float wound = uCold * (0.13 + 0.31 * position.z);
        vAlpha = (held + wound) * (1.0 - smoothstep(0.001, 0.20, uRelease));
        vAlpha += smoothstep(0.0, 0.12, outgoing) * (1.0 - smoothstep(0.68, 1.0, uRelease)) * (0.51 + 0.49 * position.z);
        vSeed = position.z;
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((245.0 + 1330.0 * position.z * position.z + 960.0 * vStar) / max(1.0, -eye.z), 2.0, 29.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uCold;
      varying float vAlpha, vSeed, vStar;
      void main() {
        vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
        float r = length(p);
        float plume = exp(-r * r * 9.0) * 0.27;
        float cross = exp(-p.x * 22.0 - p.y * 3.3) + exp(-p.y * 24.0 - p.x * 4.1);
        float heart = exp(-r * r * 49.0);
        float alpha = min(1.0, (plume + cross * (0.42 + 0.25 * vStar) + heart) * vAlpha);
        if (alpha < 0.008) discard;
        vec3 gold = mix(vec3(1.46, 0.67, 0.23), vec3(2.23, 1.71, 1.10), vSeed);
        gl_FragColor = vec4(mix(gold, vec3(1.91, 1.78, 1.47), uCold), alpha);
      }`,
  }));
  dust.renderOrder = 6;
  dust.frustumCulled = false;
  root.add(dust);

  const facing = new THREE.Vector3(), eye = new THREE.Vector3();
  let placed = false, winding = 0, releaseFrom = 0;
  function clear() {
    placed = root.visible = false;
    winding = releaseFrom = uniforms.uBack.value = uniforms.uCold.value = uniforms.uRelease.value = uniforms.uAge.value = 0;
    uniforms.uAngle.value.fill(0);
  }

  return {
    place(feet, dir) {
      clear();
      placed = true;
      const horizontal = Math.hypot(dir?.x ?? 0, dir?.z ?? 0);
      if (horizontal < 0.001) facing.set(0, 0, -1);
      else facing.set(dir.x / horizontal, 0, dir.z / horizontal);
      eye.copy(feet).y += 1.65;
      root.position.copy(feet).addScaledVector(facing, 86 - 30 * smoothstep(dir?.y ?? 0, 0.42, 0.97));
      root.position.y += 52 + 52 * smoothstep(dir?.y ?? 0, 0.42, 0.98);
      root.lookAt(eye);
    },
    clear,
    update(dt, phase, stopAge, releaseAge, speed, warmingNow = false) {
      if (!placed) { root.visible = warmingNow; return; }
      if (phase === 'idle' && releaseAge >= CLOCK_RELEASE) { clear(); return; }
      const age = Math.floor((stopAge + 1e-6) / TIME_BEAT);
      const back = phase === 'back', leaving = phase === 'idle';
      if (back) winding = (winding + dt * (2.9 + speed * 2.2)) % (12 * TURN);
      uniforms.uCold.value += ((back ? 1 : 0) - uniforms.uCold.value) * (1 - Math.exp(-dt * 15));
      if (!leaving) releaseFrom = age;
      const release = leaving ? clamp(releaseAge / CLOCK_RELEASE, 0, 1) : 0;
      uniforms.uAge.value = leaving ? releaseFrom : age;
      uniforms.uRelease.value = release;
      uniforms.uBack.value = winding / 3;
      const lock = 1 - smoothstep(uniforms.uAge.value * TIME_BEAT, 10 * TIME_BEAT, CLOCK_REST);
      const angles = uniforms.uAngle.value;
      angles[ROLES.dial] = winding / 6 - lock * 0.19;
      angles[ROLES.minute] = -0.91 + winding - lock * 1.10;
      angles[ROLES.hour] = 1.14 + winding / 12 - lock * 0.57;
      angles[ROLES.wheel] = winding * 2.0;
      angles[ROLES.pinion] = Math.PI - Math.PI / 12 - winding * 3.0;
      root.visible = true;
    },
  };
}
