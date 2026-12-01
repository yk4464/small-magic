import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIR, shadowed } from './air.js';
import { SITES } from './structures.js';

const { clamp, lerp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), TAU = Math.PI * 2;
const ease = (v) => (v = clamp(v, 0, 1), v * v * (3 - 2 * v));
const HEALTH = 100, RADIUS = 3.15, WAKE_RANGE = 16, LEASH = 22;
const ATTACKS = [
  { kind: 'smash', windup: 1.28, strike: 0.34, recover: 1.58, energy: 1.1, range: 11.5 },
  { kind: 'sweep', windup: 1.03, strike: 0.48, recover: 1.26, energy: 0.76, range: 10.8 },
  { kind: 'quake', windup: 1.35, strike: 0.78, recover: 1.32, energy: 0.64, range: 11.6 },
];
const SWEEP_ANGLE = 1.16, SWEEP_RADIUS = 10.8, QUAKE_RADIUS = 11.6, SMASH_RADIUS = 2.7;
const SWEEP_TRACK = [1, 0.86, 0.72, 0.58, 0.44, 0.30], SMASH_TRACK = [1, 0.80];

function makeFigure(air, root) {
  const glow = { value: 0 }, flash = { value: 0 };
  const stone = shadowed(air, {
    key: 'giant-stone',
    vertexPars: `
      attribute vec3 rockTint; attribute float mineral;
      varying vec3 vStone, vTint, vWorld, vStoneN; varying float vMineral;
    `,
    vertex: `
      vec3 transformed = position;
      vStone = position; vTint = rockTint; vMineral = mineral;
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vStoneN = transformDirectionByInverseViewMatrix(normalMatrix * normal, viewMatrix);
    `,
    fragmentPars: `
      uniform float gWake, gFlash;
      varying vec3 vStone, vTint, vWorld, vStoneN; varying float vMineral;
    `,
    fragment: `
      vec3 n = normalize(vStoneN), p = vStone + vTint * 19.0;
      float coarse = aNoise3(p * 1.75), grain = aNoise3(p * 12.0);
      float seam = abs(sin(p.y * 6.9 + p.x * 3.1 - p.z * 1.7 + coarse * 3.0));
      float split = (1.0 - smoothstep(0.025, 0.17, seam)) * smoothstep(0.41, 0.68, coarse);
      float lichen = smoothstep(0.56, 0.78, coarse) * smoothstep(-0.16, 0.84, n.y);
      vec3 alb = mix(vTint * (0.65 + 0.48 * coarse + 0.29 * grain), vec3(0.20, 0.24, 0.095), lichen * 0.48);
      alb *= 1.0 - 0.58 * split;
      float sky = 0.4 + 0.6 * max(0.0, n.y);
      vec3 c = lit(alb, max(0.0, dot(n, uSun)) * outgoingLight.g, sky) + alb * lamps(vWorld);
      c += alb * vec3(0.32, 0.27, 0.20) * dot(uSunCol, vec3(0.333));
      c += split * (0.06 + vMineral * 0.26) * gWake * vec3(0.80, 0.26, 0.045);
      c += vMineral * gWake * (0.66 + 0.48 * grain) * vec3(2.4, 0.93, 0.22);
      c += gFlash * vec3(0.35, 0.14, 0.055);
      gl_FragColor = vec4(air(c, vWorld), 1.0);
    `,
  });
  const compile = stone.onBeforeCompile;
  stone.onBeforeCompile = (shader) => {
    compile(shader);
    Object.assign(shader.uniforms, { gWake: glow, gFlash: flash });
  };
  let seed = 52;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const tones = ['#65635c', '#999282', '#454440', '#554e3b', '#b9a271'].map((c) => new THREE.Color(c));
  const shapes = new Map();
  const joint = (parent, x = 0, y = 0, z = 0) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };
  // 每块石片的八个角各有缺口，端面和斜边用同一套矿纹。
  function plate(parent, x, y, z, w, h, d, tone = 0, pitch = 0, yaw = 0, roll = 0, mineral = 0) {
    const vertices = [], indices = [];
    const outline = [[-0.30, -0.5], [0.29, -0.5], [0.5, -0.27], [0.5, 0.30],
      [0.29, 0.5], [-0.29, 0.5], [-0.5, 0.29], [-0.5, -0.29]];
    for (let ring = 0; ring < 4; ring++) {
      const inset = ring === 0 || ring === 3 ? 0.69 : 1;
      const level = [-0.5, -0.29, 0.29, 0.5][ring];
      for (const [u, v] of outline) vertices.push(
        (u * inset + (random() - 0.5) * 0.105) * w,
        (level + (random() - 0.5) * 0.075) * h,
        (v * inset + (random() - 0.5) * 0.105) * d,
      );
    }
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) {
      const a = r * 8 + i, b = r * 8 + (i + 1) % 8;
      indices.push(a, a + 8, b, b, a + 8, b + 8);
    }
    for (let i = 1; i < 7; i++) indices.push(0, i, i + 1, 24, 25 + i, 24 + i);
    const indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    indexed.setIndex(indices);
    const geo = indexed.toNonIndexed();
    indexed.dispose();
    geo.rotateX(pitch).rotateY(yaw).rotateZ(roll).translate(x, y, z);
    geo.computeVertexNormals();
    const pos = geo.attributes.position, tint = new Float32Array(pos.count * 3), ore = new Float32Array(pos.count).fill(mineral);
    const base = tones[tone].clone().multiplyScalar(0.89 + random() * 0.22);
    for (let i = 0; i < pos.count; i++) tint.set([base.r, base.g, base.b], i * 3);
    geo.setAttribute('rockTint', new THREE.BufferAttribute(tint, 3));
    geo.setAttribute('mineral', new THREE.BufferAttribute(ore, 1));
    if (!shapes.has(parent)) shapes.set(parent, []);
    shapes.get(parent).push(geo);
  }
  const hips = joint(root, 0, 4.35);
  const spine = joint(hips, 0, 0.85);
  const head = joint(spine, 0, 3.42, 0.63);
  plate(hips, 0, 0, 0, 3.25, 1.5, 2.2, 2);
  plate(hips, 0, -0.22, 1.05, 1.24, 1.58, 0.65, 1, -0.12, 0, 0.16);
  plate(spine, 0, 0.47, -0.08, 2.48, 1.86, 1.97, 2);
  plate(spine, 0, 1.78, 0.03, 3.95, 2.42, 2.45);
  plate(spine, 0, 1.8, 1.19, 1.08, 1.4, 0.43, 2, 0, 0, 0.76);
  plate(spine, 0, 1.78, 1.42, 0.28, 0.83, 0.12, 4, 0, 0, 0.72, 0.7);
  plate(spine, 0, 3.08, 0.20, 1.3, 0.78, 1.43, 2);
  plate(head, 0, 0.63, 0.11, 1.81, 1.82, 1.64, 2, 0.14);
  plate(head, 0, 0.08, 0.65, 1.36, 0.58, 0.78, 1, -0.11);
  plate(head, 0, 0.54, 0.98, 0.36, 0.93, 0.40, 1, 0.28);
  for (const side of [-1, 1]) {
    plate(spine, side * 1.12, 1.98, 1.18, 1.45, 1.62, 0.68, 1, 0.16, side * 0.28, side * -0.35);
    plate(spine, side * 0.93, 0.83, 1.02, 1.15, 0.6, 0.45, 0, 0, 0, side * -0.27);
    plate(spine, side * 0.64, 2.25, -1.17, 1.06, 2.65, 0.55, 1, -0.17, 0, side * -0.15);
    plate(head, side * 0.51, 0.76, 0.91, 0.69, 0.44, 0.23, 2, 0, side * 0.13, side * -0.20);
    plate(head, side * 0.49, 0.73, 1.06, 0.51, 0.11, 0.11, 4, 0, side * 0.14, side * -0.20, 1);
    plate(head, side * 0.52, 0.96, 0.96, 0.93, 0.40, 0.55, 1, 0, side * 0.21, side * -0.16);
    plate(head, side * 0.81, side > 0 ? 1.43 : 1.23, -0.04, 0.58,
      side > 0 ? 1.22 : 0.88, 0.86, 1, -0.43, 0, side * -0.43);
    plate(spine, side * 1.83, 2.55, -0.45, 1.50, 0.86, 1.91, 3, 0.25, 0, side * -0.35);
  }
  const limbs = [-1, 1].map((side) => {
    const upper = joint(root), lower = joint(root), palm = joint(root);
    const thigh = joint(root), shin = joint(root), foot = joint(root);
    plate(upper, 0, -0.98, 0, 1.32, 2.57, 1.46, 2);
    plate(upper, side * 0.30, -0.18, -0.05, 2.16, 1.55, 2.38, 0, 0.10, side * 0.14, side * -0.38);
    plate(upper, side * 0.65, 0.35, -0.28, 1.06, 1.54, 1.53, 1, -0.29, side * 0.26, side * -0.38);
    plate(upper, side * 0.38, -0.22, 0.91, 1.43, 0.48, 0.44, 3, 0.32, 0, side * -0.33);
    plate(lower, 0, -0.84, 0, 1.43, 2.01, 1.39, 0, 0.03, 0, side * 0.1);
    plate(lower, side * 0.29, -0.89, 0.62, 0.98, 1.52, 0.47, 1, 0.07, 0, side * 0.19);
    plate(palm, 0, -0.02, 0, 1.02, 0.82, 1.0, 2);
    for (let i = 0; i < 3; i++) plate(palm, (i - 1) * 0.28, -0.19, 0.37, 0.25, 0.64, 0.38, 1);
    plate(thigh, 0, -0.93, 0, 1.56, 2.22, 1.68, 2);
    plate(thigh, 0, -1.05, 0.58, 1.36, 1.52, 0.87, 0, -0.04, 0, side * 0.09);
    plate(shin, 0, -0.95, 0, 1.45, 2.18, 1.56, 0);
    plate(shin, 0, -0.29, 0.67, 1.37, 1.12, 0.88, 1, -0.28);
    plate(foot, 0, -0.20, 0.41, 1.57, 0.74, 2.2, 2);
    plate(foot, side * 0.34, -0.23, 1.31, 0.77, 0.63, 0.78, 1);
    plate(foot, side * -0.29, -0.22, 1.35, 0.62, 0.55, 0.82, 0);
    return { upper, lower, palm, thigh, shin, foot };
  });
  const staff = joint(root);
  plate(staff, 0, 2.48, 0, 0.52, 9.13, 0.59, 2);
  for (const y of [-1.94, -1.37, 1.33, 3.28, 5.06, 6.14]) plate(staff, 0, y, 0, 0.76, 0.43, 0.77, 3, 0, y * 0.6);
  plate(staff, 0, 6.89, 0, 1.56, 2.04, 1.27, 0, 0, 0.15);
  plate(staff, 0.32, 7.42, 0.08, 1.19, 1.74, 1.23, 1, -0.27, -0.22, -0.31);
  plate(staff, -0.51, 7.49, 0.09, 0.82, 1.84, 1.18, 1, 0.14, 0.19, 0.40);
  plate(staff, -0.07, 7.42, 0.53, 0.51, 0.86, 0.32, 4, 0.05, 0.1, -0.15, 0.88);
  plate(staff, -0.07, 7.42, -0.54, 0.51, 0.86, 0.32, 4, -0.05, -0.1, 0.15, 0.88);

  for (const [parent, geometries] of shapes) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), stone);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    for (const geo of geometries) geo.dispose();
  }
  return { hips, spine, head, limbs, staff, glow, flash };
}

function makeWarning(air, scene) {
  const uniforms = { ...air.uniforms, gWarn: { value: new THREE.Vector4() } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: AIR + /* glsl */ `
      uniform vec4 gWarn; varying vec2 vMark; varying vec3 vMarkWorld;
      void main() {
        vMark = position.xz;
        vMarkWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vMarkWorld.y = max(gWarn.y, texture2D(tHeight, (vMarkWorld.xz - uMap.xy) * uMap.z).r) + 0.12;
        gl_Position = projectionMatrix * viewMatrix * vec4(vMarkWorld, 1.0);
      }
    `,
    fragmentShader: AIR + /* glsl */ `
      uniform vec4 gWarn; varying vec2 vMark; varying vec3 vMarkWorld;
      float line(float d, float w) { return 1.0 - smoothstep(w * 0.48, w, abs(d)); }
      void main() {
        float r = length(vMark), a = atan(vMark.x, vMark.y + 1e-5);
        float kind = gWarn.x, q = gWarn.z, strength = gWarn.w;
        float noise = aNoise(vMark * 14.0);
        float amount;
        if (kind < 0.5) {
          float ring = line(r - 0.91, 0.069), closing = line(r - mix(0.92, 0.21, q), 0.053);
          float run = line(abs(a) - 0.785, 0.065) + line(abs(a) - 2.355, 0.065);
          amount = ring + closing * 0.63 + run * smoothstep(0.54, 0.79, r) * (1.0 - smoothstep(0.88, 0.95, r));
          amount += (1.0 - smoothstep(0.72, 0.98, r)) * (0.15 + 0.11 * noise);
        } else if (kind < 1.5) {
          float gate = 1.0 - smoothstep(1.15, 1.20, abs(a));
          float band = smoothstep(0.27, 0.38, r) * (1.0 - smoothstep(0.96, 1.0, r));
          float edge = line(r - 0.96, 0.028) * gate + line(abs(a) - 1.16, 0.032) * band;
          float bar = line(a - mix(-1.16, 1.16, q), 0.064) * band;
          float ridges = pow(0.5 + 0.5 * sin(a * 27.0 - r * 13.0), 7.0);
          amount = edge + 0.9 * bar + band * gate * (0.12 + 0.24 * ridges);
        } else if (kind < 2.5) {
          float spokes = pow(0.5 + 0.5 * sin(7.0 * a + r * 13.0), 12.0) * (1.0 - smoothstep(0.93, 1.0, r));
          amount = line(r - 0.96, 0.028) + line(r - mix(0.88, 0.15, q), 0.032) * 0.7;
          amount += (0.13 + spokes * (0.28 + 0.40 * noise)) * (1.0 - smoothstep(0.93, 1.0, r));
        } else {
          amount = line(r - q, 0.050) + line(r - q + 0.085, 0.035) * 0.50;
        }
        vec3 hot = mix(vec3(0.95, 0.17, 0.026), vec3(2.45, 1.11, 0.27), clamp(amount + q * 0.24, 0.0, 1.0));
        gl_FragColor = vec4(air(hot, vMarkWorld), clamp(amount * strength, 0.0, 0.95));
      }
    `,
  });
  const geo = new THREE.PlaneGeometry(2, 2, 24, 24).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Colossus ground warning';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 24;
  scene.add(mesh);
  return { mesh, value: uniforms.gWarn.value };
}

export function createGiant({ air, world, ruin, fx, scene, walker, ward, heard }) {
  const [homeX, homeZ] = SITES.arena ?? [38, -5];
  const root = new THREE.Group();
  root.name = 'Stone Colossus';
  scene.add(root);
  const { hips, spine, head, limbs, staff, glow, flash } = makeFigure(air, root);
  const warning = makeWarning(air, scene);
  const base = V(), centre = V(), target = V();
  const grip = V(), tip = V(), restGrip = V(), restTip = V(), woundGrip = V(), woundTip = V();
  const fromGrip = V(), toGrip = V(), fromTip = V(), toTip = V(), trackA = V(), trackB = V();
  const hand = V(), axis = V(), jointA = V(), jointB = V(), jointC = V(), q = new THREE.Quaternion();
  const poseA = V(), poseB = V(), poseTurn = new THREE.Quaternion(), poseBlend = new THREE.Quaternion(), identity = new THREE.Quaternion();
  const player = V(), push = V(), trace = V(), contact = V(), tmp = V(), scaled = V();
  const floor = (x, z) => Math.max(world.water ?? -Infinity, world.ground(x, z));
  const ratio = (value, duration) => clamp(value / duration, 0, 1);
  const turn = (angle, goal, speed) => angle + clamp(Math.atan2(Math.sin(goal - angle), Math.cos(goal - angle)), -speed, speed);
  let s;

  function place(out, x, y, z) {
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
    return out.set(base.x + x * cs + z * sn, base.y + y, base.z - x * sn + z * cs);
  }
  function local(out, pos) {
    const x = pos.x - base.x, z = pos.z - base.z, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
    return out.set(x * cs - z * sn, pos.y - base.y, x * sn + z * cs);
  }
  function cue(what, point, extra) {
    heard?.('giant', { what, p: point.clone(), ...extra });
  }
  function pulse(power, seconds) {
    s.shake = Math.max(s.shake, power);
    s.stop = Math.max(s.stop, seconds);
  }
  function phase(next) {
    s.phase = next;
    s.t = 0;
  }

  function debris(p, power, flavour = 'stone', dx = 0, dz = 0) {
    if (!fx) return;
    const cold = flavour === 'blocked', dirt = flavour === 'earth';
    const hot = cold ? [0.56, 0.94, 1.4] : [1.42, 0.74, 0.29];
    const pale = cold ? [1.25, 1.6, 1.7] : [1.55, 1.20, 0.74];
    const dust = cold ? [0.48, 0.66, 0.72] : [0.49, 0.39, 0.28];
    const size = 0.62 + power * 0.69;
    fx.spawn({ kind: 6, x: p.x, y: p.y + 0.23, z: p.z, life: 0.19, size: [size * 1.8, size * 3.4], colour: pale, alpha: 0.84 });
    fx.spawn({ kind: 6, x: p.x, y: p.y + 0.46, z: p.z, life: 0.43, size: [size * 2.5, size * 4.8], colour: hot, alpha: 0.36 });
    for (let i = 0; i < 16 * power; i++) {
      const a = Math.random() * TAU, r = (3 + 10 * Math.random()) * size;
      fx.spawn({ kind: 1, x: p.x, y: p.y + 0.26, z: p.z, vx: Math.cos(a) * r + dx * 4,
        vy: (2 + 8 * Math.random()) * size, vz: Math.sin(a) * r + dz * 4, life: 0.26 + Math.random() * 0.74,
        size: [0.08 * size, 0.018], colour: i % 3 ? hot : pale, grav: -12, drag: 0.55 });
    }
    for (let i = 0; i < (dirt ? 18 : 7) * power; i++) {
      const a = i * 2.4, r = size * (1 + Math.random() * 4);
      fx.spawn({ kind: 2, x: p.x + Math.cos(a) * 0.68, y: p.y + 0.3, z: p.z + Math.sin(a) * 0.68,
        vx: Math.cos(a) * r + dx * 2, vy: 0.5 + 2.5 * Math.random(), vz: Math.sin(a) * r + dz * 2,
        life: 0.65 + Math.random() * 0.95, size: [0.56 * size, 3.4 * size], colour: dust, alpha: 0.47, drag: 1.4 });
    }
    if (cold) return;
    for (let i = 0; i < (dirt ? 15 : 5) * power; i++) {
      const a = i * 2.4, r = (1 + Math.random() * 7) * size;
      fx.spawn({ kind: 4, x: p.x, y: p.y + 0.24, z: p.z, vx: Math.cos(a) * r + dx * 3,
        vy: 3 + 7 * Math.random(), vz: Math.sin(a) * r + dz * 3, life: 0.59 + Math.random() * 0.64,
        size: [0.12 * size, 0.17 * size], colour: i % 2 ? [0.23, 0.17, 0.11] : [0.40, 0.31, 0.22],
        grav: -13, drag: 0.7, rot: a, spin: 8 - Math.random() * 16 });
    }
  }

  function resting(outGrip, outTip) {
    place(outGrip, 2.55, 4.78, 1.38);
    place(outTip, 4.6, 0, 7.15);
    outTip.y = Math.max(floor(outTip.x, outTip.z) + 0.45, base.y - 0.4);
  }

  function strikePose(kind, progress, outGrip, outTip) {
    if (kind === 'smash') {
      const p = progress ** 1.7;
      const y = target.y - base.y - 4.38, z = s.reach - 1.16;
      const length = Math.hypot(y, z, 0.52), end = Math.atan2(y, Math.hypot(z, 0.52));
      const angle = lerp(1.99, end, p), side = lerp(0.13, Math.atan2(-0.52, z), p);
      const x = lerp(0.22, 0.52, p), gy = lerp(7.15, 4.38, p), gz = lerp(0.18, 1.16, p);
      place(outGrip, x, gy, gz);
      place(outTip, x + Math.sin(side) * Math.cos(angle) * length, gy + Math.sin(angle) * length,
        gz + Math.cos(side) * Math.cos(angle) * length);
    } else if (kind === 'sweep') {
      const a = lerp(-SWEEP_ANGLE, SWEEP_ANGLE, ease(progress));
      const sn = Math.sin(a), cs = Math.cos(a);
      place(outGrip, 0.63 + sn * 2.05, 2.76 + 0.24 * cs, 0.43 + cs * 1.62);
      place(outTip, sn * SWEEP_RADIUS, 0, cs * SWEEP_RADIUS);
      outTip.y = Math.max(base.y + 1.15, floor(outTip.x, outTip.z) + 1.06);
    } else {
      const p = ease(progress / 0.25);
      place(outGrip, lerp(2.20, 2.80, p), lerp(6.42, 4.37, p), lerp(0.32, 1.25, p));
      place(outTip, lerp(4.05, 4.7, p), 0, lerp(3.4, 6.10, p));
      outTip.y = floor(outTip.x, outTip.z) + lerp(4.28, 0.49, p);
    }
  }

  function blendStaff(a, b, c, d, t) {
    poseA.copy(b).sub(a);
    poseB.copy(d).sub(c);
    const length = lerp(poseA.length(), poseB.length(), t);
    poseTurn.setFromUnitVectors(poseA.normalize(), poseB.normalize());
    poseBlend.slerpQuaternions(identity, poseTurn, t);
    grip.copy(a).lerp(c, t);
    tip.copy(grip).addScaledVector(poseA.applyQuaternion(poseBlend), length);
  }

  function bend(out, a, c, first, second, pole) {
    axis.copy(c).sub(a);
    const reach = Math.max(0.01, axis.length());
    axis.multiplyScalar(1 / reach);
    const d = clamp((reach * reach + first * first - second * second) / (2 * reach), 0, first);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    out.copy(a).addScaledVector(axis, d).addScaledVector(pole, Math.sqrt(first * first - d * d));
  }

  function bone(group, a, b, length) {
    group.position.copy(a);
    axis.copy(a).sub(b);
    group.scale.y = axis.length() / length;
    group.quaternion.setFromUnitVectors(UP, axis.normalize());
  }
  const pole = V();

  function sync() {
    const { kind, windup, strike, recover } = ATTACKS[s.attack];
    const sleeping = s.phase === 'sleep', waking = s.phase === 'wake', falling = s.phase === 'down';
    const winding = s.phase === 'windup', swinging = s.phase === 'strike', restingAfter = s.phase === 'recover';
    const rise = sleeping ? 0 : waking ? ease(s.t / 1.82) : 1;
    const wind = winding ? ease(s.t / windup) : swinging ? 1 : restingAfter ? 1 - ease(s.t / recover) : 0;
    const sweep = swinging ? ratio(s.t, strike) : restingAfter ? s.end : 0;
    const follow = (swinging ? ease(sweep) : restingAfter ? wind : 0);
    const hurt = s.flash * Math.sin(s.flash * 12);
    const fall = falling ? ease(s.t / 1.13) : 0;
    const gait = s.stride, moving = s.gait;
    const lean = kind === 'smash' ? lerp(-0.30, 0.43, follow) : kind === 'quake' ? lerp(-0.14, 0.51, follow) : 0.1 + 0.15 * follow;
    root.position.copy(base);
    root.rotation.y = s.yaw;
    hips.position.y = lerp(2.08, 4.42, rise) + 0.13 * Math.sin(gait * 2) * moving
      - wind * (kind === 'sweep' ? 1.04 : 0.51 * follow);
    hips.position.z = -0.40 * (1 - rise) + 0.17 * wind * follow;
    spine.rotation.set(lerp(0.64, 0.08 + wind * lean, rise) - s.recoil * 0.26 - hurt * 0.09,
      kind === 'sweep' ? wind * lerp(-0.67, 0.65, follow) : 0, -0.09 * s.recoil - fall * 0.07, 'YXZ');
    head.rotation.set(lerp(0.44, -0.12 + 0.27 * wind * follow, rise), 0, 0.09 * (1 - rise));
    const downFacing = hips.position.y - fall * 2.15;
    centre.copy(base).setY(base.y + downFacing + lerp(1.69, 0.78, fall));
    glow.value = falling ? 0.66 * (1 - fall) : rise * (0.31 + 0.35 * wind + 0.035 * Math.sin(s.age * 2.8));
    flash.value = s.flash * 1.4;

    resting(restGrip, restTip);
    grip.copy(restGrip);
    tip.copy(restTip);
    if (winding) {
      strikePose(kind, 0, woundGrip, woundTip);
      blendStaff(restGrip, restTip, woundGrip, woundTip, wind);
    } else if (restingAfter) {
      strikePose(kind, sweep, woundGrip, woundTip);
      blendStaff(woundGrip, woundTip, restGrip, restTip, 1 - wind);
    } else if (swinging) {
      strikePose(kind, sweep, grip, tip);
    }
    grip.y -= (1 - rise) * 2.01;
    grip.y += s.recoil * 0.39;
    tip.y += s.recoil * 1.08;
    local(grip, grip);
    local(tip, tip);
    staff.position.copy(grip);
    hand.copy(tip).sub(grip);
    staff.scale.y = hand.length() / 7.85;
    staff.quaternion.setFromUnitVectors(UP, hand.normalize());

    q.setFromEuler(spine.rotation);
    for (let i = 0; i < limbs.length; i++) {
      const side = i * 2 - 1, f = Math.sin(gait + i * Math.PI);
      const { upper, lower, palm, thigh, shin, foot } = limbs[i];
      jointA.set(side * 1.19, hips.position.y - 0.18, hips.position.z);
      jointC.set(side * 1.34, 0.53 + moving * Math.max(0, f) * 0.62 + (kind === 'quake' && i === 1 ? wind * (1 - follow) * 1.42 : 0),
        (1 - rise) * 0.65 + moving * Math.cos(gait + i * Math.PI) * 0.92);
      bend(jointB, jointA, jointC, 1.98, 1.93, pole.set(side * 0.12, 0, 1));
      bone(thigh, jointA, jointB, 1.98);
      bone(shin, jointB, jointC, 1.93);
      foot.position.copy(jointC);
      foot.rotation.y = side * 0.15;

      jointA.set(side * 2.13, 2.40, 0.09).applyQuaternion(q).add(spine.position).add(hips.position);
      if (side > 0) jointC.copy(grip);
      else {
        jointC.set(-2.49, hips.position.y - 0.78, 0.92 + moving * f * 0.57);
        if (winding || swinging || restingAfter) {
          hand.copy(tip).sub(grip).normalize().multiplyScalar(1.23).add(grip);
          jointC.lerp(hand, wind * (kind === 'quake' ? 0.48 : 1));
        }
      }
      bend(jointB, jointA, jointC, 2.05, 1.89, pole.set(side * 0.72, -0.65, -0.55));
      bone(upper, jointA, jointB, 2.05);
      bone(lower, jointB, jointC, 1.89);
      palm.position.copy(jointC);
      palm.quaternion.copy(lower.quaternion);
    }
    root.rotation.z = -fall * 1.31;
    root.position.y += fall * 0.37;
    warning.mesh.visible = winding || (swinging && kind === 'quake' && quakeProgress(s.t) > 0);
    if (warning.mesh.visible) {
      const smash = kind === 'smash', wave = swinging && kind === 'quake';
      const width = smash ? SMASH_RADIUS / 0.91 : kind === 'sweep' ? SWEEP_RADIUS / 0.96 : QUAKE_RADIUS / 0.96;
      const p = smash ? target : base;
      warning.mesh.position.set(p.x, 0, p.z);
      warning.mesh.rotation.y = s.yaw;
      warning.mesh.scale.set(width, 1, width);
      const charge = ratio(s.t, windup);
      warning.value.set(wave ? 3 : s.attack, world.water ?? -10000, wave ? 0.96 * quakeProgress(s.t) : charge,
        wave ? 1 - 0.6 * quakeProgress(s.t) : 0.57 + 0.39 * charge);
    }
  }

  function wake(point) {
    if (s.phase !== 'sleep') return;
    s.yaw = Math.atan2(point.x - base.x, point.z - base.z);
    phase('wake');
    debris(base, 0.72, 'earth');
    cue('wake', base);
    pulse(0.76, 0);
  }

  function clear() {
    s = { phase: 'sleep', t: 0, age: 0, health: HEALTH, yaw: -2.25, attack: 0, next: 0, reach: 8.5,
      end: 0, caught: false, waveGuard: false, stomped: false, wait: 0, stop: 0, shake: 0,
      flash: 0, hurt: 0, recoil: 0, gait: 0, stride: 0, kx: 0, kz: 0 };
    base.set(homeX, floor(homeX, homeZ), homeZ);
    target.copy(base);
    sync();
  }

  function damage(amount, point = centre) {
    if (!Number.isFinite(amount) || amount <= 0 || s.health <= 0) return false;
    const power = Math.min(1.25, 0.32 + amount / 20);
    wake(walker?.feet ?? point);
    s.health = Math.max(0, s.health - amount);
    s.flash = Math.max(s.flash, power * 0.48);
    debris(point, power);
    if (s.health === 0) {
      phase('down');
      pulse(1.65, 0.12);
      debris(base, 1.6, 'earth');
      cue('down', base);
    } else {
      if (amount >= 16 && (s.phase === 'windup' || s.phase === 'strike')) {
        const at = s.phase === 'strike' ? ratio(s.t, ATTACKS[s.attack].strike) : 0;
        s.end = at;
        s.recoil = Math.min(1, power);
        phase('recover');
        pulse(0.5 + 0.36 * power, 0.061);
      }
      cue('hit', point, { attack: 'armour', power });
    }
    sync();
    return true;
  }

  function hitSegment(a, b, radius, amount) {
    if (s.health <= 0 || !(amount > 0)) return false;
    const width = RADIUS + Math.max(0, radius), height = (s.phase === 'sleep' ? 4.0 : 5.2) + Math.max(0, radius);
    trace.set((a.x - centre.x) / width, (a.y - centre.y) / height, (a.z - centre.z) / width);
    scaled.set((b.x - a.x) / width, (b.y - a.y) / height, (b.z - a.z) / width);
    const t = clamp(-trace.dot(scaled) / (scaled.lengthSq() || 1), 0, 1);
    if (trace.addScaledVector(scaled, t).lengthSq() > 1) return false;
    return damage(amount, contact.copy(a).lerp(b, t));
  }

  function attack() {
    const a = ATTACKS[s.next];
    const feet = walker.feet, vx = walker.vel.x, vz = walker.vel.z;
    const dx = feet.x + vx * 0.11 - base.x, dz = feet.z + vz * 0.11 - base.z;
    s.yaw = Math.atan2(dx, dz);
    s.reach = clamp(Math.hypot(dx, dz), 6.25, 11.35);
    place(target, 0, 0, s.reach);
    target.y = floor(target.x, target.z) + 0.38;
    s.attack = s.next;
    s.next = (s.next + 1) % ATTACKS.length;
    s.end = 0;
    s.caught = s.waveGuard = s.stomped = false;
    phase('windup');
    cue('windup', base, { attack: a.kind });
  }

  function pushPlayer(point, kind, dx, dz) {
    s.caught = true;
    const magnitude = Math.hypot(dx, dz);
    const x = magnitude > 0.01 ? dx / magnitude : Math.sin(s.yaw);
    const z = magnitude > 0.01 ? dz / magnitude : Math.cos(s.yaw);
    const power = kind === 'smash' ? 11.5 : kind === 'sweep' ? 9.8 : 8.0;
    s.kx = x * power;
    s.kz = z * power;
    walker.grounded = false;
    walker.vel.y = Math.max(walker.vel.y, kind === 'quake' ? 4.4 : 3.6);
    walker.landed = Math.max(walker.landed, 0.83);
    walker.shove(x * 0.33, z * 0.33);
    s.hurt = 1;
    pulse(1.65, 0.065);
    debris(point, 0.52, 'stone', x, z);
    cue('hit', point, { attack: kind, player: true, power: 1 });
  }

  function blocked(hit, attack) {
    s.recoil = 1;
    pulse(1.38, 0.145);
    debris(hit.point, 1.35, 'blocked');
    cue('blocked', hit.point, { attack });
  }

  // 截到玩家前缘后才测屏障，避免玩家背后的墙替他挡下这一击。
  function cross(a, b, padding, info, canHitPlayer = true) {
    const feet = walker.feet;
    player.copy(feet).setY(feet.y + 0.87);
    trace.copy(b).sub(a);
    scaled.copy(player).sub(a);
    const length = trace.lengthSq(), t = clamp(scaled.dot(trace) / (length || 1), 0, 1);
    contact.copy(a).addScaledVector(trace, t);
    const d = contact.distanceToSquared(player), r = 0.78 + padding;
    const touches = canHitPlayer && !s.caught && d < r * r;
    if (touches) {
      const front = clamp(t - Math.sqrt((r * r - d) / Math.max(0.0001, length)), 0, 1);
      contact.copy(a).addScaledVector(trace, front);
    } else contact.copy(b);
    const hit = ward?.impact?.(a, contact, info.energy, padding);
    if (hit) {
      blocked(hit, info.kind);
      return true;
    }
    if (touches) pushPlayer(contact, info.kind, (b.x - a.x) * 0.78 + (feet.x - base.x) * 0.28, (b.z - a.z) * 0.78 + (feet.z - base.z) * 0.28);
    return false;
  }

  function alterGround(kind, point) {
    const x = point.x, z = point.z, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
    const smash = kind === 'smash', quake = kind === 'quake';
    const aboveWater = (px, pz) => world.ground(px, pz) > (world.water ?? -Infinity) + 0.06;
    const dig = world.digs !== false && aboveWater(x, z);
    if (dig && smash) {
      world.dig?.(x, z, 2.55, 1.34, { spread: 1.9, later: true });
      const line = [];
      for (let i = 0; i < 6; i++) {
        const dx = x + sn * i * 1.10 + cs * Math.sin(i * 1.46) * 0.38;
        const dz = z + cs * i * 1.10 - sn * Math.sin(i * 1.46) * 0.38;
        if (!aboveWater(dx, dz)) break;
        line.push([dx, dz]);
      }
      world.gash?.(line, 0.52, 0.61, { later: true });
    } else if (dig && quake) {
      world.dig?.(x, z, 1.65, 0.62, { spread: 1.65, rays: 0, later: true });
      for (let i = 0; i < 4; i++) {
        const a = s.yaw + i * TAU / 4, line = [];
        for (let d = 1.3; d < 7; d += 1.1) {
          const px = x + Math.sin(a + Math.sin(d) * 0.16) * d;
          const pz = z + Math.cos(a + Math.sin(d) * 0.16) * d;
          if (!aboveWater(px, pz)) break;
          line.push([px, pz]);
        }
        world.gash?.(line, 0.35, 0.38, { later: true });
      }
    }
    if (dig && (smash || quake)) world.tellDug?.(Infinity, 2, true);
    if (dig) ruin?.heave?.(x, z, smash ? 2.8 : quake ? 3.0 : 1.1, {
      sods: smash ? 11 : quake ? 9 : 2, clods: smash ? 22 : quake ? 18 : 4, power: smash ? 0.95 : quake ? 0.82 : 0.5,
    });
    ruin?.blast?.(tmp.copy(point).setY(point.y + (kind === 'sweep' ? 1.25 : 0.7)), smash ? 7.2 : quake ? 9.1 : 3.7,
      smash ? 2.1 : quake ? 1.47 : 1.18);
    world.mark?.(x, z, smash ? 3.5 : quake ? 3.2 : 1.6, 1, -0.85);
  }

  function sweepGround(t0, t1) {
    for (const at of [0.17, 0.49, 0.82]) {
      if (t0 >= at || t1 < at) continue;
      strikePose('sweep', at, fromGrip, fromTip);
      fromTip.y = floor(fromTip.x, fromTip.z) + 0.18;
      alterGround('sweep', fromTip);
      debris(fromTip, 0.62, 'earth', Math.cos(s.yaw), -Math.sin(s.yaw));
    }
  }

  function trackStaff(info, t0, t1) {
    if (info.kind === 'smash' && t1 < 0.55) return null;
    const pieces = Math.max(1, Math.ceil((t1 - t0) * 16));
    const parts = info.kind === 'smash' ? SMASH_TRACK : SWEEP_TRACK;
    for (let i = 0; i < pieces; i++) {
      const start = lerp(t0, t1, i / pieces), end = lerp(t0, t1, (i + 1) / pieces);
      strikePose(info.kind, start, fromGrip, fromTip);
      strikePose(info.kind, end, toGrip, toTip);
      if (info.kind === 'smash' && cross(toGrip, toTip, 0.50, info)) return end;
      for (const part of parts) {
        trackA.copy(fromGrip).lerp(fromTip, part);
        trackB.copy(toGrip).lerp(toTip, part);
        if (cross(trackA, trackB, part === 1 ? 0.69 : 0.60, info)) {
          if (info.kind === 'sweep') sweepGround(t0, start);
          return end;
        }
      }
    }
    if (info.kind === 'sweep') sweepGround(t0, t1);
    return null;
  }

  function quakeProgress(t) {
    return clamp((t - 0.18) / (ATTACKS[2].strike - 0.18), 0, 1);
  }

  function quake(info, before) {
    if (s.t < 0.18) return;
    if (!s.stomped) {
      s.stomped = true;
      const p = place(target, 1.34, 0, 0.15);
      p.y = floor(p.x, p.z);
      alterGround('quake', p);
      debris(p, 1.62, 'earth');
      pulse(1.32, 0.062);
      cue('hit', p, { attack: info.kind });
    }
    if (s.waveGuard || s.caught) return;
    const feet = walker.feet, dx = feet.x - base.x, dz = feet.z - base.z, far = Math.hypot(dx, dz);
    if (far > QUAKE_RADIUS || far + 0.35 < quakeProgress(before) * QUAKE_RADIUS) return;
    const limit = quakeProgress(s.t) * QUAKE_RADIUS;
    const lo = Math.min(far, quakeProgress(before) * QUAKE_RADIUS);
    const hi = Math.min(far, limit);
    if (hi <= lo && far > 0.01) return;
    const x = far > 0.01 ? dx / far : Math.sin(s.yaw), z = far > 0.01 ? dz / far : Math.cos(s.yaw);
    trackA.set(base.x + x * lo, 0, base.z + z * lo);
    trackB.set(base.x + x * hi, 0, base.z + z * hi);
    trackA.y = floor(trackA.x, trackA.z) + 0.54;
    trackB.y = floor(trackB.x, trackB.z) + 0.54;
    s.waveGuard = cross(trackA, trackB, 0.32, info, limit >= far - 0.2 && feet.y - floor(feet.x, feet.z) < 0.86);
  }

  function finishAttack(info, end, parried) {
    s.end = end;
    if (!parried && info.kind === 'smash') {
      const feet = walker.feet, dx = feet.x - target.x, dz = feet.z - target.z;
      if (!s.caught && Math.hypot(dx, dz) < SMASH_RADIUS + 0.30 && Math.abs(feet.y - target.y) < 1.55) {
        trackA.copy(target).setY(target.y + 0.39);
        trackB.copy(feet).setY(feet.y + 0.76);
        cross(trackA, trackB, 0.25, info);
      }
      alterGround('smash', target);
      debris(target, 1.78, 'earth', Math.sin(s.yaw), Math.cos(s.yaw));
      cue('hit', target, { attack: info.kind });
      pulse(1.84, 0.084);
    } else if (!parried && info.kind === 'sweep') {
      cue('hit', toTip, { attack: info.kind, power: 0.67 });
      pulse(0.74, 0.034);
    }
    phase('recover');
  }

  function move(dt) {
    const feet = walker.feet, dx = feet.x - base.x, dz = feet.z - base.z, far = Math.hypot(dx, dz);
    const active = Math.hypot(feet.x - homeX, feet.z - homeZ) < LEASH + 14;
    if (far > 0.05) s.yaw = turn(s.yaw, Math.atan2(dx, dz), dt * 2.5);
    const info = ATTACKS[s.next];
    if (active && s.t >= s.wait && far <= info.range && feet.y - base.y < 5.4) {
      attack();
      return;
    }
    const tx = active ? feet.x : homeX, tz = active ? feet.z : homeZ;
    const need = active ? far > Math.min(info.range - 1.4, 8.2) : Math.hypot(base.x - homeX, base.z - homeZ) > 1.4;
    if (!need) return;
    const d = Math.hypot(tx - base.x, tz - base.z) || 1;
    let x = base.x + (tx - base.x) / d * dt * 3.05, z = base.z + (tz - base.z) / d * dt * 3.05;
    const leash = Math.hypot(x - homeX, z - homeZ);
    if (leash > LEASH) {
      x = homeX + (x - homeX) * LEASH / leash;
      z = homeZ + (z - homeZ) * LEASH / leash;
    }
    if (Math.hypot(x - base.x, z - base.z) < dt * 0.30) return;
    const before = Math.floor(s.stride / Math.PI);
    s.stride += dt * 4.35;
    s.gait = Math.min(1, s.gait + dt * 9);
    base.x = x;
    base.z = z;
    if (Math.floor(s.stride / Math.PI) !== before && far < 32) {
      place(tmp, before % 2 ? 1.26 : -1.26, 0, 0.88);
      tmp.y = floor(tmp.x, tmp.z);
      debris(tmp, 0.24, 'earth');
      cue('step', tmp);
      pulse(0.29, 0);
    }
  }

  function update(dt, realDt = dt, canAct = true) {
    if (dt <= 0 || !canAct || !walker) {
      sync();
      return;
    }
    if (s.phase === 'sleep') {
      if (Math.hypot(walker.feet.x - base.x, walker.feet.z - base.z) < WAKE_RANGE) wake(walker.feet);
      else { sync(); return; }
    }
    s.stop = Math.max(0, s.stop - realDt);
    s.shake *= Math.exp(-realDt * 5.5);
    s.hurt *= Math.exp(-realDt * 6);
    s.recoil *= Math.exp(-dt * 7);
    s.flash *= Math.exp(-dt * 8);
    s.gait = Math.max(0, s.gait - dt * 4);
    s.age += dt;
    const before = s.t;
    s.t += dt;
    const info = ATTACKS[s.attack];
    if (Math.abs(s.kx) + Math.abs(s.kz) > 0.025) {
      const drop = Math.exp(-dt * 5.0);
      walker.shove(s.kx * (1 - drop) / 5, s.kz * (1 - drop) / 5);
      s.kx *= drop;
      s.kz *= drop;
    }
    const ground = floor(base.x, base.z);
    base.y += (ground - base.y) * (1 - Math.exp(-dt * 10));
    if (s.phase === 'wake' && s.t >= 1.82) {
      s.wait = 0.28;
      phase('idle');
    } else if (s.phase === 'idle') {
      move(dt);
    } else if (s.phase === 'windup' && s.t >= info.windup) {
      phase('strike');
    } else if (s.phase === 'strike') {
      const p = ratio(s.t, info.strike);
      if (info.kind === 'quake') {
        quake(info, before);
        if (p >= 1) finishAttack(info, 1, false);
      } else {
        const blockAt = trackStaff(info, ratio(before, info.strike), p);
        if (blockAt !== null || p >= 1) finishAttack(info, blockAt ?? 1, blockAt !== null);
      }
    } else if (s.phase === 'recover' && s.t >= info.recover) {
      s.wait = 0.38;
      phase('idle');
    } else if (s.phase === 'down' && before < 0.72 && s.t >= 0.72) {
      place(tmp, 3, 0, 0);
      tmp.y = floor(tmp.x, tmp.z);
      debris(tmp, 1.52, 'earth');
      ruin?.heave?.(tmp.x, tmp.z, 2.6, { sods: 8, clods: 13, power: 0.7 });
      pulse(1.5, 0.074);
    } else if (s.phase === 'down' && s.t >= 8) {
      clear();
    }
    sync();
  }

  function nearby() {
    if (!walker) return 0;
    return 1 - clamp((Math.hypot(walker.feet.x - base.x, walker.feet.z - base.z) - 8) / 28, 0, 1);
  }

  clear();
  return {
    base, centre, radius: RADIUS,
    get phase() { return s.phase; },
    get health() { return s.health; },
    get shake() { return s.shake * nearby(); },
    get fov() { return Math.max(6.2 * s.hurt, 2.2 * s.shake) * nearby(); },
    get pace() { return lerp(0.09, 1, (1 - Math.min(1, s.stop / 0.09)) ** 2); },
    update, clear, damage, hitSegment,
    memory() { return { ...s, base: base.toArray(), target: target.toArray() }; },
    restore(snapshot) {
      if (!snapshot) return;
      const { base: feet, target: aim, ...state } = snapshot;
      s = state;
      base.fromArray(feet);
      target.fromArray(aim);
      sync();
    },
  };
}
