import * as THREE from 'three';
import { arcaneLight, arcaneRibbon, ease, seedOf, TAU, unit } from './arcane-vfx.js';

const CHARGE_TIME = 1.15, OPEN_TIME = 0.52, CLOSE_TIME = 0.74;
const WAVE = 0.105, TRACE = 0.92;
const RED = [2.45, 0.047, 0.085], HEAT = [3.2, 0.48, 0.28], HOT = [3.5, 1.4, 1.03];

function buildShrine(scene) {
  const group = new THREE.Group();
  group.name = 'Malevolent Shrine';
  scene.add(group);
  const uniforms = { uAge: { value: 0 }, uPower: { value: 0 } };
  const stone = (tone, gleam) => new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...uniforms, uStone: { value: new THREE.Color(tone) }, uGleam: { value: gleam } },
    vertexShader: /* glsl */ `
      varying vec3 vP, vN;
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        vP = p.xyz;
        vN = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uStone; uniform float uAge, uPower, uGleam;
      varying vec3 vP, vN;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float lit = 0.28 + 0.72 * max(0.0, dot(n, normalize(vec3(-0.38, 0.83, 0.4))));
        float vein = sin(vP.x * 3.1 + vP.z * 1.9 + vP.y * 2.2 + sin(vP.z * 3.4 + vP.y * 1.7) * 0.9);
        float seams = 1.0 - smoothstep(0.012, 0.08, abs(vein));
        float heat = pow(0.5 + 0.5 * sin(vP.y * 1.1 - vP.x * 0.72 + uAge * 3.1), 4.0);
        vec3 c = uStone * lit * (0.7 + 0.3 * sin(vP.y * 4.5 + vP.z * 6.4) * sin(vP.x * 7.1 - vP.z));
        c += vec3(0.72, 0.053, 0.07) * (seams * heat * 0.63 + uGleam * (0.38 + 0.62 * heat)) * uPower;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const rock = stone('#352632', 0), black = stone('#201b25', 0), edge = stone('#642333', 0.4), ember = stone('#c43749', 1);
  const cube = new THREE.BoxGeometry(1, 1, 1), tile = new THREE.CylinderGeometry(1, 1, 1, 6);
  const batches = new Map(), matrix = new THREE.Object3D();
  function place(geometry, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    const key = `${geometry.id}/${material.id}`;
    if (!batches.has(key)) batches.set(key, { geometry, material, parts: [] });
    matrix.position.set(x, y, z);
    matrix.scale.set(sx, sy, sz);
    matrix.rotation.set(rx, ry, rz);
    matrix.updateMatrix();
    batches.get(key).parts.push(matrix.matrix.clone());
  }
  const box = (material, ...shape) => place(cube, material, ...shape);
  box(black, 0, 0.27, 0, 13.4, 0.54, 10.5);
  box(rock, 0, 0.68, 0, 12.6, 0.42, 9.8);
  box(edge, 0, 0.91, 0, 12.8, 0.13, 10);
  box(black, 0, 1.14, 0, 11.5, 0.37, 8.9);
  box(rock, 0, 1.36, 0, 11.7, 0.13, 9.1);
  for (let i = 0; i < 5; i++) {
    const h = 0.24 * (i + 1), z = 7.2 - i * 0.55;
    box(i % 2 ? black : rock, 0, h * 0.5, z, 4.9 - i * 0.23, h, 1.05);
    box(edge, 0, h, z + 0.49, 4.85 - i * 0.23, 0.06, 0.07);
  }
  for (const x of [-4.95, -2.7, 2.7, 4.95]) {
    for (const z of [-3.5, 3.35]) {
      box(rock, x, 1.58, z, 0.92, 0.36, 0.92);
      box(black, x, 3.54, z, 0.57, 3.9, 0.63);
      box(edge, x, 5.27, z, 0.7, 0.15, 0.74);
      box(ember, x, 3.52, z + 0.32, 0.04, 2.68, 0.035);
      box(rock, x, 5.6, z, 0.95, 0.32, 0.9, 0, Math.PI * 0.25);
    }
  }
  box(black, 0, 3.44, -3.45, 9.36, 4, 0.45);
  box(black, 0, 5.73, 0, 11.25, 0.55, 8);
  box(edge, 0, 5.84, 3.96, 11.1, 0.12, 0.13);
  box(rock, 0, 3.08, 1.82, 2.65, 3.2, 0.32);
  box(black, 0, 3.09, 2.03, 2.15, 2.47, 0.25);
  box(edge, 0, 4.88, 2.1, 3.04, 0.33, 0.55);
  for (const i of [-1, 1]) {
    box(ember, i * 0.81, 3.12, 2.17, 0.09, 1.85, 0.065, 0, 0, i * 0.33);
    box(edge, i * 1.58, 2.95, 2.13, 0.18, 2.98, 0.4, 0, 0, i * 0.035);
    box(rock, i * 2.04, 1.68, 3.23, 0.56, 0.54, 0.62);
    box(ember, i * 2.04, 2.07, 3.23, 0.14, 0.28, 0.14, 0, Math.PI * 0.25);
  }

  function roof(y, halfX, halfZ, rise) {
    const at = (u, v, sign) => new THREE.Vector3(
      u * halfX * (1 - 0.4 * v), y + rise * v ** 1.45 + u ** 6 * (1 - v) ** 2 * 0.98,
      sign * halfZ * (1 - v),
    );
    const positions = [], indices = [], count = 26, rows = 8;
    const append = (a, b, c, d) => {
      const offset = positions.length / 3;
      for (const p of [a, b, c, d]) positions.push(p.x, p.y, p.z);
      indices.push(offset, offset + 1, offset + 2, offset + 1, offset + 3, offset + 2);
    };
    const bar = (a, b, size, material) => {
      const d = b.clone().sub(a), p = a.clone().lerp(b, 0.5);
      const key = `${tile.id}/${material.id}`;
      if (!batches.has(key)) batches.set(key, { geometry: tile, material, parts: [] });
      matrix.position.copy(p);
      matrix.scale.set(size, d.length() + 0.055, size);
      matrix.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      matrix.updateMatrix();
      batches.get(key).parts.push(matrix.matrix.clone());
    };
    for (const sign of [1, -1]) {
      for (let i = 0; i < count; i++) {
        const u = 2 * i / count - 1, next = 2 * (i + 1) / count - 1;
        for (let j = 0; j < rows; j++) {
          const v = j / rows, far = (j + 1) / rows;
          append(at(u, v, sign), at(next, v, sign), at(u, far, sign), at(next, far, sign));
          const a = at(u, v, sign), b = at(u, far, sign);
          a.y += 0.063; b.y += 0.063;
          bar(a, b, j === 0 ? 0.1 : 0.072, i % 6 === 0 ? edge : black);
        }
        bar(at(u, 0, sign), at(next, 0, sign), 0.15, edge);
      }
      for (const u of [-1, 1]) {
        for (let j = 0; j < rows; j++) {
          const a = at(u, j / rows, sign), b = at(u, (j + 1) / rows, sign);
          const inner = a.clone().setZ(0), innerB = b.clone().setZ(0);
          inner.y = innerB.y = y - 0.24;
          append(a, inner, b, innerB);
          bar(a, b, 0.14, edge);
        }
      }
    }
    const cover = new THREE.BufferGeometry();
    cover.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    cover.setIndex(indices);
    cover.computeVertexNormals();
    group.add(new THREE.Mesh(cover, rock));
    box(edge, 0, y + rise + 0.12, 0, halfX * 1.27, 0.27, 0.37);
    for (const i of [-1, 1]) {
      const x = i * halfX * 0.63;
      bar(new THREE.Vector3(x, y + rise + 0.12, 0), new THREE.Vector3(x + i * 0.61, y + rise + 0.82, 0), 0.19, black);
      bar(new THREE.Vector3(x + i * 0.42, y + rise + 0.58, 0), new THREE.Vector3(x + i * 0.38, y + rise + 1.05, 0), 0.13, edge);
    }
  }
  roof(6.14, 7.4, 4.8, 2.37);
  box(black, 0, 8.37, 0, 5.6, 0.63, 3.5);
  box(edge, 0, 8.64, 1.8, 5.4, 0.13, 0.12);
  roof(8.67, 4.72, 2.84, 1.88);

  const flagGeo = new THREE.PlaneGeometry(1.18, 2.86, 10, 16).translate(0, -1.43, 0);
  for (const x of [-6.25, -4.44, 4.44, 6.25]) {
    const z = Math.abs(x) > 5 ? 4.62 : 5.03, y = Math.abs(x) > 5 ? 5.33 : 4.72;
    box(black, x, (y + 1.1) * 0.5, z, 0.13, y - 1.1, 0.13);
    box(edge, x, y, z, 1.43, 0.09, 0.13);
    const flag = new THREE.Mesh(flagGeo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...uniforms, uSeed: { value: x * 0.67 } },
      vertexShader: /* glsl */ `
        uniform float uAge, uSeed; varying vec2 vUv;
        void main() {
          vUv = uv; vec3 p = position;
          p.z += (1.0 - uv.y) * (sin(uv.x * 6.0 + uv.y * 4.0 + uAge * 5.0 + uSeed) * 0.32
            + sin(uAge * 2.6 + uSeed) * 0.2);
          p.x += pow(1.0 - uv.y, 2.0) * 0.17 * sin(uAge * 3.7 + uSeed);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAge, uPower; varying vec2 vUv;
        void main() {
          vec2 p = vec2((vUv.x - 0.5) * 2.0, (vUv.y - 0.58) * 3.8);
          if (vUv.y < 0.16 * (1.0 - abs(p.x))) discard;
          float ring = 1.0 - smoothstep(0.035, 0.075, abs(length(p) - 0.43));
          float slit = 1.0 - smoothstep(0.029, 0.079, abs(p.x + p.y * 0.55));
          slit *= 1.0 - smoothstep(0.52, 0.69, abs(p.y));
          float trim = 1.0 - smoothstep(0.02, 0.06, abs(abs(p.x) - 0.85));
          vec3 c = mix(vec3(0.18, 0.011, 0.033), vec3(1.02, 0.12, 0.14),
            max(0.42 * trim, max(ring, slit)) * (0.63 + 0.37 * uPower));
          gl_FragColor = vec4(c * (0.81 + 0.19 * sin(vUv.x * 9.0 + uAge * 4.0)), 1.0);
        }`,
    }));
    flag.position.set(x, y - 0.02, z + 0.06);
    group.add(flag);
  }
  for (const { geometry, material, parts } of batches.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    for (let i = 0; i < parts.length; i++) mesh.setMatrixAt(i, parts[i]);
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  return { group, uniforms };
}

function makeBoundary(scene, world) {
  const geometry = new THREE.BufferGeometry(), sides = 96, levels = 3;
  const coords = new Float32Array((sides + 1) * levels * 3);
  const uv = [], indices = [];
  const position = new THREE.BufferAttribute(coords, 3).setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i <= sides; i++) {
    for (const v of [0, 0.13, 1]) uv.push(i / sides, v);
    if (i === sides) continue;
    for (let j = 0; j < levels - 1; j++) {
      const a = i * levels + j, b = a + levels;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const uniforms = { uAge: { value: 0 }, uPower: { value: 0 } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAge, uPower; varying vec2 vUv;
      void main() {
        float a = vUv.x * 6.2831853, y = vUv.y;
        float wisps = sin(a * 29.0 + y * 7.0 - uAge * 1.6) * sin(a * 53.0 - y * 20.0 + uAge * 2.1);
        float spikes = pow(0.5 + 0.5 * cos(a * 17.0 - uAge * 0.93), 9.0);
        float brim = 0.24 + wisps * 0.11 + spikes * 0.48;
        float mass = (1.0 - smoothstep(0.0, max(0.08, brim), y)) * (0.26 + spikes * 0.31);
        float hem = exp(-pow((y - 0.031) / 0.014, 2.0));
        float wire = exp(-pow((y - 0.075 - 0.019 * sin(a * 14.0 + uAge * 2.2)) / 0.009, 2.0));
        float veins = pow(0.5 + 0.5 * sin(a * 46.0 - y * 31.0 + wisps * 3.0), 16.0) * mass;
        vec3 pigment = mix(vec3(0.018, 0.001, 0.012), vec3(1.42, 0.042, 0.10), min(1.0, hem + 0.42 * wire + veins));
        gl_FragColor = vec4(pigment, max(mass, min(1.0, hem + 0.48 * wire)) * uPower);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  scene.add(mesh);
  let lastX = NaN, lastZ = NaN, lastR = NaN, lastGround;
  return {
    draw(p, radius, age, power) {
      mesh.visible = radius > 0.06 && power > 0.002;
      if (!mesh.visible) return;
      uniforms.uAge.value = age;
      uniforms.uPower.value = power;
      if (radius === lastR && p.x === lastX && p.z === lastZ && lastGround === world.bared) return;
      lastR = radius; lastX = p.x; lastZ = p.z; lastGround = world.bared;
      const height = 3.2 + radius * 0.23;
      for (let i = 0; i <= sides; i++) {
        const a = i * TAU / sides, x = p.x + Math.cos(a) * radius, z = p.z + Math.sin(a) * radius;
        const y = Math.max(world.ground(x, z), world.water ?? -Infinity) + 0.065;
        const at = i * levels;
        position.setXYZ(at, x, y, z);
        position.setXYZ(at + 1, x, y + height * 0.13, z);
        position.setXYZ(at + 2, x, y + height, z);
      }
      position.needsUpdate = true;
    },
  };
}

export function createShrine({ world, ruin, fx, scene, giant, ward, heard }) {
  const shrine = buildShrine(scene), boundary = makeBoundary(scene, world);
  const centre = new THREE.Vector3(), base = new THREE.Vector3(), target = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), bow = new THREE.Vector3(), hit = new THREE.Vector3();
  const direction = new THREE.Vector3(), from = new THREE.Vector3();
  const light = arcaneLight(RED), push = { x: 0, y: -999, z: 0, r: 1, power: 0 };
  const strokes = Array.from({ length: 12 }, () => ({
    a: new THREE.Vector3(), b: new THREE.Vector3(), bow: new THREE.Vector3(),
    birth: -Infinity, width: 0, seed: 0, edge: arcaneRibbon(scene, HOT, HEAT, true),
  }));
  const seen = new Set();
  let phase = 'idle', lastDown = false, power = 0, held = 0, age = 0, t = 0, facing = 0;
  let wave = 0, nextWave = 0, closeFrom = 0, blip = 0, radius = 0, strike = 0;

  function note(what, p = centre) {
    heard?.('shrine', { what, p: p.clone(), power });
  }

  function locate(feet, dir) {
    centre.copy(feet);
    centre.y = Math.max(world.ground(feet.x, feet.z), world.water ?? -Infinity);
    if (Math.hypot(dir.x, dir.z) > 0.001) facing = Math.atan2(dir.x, dir.z);
    base.set(feet.x - 10.5 * Math.sin(facing), 0, feet.z - 10.5 * Math.cos(facing));
    base.y = Math.max(world.ground(base.x, base.z), world.water ?? -Infinity);
  }

  function currentRadius() {
    const full = 23 + 25 * power;
    if (phase === 'charge') return 0.55 + 3.8 * power;
    if (phase === 'open') return full * (0.08 + 0.92 * ease(t / OPEN_TIME));
    if (phase === 'closing') return closeFrom * (1 - ease(t / CLOSE_TIME));
    return 0;
  }

  function chooseTarget() {
    const boss = giant?.centre ?? giant?.position;
    if (wave % 3 !== 1 && boss?.isVector3 && (giant.health ?? 1) > 0 &&
      Math.hypot(boss.x - centre.x, boss.z - centre.z) < radius - 1) return target.copy(boss);
    let score = -Infinity;
    const tryAt = (x, y, z, value) => {
      const d = Math.hypot(x - centre.x, z - centre.z);
      if (d > radius - 1.4 || d < 3.2) return;
      const rank = value - d / radius * 0.5;
      if (rank <= score) return;
      score = rank;
      target.set(x, y, z);
    };
    const positions = ruin?.memory?.pos;
    if (positions && wave % 4 !== 2) {
      const count = Math.floor(positions.length / 3), step = Math.max(1, Math.floor(count / 92));
      for (let i = wave * 17 % step; i < count; i += step) {
        // 物理快照为 (x, -z, y)，斩线使用 Three 的世界坐标。
        const k = i * 3, x = positions[k], y = positions[k + 2], z = -positions[k + 1];
        if (y < centre.y - 12 || y > centre.y + 24) continue;
        tryAt(x, y, z, 1.5 + seedOf(i + wave * 67));
      }
    }
    const trees = world.trees ?? [];
    for (let i = 1; i < trees.length; i++) {
      const tree = trees[i];
      if (!tree || tree.gone || !tree.clumps?.length) continue;
      const y = Math.max(world.ground(tree.x, tree.z), world.water ?? -Infinity);
      tryAt(tree.x, y + Math.max(0.38, tree.r * (0.3 + seedOf(i + wave) * 0.67)), tree.z, 0.9 + seedOf(i + wave * 41));
    }
    if (score > -Infinity) return target;
    const theta = facing + wave * 2.3999632, distance = radius * (0.18 + 0.63 * seedOf(wave + 109));
    const x = centre.x + Math.cos(theta) * distance, z = centre.z + Math.sin(theta) * distance;
    return target.set(x, Math.max(world.ground(x, z), world.water ?? -Infinity) + 0.48, z);
  }

  function rememberCut() {
    const slot = strokes[wave % strokes.length];
    slot.a.copy(a); slot.b.copy(b); slot.bow.copy(bow);
    slot.birth = age; slot.seed = wave * 7.3;
    slot.width = 0.25 + 0.31 * power + 0.14 * seedOf(wave + 18);
  }

  function cutGround() {
    const span = Math.hypot(b.x - a.x, b.z - a.z), samples = Math.max(2, Math.ceil(span / 2.6));
    for (let i = 1; i < samples; i++) {
      hit.copy(a).lerp(b, i / samples);
      const y = world.ground(hit.x, hit.z);
      if (y < (world.water ?? -Infinity) || Math.abs(y - hit.y) > 0.9) continue;
      world.mark?.(hit.x, hit.z, 0.44 + 0.36 * power, 0, 0.7);
      if ((i + wave) % 3 !== 0 || (world.grassAt?.(hit.x, hit.z) ?? 0) < 0.2) continue;
      fx?.spawn?.({
        kind: 4, x: hit.x, y: y + 0.1, z: hit.z,
        vx: direction.x * 8 + (Math.random() - 0.5) * 4, vy: 1.8 + Math.random() * 4, vz: direction.z * 8,
        life: 0.55 + Math.random() * 0.65, size: [0.06, 0.11], colour: [0.5, 0.27, 0.19], grav: -5,
      });
    }
  }

  function slash() {
    chooseTarget();
    const angle = wave * 2.3999632 + facing;
    const fromRoof = wave % 5 === 4;
    const pitch = fromRoof ? 0.87 : [-0.43, 0.06, 0.38, -0.13][wave % 4];
    direction.set(Math.cos(angle), pitch, Math.sin(angle)).normalize();
    const length = 8 + power * 11 + radius * 0.13;
    const x = target.x - centre.x, z = target.z - centre.z;
    const speed = direction.x ** 2 + direction.z ** 2;
    const dot = x * direction.x + z * direction.z;
    const reach = Math.max(0, radius - 0.35);
    const root = Math.sqrt(Math.max(0, dot * dot + speed * (reach * reach - x * x - z * z)));
    a.copy(target).addScaledVector(direction, Math.max(-length * 0.57, (-dot - root) / speed));
    b.copy(target).addScaledVector(direction, Math.min(length * 0.57, (-dot + root) / speed));
    const weight = 0.45 + 0.55 * power, thick = 0.62 + 0.62 * power;
    const wardHit = ward?.impact?.(a, b, 0.75 + 1.48 * power, thick * 0.29);
    const blocked = wardHit?.point && !wardHit.broken;
    if (blocked) {
      const cut = THREE.MathUtils.clamp(hit.copy(wardHit.point).sub(a).dot(direction), 0, a.distanceTo(b));
      b.copy(a).addScaledVector(direction, cut);
    }
    bow.set(-direction.z * 0.58, 0.53 + 0.15 * power, direction.x * 0.58)
      .multiplyScalar(Math.min(1, a.distanceTo(b) / 10) * (wave % 2 ? 1 : -1));
    rememberCut();
    if (blocked) b.addScaledVector(direction, -Math.min(thick, a.distanceTo(b)));
    seen.clear();
    const connected = a.distanceToSquared(b) > 0.0025;
    const n = connected ? ruin?.shear?.(a, b, thick, { power: weight * 1.49, limit: 9, seen }) ?? 0 : 0;
    if (connected) {
      const amount = (1.7 + 1.9 * power) * (wardHit?.broken ? 0.7 : 1);
      const boss = giant?.centre ?? giant?.position;
      const pastShield = blocked && boss?.isVector3 && hit.copy(boss).sub(wardHit.point).dot(direction) > 0;
      if (!pastShield) {
        if (giant?.hitSegment) giant.hitSegment(a, b, thick, amount);
        else if (boss?.isVector3 && giant?.damage) {
          const u = THREE.MathUtils.clamp(hit.copy(boss).sub(a).dot(direction), 0, a.distanceTo(b));
          hit.copy(a).addScaledVector(direction, u);
          if (hit.distanceToSquared(boss) <= (thick + (giant.radius ?? 1.5)) ** 2) giant.damage(amount, hit);
        }
      }
      cutGround();
    }
    const p = wardHit?.point ?? from.copy(a).lerp(b, 0.52);
    if (wave % 3 === 0 || wardHit?.point) note('slash', p);
    if (n > 0 || wardHit?.point) {
      for (let i = 0; i < Math.min(11, 3 + n); i++) {
        fx?.spawn?.({
          kind: 1, x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 21,
          vy: (Math.random() - 0.2) * 10, vz: (Math.random() - 0.5) * 21,
          life: 0.24 + Math.random() * 0.42, size: [0.05, 0.025], colour: HEAT, grav: -6,
        });
      }
    }
    strike = Math.max(strike, n > 0 ? 0.14 : 0.072);
    wave++;
  }

  function show() {
    radius = currentRadius();
    const open = phase === 'open' ? ease(t / OPEN_TIME) : 0;
    const collapse = phase === 'closing' ? ease(t / CLOSE_TIME) : 0;
    const rise = phase === 'charge' ? 0.29 + ease(power) * 0.45 : phase === 'open' ? 0.55 + 0.45 * open : 1 - collapse;
    shrine.group.visible = phase !== 'idle' && rise > 0.006;
    if (shrine.group.visible) {
      shrine.group.position.copy(base).setY(base.y - (1 - rise) * 2.35);
      shrine.group.scale.set(0.81 + rise * 0.19, 0.12 + rise * 0.88, 0.81 + rise * 0.19);
      shrine.group.rotation.y = facing;
      shrine.uniforms.uAge.value = age;
      shrine.uniforms.uPower.value = (0.65 + strike * 2.3) * rise;
    }
    boundary.draw(centre, radius, age, phase === 'charge' ? 0.42 * power : (1 - collapse) * (0.68 + strike * 1.35));
    for (const slot of strokes) {
      const elapsed = age - slot.birth, fade = unit(1 - elapsed / TRACE);
      const attack = unit(1 - elapsed / 0.24);
      slot.edge.draw(slot.a, slot.b, slot.bow, slot.width * (0.26 + 0.74 * attack), age,
        slot.seed, 0.17 * attack, phase !== 'idle' ? fade * (0.28 + 0.72 * attack) * (1 - collapse) : 0);
    }
    light.x = push.x = base.x; light.y = push.y = base.y + 4.8 * rise; light.z = push.z = base.z;
    light.r = 17 + radius * 0.54;
    light.power = phase === 'idle' ? 0 : rise * (0.75 + 0.36 * power + strike * 3.8);
    push.r = Math.max(2, radius);
    push.power = phase === 'idle' ? 0 : (open * 1.07 + strike * 2.6 + 0.37 * (1 - collapse)) * rise;
  }

  function reset() {
    phase = 'idle'; power = held = age = t = wave = nextWave = closeFrom = strike = 0;
    for (const slot of strokes) slot.birth = -Infinity;
  }

  function close() {
    closeFrom = currentRadius();
    phase = 'closing'; t = 0;
    note('end');
  }

  const api = {
    light, push, centre,
    get phase() { return phase; },
    get radius() { return radius; },
    get charge() { return phase === 'charge' ? power : 0; },
    get pace() { return blip > 0 ? 0.31 : phase === 'open' && t < OPEN_TIME ? 0.68 : 1; },
    get shake() { return strike * 0.9 + blip * 6.9; },
    get fov() { return phase === 'open' ? 4.2 * unit(t / OPEN_TIME) + blip * 57 : phase === 'closing' ? 4.2 * (1 - ease(t / CLOSE_TIME)) : -1.7 * power; },
    get dark() { return phase === 'charge' ? power * 0.26 : phase === 'open' ? (0.34 + power * 0.18) * ease(t / OPEN_TIME) : phase === 'closing' ? (0.34 + power * 0.18) * (1 - ease(t / CLOSE_TIME)) : 0; },
    get white() { return blip * 1.8; },
    hold(down, feet, dir) {
      const pressed = down && !lastDown, released = !down && lastDown;
      lastDown = down;
      if (pressed && phase === 'idle') {
        phase = 'charge'; held = t = age = 0; power = 0.18;
        locate(feet, dir);
        note('begin');
      } else if (pressed && phase === 'open') close();
      if (phase !== 'charge') return;
      locate(feet, dir);
      if (released) {
        phase = 'open'; t = 0; nextWave = 0.29;
        blip = 0.092;
        note('open');
      }
    },
    cancel() {
      lastDown = false;
      if (phase !== 'charge') return;
      note('end');
      reset();
      show();
    },
    clear() { reset(); lastDown = false; blip = 0; show(); },
    update(dt, realDt = dt) {
      blip = Math.max(0, blip - realDt);
      if (dt > 0 && phase !== 'idle') {
        age += dt; t += dt;
        strike = Math.max(0, strike - dt);
        if (phase === 'charge') {
          held += dt;
          power = 0.18 + 0.82 * ease(held / CHARGE_TIME);
        } else if (phase === 'open') {
          radius = currentRadius();
          if (t >= 4.9 + 3.5 * power) close();
          else if (t >= nextWave) {
            nextWave = Math.max(nextWave + WAVE, t + WAVE * 0.7);
            slash();
          }
        } else if (t >= CLOSE_TIME) reset();
      }
      show();
    },
    memory() {
      return { phase, lastDown, power, held, age, t, facing, wave, nextWave, closeFrom, blip, strike,
        centre: centre.toArray(), base: base.toArray(),
        cuts: strokes.flatMap((s, i) => age - s.birth < TRACE ?
          [[i, s.birth, s.width, s.seed, ...s.a, ...s.b, ...s.bow]] : []),
      };
    },
    restore(o) {
      ({ phase, lastDown, power, held, age, t, facing, wave, nextWave, closeFrom, blip, strike } = o);
      centre.fromArray(o.centre); base.fromArray(o.base);
      for (const slot of strokes) slot.birth = -Infinity;
      for (const c of o.cuts) {
        const slot = strokes[c[0]];
        slot.birth = c[1]; slot.width = c[2]; slot.seed = c[3];
        slot.a.fromArray(c, 4); slot.b.fromArray(c, 7); slot.bow.fromArray(c, 10);
      }
      show();
    },
  };
  api.clear();
  return api;
}
