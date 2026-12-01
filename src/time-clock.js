import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STOP_TRANSITION } from './time-visual.js';

const TURN = Math.PI * 2;
const MODULE = 0.145;
const RELEASE = 0.88;
const { clamp, smoothstep } = THREE.MathUtils;
const P = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const gears = [{ x: 0, y: 0, n: 48, r: 48 * MODULE, ratio: 1, phase: 0 }];

function meshWith(parent, n, angle) {
  const r = n * MODULE, d = parent.r + r;
  // 接触处两轮相差半齿，转速按齿数反比传递。
  const phase = angle + Math.PI - ((0.5 - (angle - parent.phase) * parent.n / TURN) * TURN) / n;
  const [x, y] = P(d, angle);
  const gear = { x: parent.x + x, y: parent.y + y, n, r, ratio: -parent.ratio * parent.n / n, phase: phase % (TURN / n) };
  gears.push(gear);
  return gear;
}

meshWith(gears[0], 26, 2.56);
const right = meshWith(gears[0], 30, -0.27);
meshWith(right, 14, 0.94);
meshWith(gears[0], 18, -2.19);

const palette = {
  gold: new THREE.Color(0xdca54f),
  bronze: new THREE.Color(0x8e532e),
  dark: new THREE.Color(0x57382a),
  ivory: new THREE.Color(0xffdc91),
  ink: new THREE.Color(0x311b17),
};

function outline(path, points) {
  path.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) path.lineTo(...points[i]);
  path.closePath();
  return path;
}

function circle(r, n = 96) {
  return Array.from({ length: n }, (_, i) => P(r, i * TURN / n));
}

function buildClock() {
  const pieces = [], vertices = [], colours = [], bindings = [], glints = [];
  const fixed = { x: 0, y: 0, phase: 0, ratio: 0 };

  function solid(border, holes, depth, bevel, z, metal, gear = fixed, glint = 0) {
    const shape = outline(new THREE.Shape(), border);
    for (const hole of holes) shape.holes.push(outline(new THREE.Path(), hole));
    const piece = new THREE.ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelEnabled: true, bevelSegments: 1, steps: 1 });
    piece.translate(0, 0, z - depth * 0.5);
    piece.deleteAttribute('uv');
    const count = piece.attributes.position.count;
    const rgb = new Float32Array(count * 3), motion = new Float32Array(count * 4), glow = new Float32Array(count);
    const tint = palette[metal];
    for (let i = 0; i < count; i++) {
      rgb.set([tint.r, tint.g, tint.b], i * 3);
      motion.set([gear.x, gear.y, gear.phase, gear.ratio], i * 4);
      glow[i] = glint;
    }
    piece.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    piece.setAttribute('motion', new THREE.BufferAttribute(motion, 4));
    piece.setAttribute('glint', new THREE.BufferAttribute(glow, 1));
    pieces.push(piece);
  }

  function stroke(a, b, width, z, metal, gear = fixed, glint = 0.5) {
    const dx = b[0] - a[0], dy = b[1] - a[1], scale = width / (2 * Math.hypot(dx, dy));
    const x = dy * scale, y = -dx * scale, tint = palette[metal];
    for (const [p, side] of [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]]) {
      vertices.push(p[0] + x * side, p[1] + y * side, z);
      colours.push(tint.r, tint.g, tint.b);
      bindings.push(gear.x, gear.y, gear.phase, gear.ratio);
      glints.push(glint);
    }
  }

  function arc(r, a, b, width, z, metal, gear, glint) {
    const steps = Math.ceil(Math.abs(b - a) * 24);
    let from = P(r, a);
    for (let i = 1; i <= steps; i++) {
      const to = P(r, a + (b - a) * i / steps);
      stroke(from, to, width, z, metal, gear, glint);
      from = to;
    }
  }

  function engrave(gear, a, r, glyph, size, z) {
    const [x, y] = P(r, a);
    const point = ([u, v]) => [x + size * (Math.sin(a) * u + Math.cos(a) * v), y + size * (-Math.cos(a) * u + Math.sin(a) * v)];
    for (let i = 1; i < glyph.length; i++) stroke(point(glyph[i - 1]), point(glyph[i]), 0.035, z, 'ivory', gear, 0.85);
  }

  const tooth = [[-0.5, -0.22], [-0.32, -0.22], [-0.24, 0], [-0.14, 0.20], [0.14, 0.20], [0.24, 0], [0.32, -0.22]];
  const runes = [
    [[-0.4, -0.5], [0.22, 0.45], [0.37, 0.14], [-0.35, 0.14]],
    [[-0.35, 0.5], [-0.35, -0.45], [0.40, 0.05], [-0.35, 0.25]],
    [[0, -0.53], [-0.39, -0.1], [0, 0.5], [0.39, -0.1], [0, -0.53], [0, 0.5]],
    [[-0.38, 0.47], [0.34, 0.47], [-0.27, -0.05], [0.29, -0.46]],
  ];

  for (const [i, gear] of gears.entries()) {
    const { r, n } = gear, size = r / gears[0].r, spokes = i === 0 ? 8 : i === 3 ? 4 : 6;
    const border = Array.from({ length: n }, (_, k) => tooth.map(([a, b]) => P(r + b, (k + a) * TURN / n))).flat();
    const holes = [];
    const span = TURN / spokes;
    for (let j = 0; j < spokes; j++) {
      const a = j * span;
      const side = [P(r * 0.26, a + 0.23 * span), P(r * 0.46, a + 0.20 * span), P(r * 0.73, a + 0.13 * span)];
      for (let k = 0; k <= 10; k++) side.push(P(r * 0.79, a + span * (0.16 + k * 0.067)));
      side.push(P(r * 0.73, a + 0.86 * span), P(r * 0.48, a + 0.76 * span), P(r * 0.26, a + 0.71 * span), P(r * 0.22, a + 0.55 * span), P(r * 0.22, a + 0.35 * span));
      holes.push(side);
    }
    holes.push(circle(r * 0.105, 32));
    const metal = i % 2 ? 'bronze' : 'gold';
    solid(border, holes, 0.30 + 0.20 * size, 0.045, 0, metal, gear);
    solid(circle(r * 0.207, 40), [circle(r * 0.114, 32)], 0.24, 0.042, 0.27, 'dark', gear);
    solid(circle(r * 0.147, 40), [circle(r * 0.114, 32)], 0.13, 0.028, 0.48, 'gold', gear);
    const face = 0.215 + 0.10 * size;
    arc(r * 0.824, 0, TURN, 0.038, face, 'ink', gear, 0);
    arc(r * 0.931, 0, TURN, 0.047, face, 'ivory', gear, 0.75);
    for (let k = 0; k < n; k++) {
      const a = k * TURN / n;
      stroke(P(r * 0.946, a), P(r - (k % 4 ? 0.13 : 0.06), a), k % 4 ? 0.028 : 0.055, face, 'ink', gear, 0);
    }
    for (let j = 0; j < spokes; j++) {
      const a = j * span;
      stroke(P(r * 0.27, a), P(r * 0.75, a + span * 0.03), 0.034, face, 'ivory', gear);
      for (const ring of [0.27, 0.74]) {
        const [x, y] = P(r * ring, a + span * 0.016);
        const bolt = (radius) => circle(radius, 6).map(([u, v]) => [x + u, y + v]);
        solid(bolt(0.12 + 0.045 * size), [], 0.08, 0.025, face + 0.025, 'dark', gear);
        stroke([x - 0.075, y], [x + 0.075, y], 0.03, face + 0.093, 'ivory', gear);
      }
      if (i) engrave(gear, a + span * 0.5, r * 0.88, runes[(i + j) % runes.length], 0.33 + size * 0.18, face);
    }
  }

  const r = gears[0].r;
  solid(circle(r * 0.867), [circle(r * 0.706)], 0.15, 0.035, 0.41, 'dark');
  arc(r * 0.717, 0, TURN, 0.040, 0.53, 'gold');
  arc(r * 0.858, 0, TURN, 0.035, 0.53, 'ivory');
  for (let i = 0; i < 60; i++) {
    const a = Math.PI / 2 - i * TURN / 60;
    const major = i % 5 === 0;
    stroke(P(r * (major ? 0.816 : 0.834), a), P(r * 0.85, a), major ? 0.054 : 0.03, 0.53, 'gold');
    if (!major) continue;
    const [x, y] = P(r * 0.766, a), name = roman[i / 5];
    for (const [j, letter] of Array.from(name).entries()) {
      const u = x + (j - (name.length - 1) / 2) * 0.215;
      const top = y + 0.20, bottom = y - 0.20, w = 0.087;
      const mark = (a, b) => stroke(a, b, 0.055, 0.53, 'ivory', fixed, 1);
      if (letter === 'I') {
        mark([u, bottom], [u, top]);
        mark([u - 0.05, top], [u + 0.05, top]);
        mark([u - 0.05, bottom], [u + 0.05, bottom]);
      } else {
        mark([u - w, top], [letter === 'V' ? u : u + w, bottom]);
        mark([u + w, top], [letter === 'V' ? u : u - w, bottom]);
      }
    }
  }

  arc(1.83, 0, TURN, 0.048, 0.60, 'gold', fixed, 1);
  for (let j = 0; j < 12; j++) {
    const a = j * TURN / 12;
    const [x, y] = P(1.83, a);
    stroke(P(1.4, a), P(1.77, a), 0.045, 0.60, 'gold');
    engrave(fixed, a, 2.10, runes[j % runes.length], 0.29, 0.60);
    stroke([x - 0.06, y], [x + 0.06, y], 0.047, 0.60, 'ivory', fixed, 1);
  }

  function hand(length, width, phase, ratio, z) {
    const gear = { ...fixed, phase, ratio };
    solid([[-0.28, -0.94], [0.28, -0.94], [width, 0.28], [width * 0.58, length * 0.59], [width * 1.37, length * 0.73], [0, length], [-width * 1.37, length * 0.73], [-width * 0.58, length * 0.59], [-width, 0.28]], [], 0.18, 0.054, z, 'gold', gear, 0.12);
    stroke([0, 0.29], [0, length * 0.89], 0.07, z + 0.15, 'ivory', gear, 0.95);
  }

  hand(3.65, 0.29, 1.17, 1.4 / 12, 0.68);
  hand(5.04, 0.22, -0.08, 1.4, 0.94);
  solid(circle(0.46, 12), [], 0.25, 0.09, 0.96, 'bronze');
  solid(circle(0.23, 8), [], 0.11, 0.04, 1.23, 'gold', fixed, 0.8);

  const etching = new THREE.BufferGeometry();
  const normals = new Float32Array(vertices.length);
  for (let i = 2; i < normals.length; i += 3) normals[i] = 1;
  etching.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  etching.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  etching.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  etching.setAttribute('motion', new THREE.Float32BufferAttribute(bindings, 4));
  etching.setAttribute('glint', new THREE.Float32BufferAttribute(glints, 1));
  pieces.push(etching);
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return geometry;
}

const colourSpace = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export function createTimeClock({ scene, air }) {
  const root = new THREE.Group();
  root.name = 'Time clock';
  root.visible = false;
  scene.add(root);

  const alpha = { value: 0 }, drive = { value: 0 }, rewind = { value: 0 }, flow = { value: 0 }, release = { value: 0 };
  const shared = { uAlpha: alpha, uDrive: drive, uBack: rewind, uFlow: flow, uRelease: release };
  // 每个顶点携带其零件的转轴和齿数比，整组金属只提交一次。
  const metal = new THREE.Mesh(buildClock(), new THREE.ShaderMaterial({
    uniforms: { ...shared, uSun: air.uniforms.uSun },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec4 motion;
      attribute float glint;
      uniform float uDrive;
      varying vec3 vNormal, vView, vColour, vLocal;
      varying float vGlint;
      void main() {
        float a = motion.z + motion.w * uDrive, c = cos(a), s = sin(a);
        mat2 spin = mat2(c, s, -s, c);
        vec2 p = spin * position.xy + motion.xy;
        vec4 eye = modelViewMatrix * vec4(p, position.z, 1.0);
        vNormal = normalMatrix * vec3(spin * normal.xy, normal.z);
        vView = -eye.xyz;
        vLocal = vec3(p, position.z);
        vColour = color;
        vGlint = glint;
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      uniform float uAlpha, uBack, uRelease;
      varying vec3 vNormal, vView, vColour, vLocal;
      varying float vGlint;
      void main() {
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float grain = fract(sin(dot(floor(vLocal * 8.0), vec3(47.2, 123.5, 67.9))) * 15383.2);
        float edge = uAlpha - uRelease * (abs(vLocal.x) * 0.037 + grain * 0.30);
        if (edge <= 0.0 || (edge < 1.0 && noise > edge)) discard;
        vec3 n = normalize(vNormal), v = normalize(vView);
        vec3 key = normalize(mat3(viewMatrix) * uSun + vec3(-0.32, 0.38, 0.65));
        vec3 strip = normalize(vec3(-0.45, 0.54, 0.72));
        float keyLit = max(0.0, dot(n, key)), bevel = pow(max(0.0, dot(n, normalize(strip + v))), 18.0);
        float rim = pow(max(0.0, 1.0 - dot(n, v)), 2.0);
        float machined = 0.96 + 0.04 * sin(length(vLocal.xy) * 134.0 + grain) + 0.05 * grain;
        vec3 glow = mix(vec3(1.0, 0.52, 0.16), vec3(1.0, 0.23, 0.045), uBack);
        vec3 col = vColour * (0.39 + 0.62 * keyLit + 0.46 * rim) * machined;
        col += vec3(1.0, 0.77, 0.45) * bevel * (0.22 + 0.64 * vColour);
        col += glow * (vGlint * (0.27 + uBack * 0.31) + 0.25 * uRelease * grain);
        gl_FragColor = vec4(col, 1.0);
        ${colourSpace}
      }
    `,
  }));
  metal.frustumCulled = false;
  root.add(metal);

  const halo = new THREE.Mesh(new THREE.PlaneGeometry(48, 30), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { ...shared, uGears: { value: gears.map(({ x, y, r }) => new THREE.Vector3(x, y, r)) } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vP;
      uniform vec3 uGears[${gears.length}];
      uniform float uAlpha, uBack, uFlow, uRelease;
      const float TAU = 6.2831853;
      float line(float x, float width, float px) { return 1.0 - smoothstep(width, width + px, abs(x)); }
      void main() {
        if (uAlpha <= 0.0) discard;
        float light = 0.0, haze = 0.0, px = max(0.014, length(fwidth(vP)));
        for (int i = 0; i < ${gears.length}; i++) {
          vec2 p = vP - uGears[i].xy;
          float r = length(p), pitch = uGears[i].z, a = atan(p.y, p.x + 0.00001);
          float scale = min(1.0, 0.4 + pitch * 0.08);
          haze = max(haze, exp(-pow((r - pitch) * 1.0, 2.0)) * scale * (0.20 + 0.11 * uBack));
          float segments = abs(fract(a / TAU * 8.0 + 0.5) - 0.5);
          light += line(r - pitch - 0.53, 0.023, px) * smoothstep(0.08, 0.13, segments) * 0.33;
          light += line(r - pitch - 0.77, 0.021, px) * step(segments, 0.22) * 0.27;
          float ticks = abs(fract(a / TAU * 8.0 + 0.5) - 0.5) * pitch * TAU / 8.0;
          light += line(ticks, 0.027, px) * smoothstep(pitch + 0.38, pitch + 0.46, r) * (1.0 - smoothstep(pitch + 1.13, pitch + 1.26, r)) * 0.6;
          float sweep = fract(uFlow * 0.66 + float(i) * 0.19);
          light += uBack * (1.0 - sweep) * line(r - (pitch + 0.75) * (1.0 - sweep), 0.04, px) * 1.1;
        }
        float r = length(vP);
        light += 0.52 * line(r - 2.33, 0.021, px);
        light += 0.80 * uRelease * (1.0 - uRelease) * line(r - (3.0 + uRelease * 10.0), 0.09, px);
        float intensity = min(0.85, light + haze) * uAlpha;
        if (intensity < 0.003) discard;
        vec3 gold = mix(vec3(0.95, 0.43, 0.12), vec3(1.0, 0.66, 0.24), min(1.0, light));
        gl_FragColor = vec4(gold, intensity);
        ${colourSpace}
      }
    `,
  }));
  halo.position.z = -0.42;
  halo.renderOrder = 6;
  root.add(halo);

  const motes = new THREE.BufferGeometry();
  const seed = new Float32Array(360 * 3);
  let random = 903;
  for (let i = 0; i < seed.length; i++) {
    random = (Math.imul(1664525, random) + 1013904223) >>> 0;
    seed[i] = random / 0x100000000;
  }
  motes.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  const dust = new THREE.Points(motes, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: shared,
    vertexShader: /* glsl */ `
      uniform float uAlpha, uFlow, uBack, uRelease, uDrive;
      varying float vLife, vHeat;
      varying vec2 vTangent;
      void main() {
        float life = fract(position.x + uFlow * (0.36 + 0.29 * position.z));
        float a = 6.2831853 * position.y + uDrive * (0.26 + 0.24 * position.z) + life * 1.24;
        float r = 1.65 + (13.3 + position.z * 3.2) * pow(1.0 - life, 0.68);
        r += uRelease * (3.0 + 5.0 * position.z);
        vec2 ray = vec2(cos(a), sin(a));
        vec4 eye = modelViewMatrix * vec4(ray * r, 0.8 + position.z * 2.4, 1.0);
        vTangent = normalize((mat3(modelViewMatrix) * vec3(ray + 0.45 * uBack * vec2(ray.y, -ray.x), 0.0)).xy + vec2(0.0001));
        vHeat = position.z;
        vLife = sin(life * 3.14159) * uAlpha * (0.84 * uBack + 0.73 * uRelease);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((210.0 + 640.0 * position.z * position.z) / max(1.0, -eye.z), 2.0, 34.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife, vHeat;
      varying vec2 vTangent;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        p.y = -p.y;
        float longAxis = dot(vTangent, p), shortAxis = dot(vec2(-vTangent.y, vTangent.x), p);
        float trail = exp(-abs(longAxis + 0.12) * 8.5 - shortAxis * shortAxis * 145.0);
        float core = exp(-length(vec2(longAxis - 0.18, shortAxis * 1.7)) * 19.0);
        float a = (0.75 * trail + 1.3 * core) * vLife;
        if (a < 0.008) discard;
        gl_FragColor = vec4(mix(vec3(1.0, 0.26, 0.035), vec3(1.0, 0.82, 0.47), vHeat), a);
        ${colourSpace}
      }
    `,
  }));
  dust.renderOrder = 7;
  dust.frustumCulled = false;
  root.add(dust);

  const facing = new THREE.Vector3(), eye = new THREE.Vector3();
  let placed = false, lastStop = 0, lastRelease = 0;
  const settle = (age) => 1 - (1 - clamp(age / STOP_TRANSITION, 0, 1)) ** 3;
  const resume = (age) => 2.6 * Math.max(0, age) ** 1.65;

  function clear() {
    placed = false;
    root.visible = false;
    alpha.value = drive.value = rewind.value = flow.value = release.value = lastStop = lastRelease = 0;
  }

  return {
    place(feet, dir) {
      clear();
      placed = true;
      facing.set(dir?.x ?? 0, 0, dir?.z ?? -1);
      const horizontal = facing.length();
      if (horizontal < 0.001) facing.set(0, 0, -1);
      else facing.multiplyScalar(1 / horizontal);
      eye.set(feet.x, feet.y + 1.65, feet.z);
      root.position.set(feet.x, feet.y + 7.8 + 30 * clamp(dir?.y ?? 0, -0.20, 0.96), feet.z);
      root.position.addScaledVector(facing, 32 * clamp(horizontal, 0.40, 1));
      root.lookAt(eye);
    },
    update(dt, phase, stopAge, releaseAge, speed, warming = false) {
      if (warming) {
        if (!placed) root.visible = dust.visible = true;
        return;
      }
      if (!placed || (phase === 'idle' && releaseAge >= RELEASE)) {
        clear();
        return;
      }

      const easing = 1 - Math.exp(-dt * 11);
      rewind.value += ((phase === 'back' ? 1 : 0) - rewind.value) * easing;
      if (phase === 'idle') {
        drive.value -= resume(releaseAge) - resume(lastRelease);
        lastRelease = releaseAge;
        release.value = releaseAge / RELEASE;
        flow.value -= dt * (0.4 + 1.8 * release.value);
        alpha.value = 1 - smoothstep(releaseAge, 0.12, RELEASE);
      } else {
        drive.value -= 0.69 * (settle(stopAge) - settle(lastStop));
        lastStop = stopAge;
        if (phase === 'back') {
          const rate = Math.max(0.25, speed);
          drive.value += dt * rate * 1.32;
          flow.value += dt * (0.45 + 0.9 * rate);
        }
        alpha.value = smoothstep(stopAge, 0.025, 0.35);
      }
      root.visible = alpha.value > 0;
      dust.visible = rewind.value > 0.015 || release.value > 0;
    },
    clear,
  };
}
