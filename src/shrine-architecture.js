import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shadowed } from './air.js';
import { seedOf, TAU } from './arcane-vfx.js';
import { SIGIL } from './sigil.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0);

function surface(cols, rows, at, reverse = false) {
  const positions = [], indices = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const p = at(i / cols, j / rows);
      positions.push(p.x, p.y, p.z);
      if (i === cols || j === rows) continue;
      const a = i + (cols + 1) * j, b = a + cols + 1;
      if (reverse) indices.push(a, a + 1, b, a + 1, b + 1, b);
      else indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function chamfer() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.37, -0.37);
  shape.lineTo(0.37, -0.37);
  shape.lineTo(0.37, 0.37);
  shape.lineTo(-0.37, 0.37);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.74, bevelThickness: 0.13, bevelSize: 0.13, bevelSegments: 1, steps: 1,
  }).translate(0, 0, -0.37);
}

function profile(points, sides = 12) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);
}

function lanternSeal(atlas, uniforms, x, y, z, radius, horizontal) {
  const geometry = horizontal ? new THREE.RingGeometry(0.72, 1, 96) : new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    defines: horizontal ? { SHRINE_ANNULUS: 1 } : {},
    uniforms: { ...uniforms, tRunes: { value: atlas }, uTurn: { value: horizontal ? -0.5 : 0.38 } },
    vertexShader: /* glsl */ `
      varying vec2 vSeal;
      void main() {
        vSeal = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tRunes; uniform float uAge, uPower, uWritten, uTurn;
      varying vec2 vSeal;
      ${SIGIL}
      void main() {
        float r = length(vSeal);
        if (r > 1.0) discard;
        float aa = max(0.002, fwidth(r));
        #ifdef SHRINE_ANNULUS
          float a0 = fract(atan(vSeal.y, vSeal.x) / 6.2831853 + uAge * uTurn * 0.15 + 0.5);
          float mark = a0 * 24.0;
          float written = clamp(1.24 * uWritten, 0.0, 1.0);
          float gate = step(a0, written);
          float k = (sgLine(abs(r - 0.974), 0.008, aa) + sgLine(abs(r - 0.803), 0.004, aa)
            + sgGlyph(floor(mark) * 5.0 + 9.0, vec2(fract(mark) * 1.33 - 0.16, (r - 0.832) / 0.107)) * 0.67) * gate;
        #else
          float k = sigil(vSeal, 8.0, uAge * uTurn, uWritten, aa);
        #endif
        float wake = max(0.0, 1.0 - abs(r - 0.952) * 29.0) * 0.14 * clamp(uWritten * 3.0, 0.0, 1.0);
        float a = clamp(k + wake, 0.0, 1.0) * uPower;
        if (a < 0.008) discard;
        vec3 c = mix(vec3(0.42, 0.047, 0.076), vec3(1.82, 0.73, 0.47), clamp(k, 0.0, 1.0));
        gl_FragColor = vec4(c, a);
      }`,
  }));
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(radius);
  if (horizontal) mesh.rotation.x = -Math.PI * 0.5;
  return mesh;
}

export function buildShrine(scene, air, atlas) {
  const group = new THREE.Group();
  group.name = 'Malevolent Shrine';
  group.visible = false;
  scene.add(group);

  const uniforms = { uAge: { value: 0 }, uPower: { value: 0 }, uWritten: { value: 0 } };
  const foot = chamfer();
  const post = profile([[0, 0], [0.38, 0], [0.38, 0.08], [0.29, 0.12], [0.26, 0.24], [0.3, 0.76], [0.34, 0.9], [0.34, 0.97], [0, 0.97]]);
  const basin = profile([[0, 0], [0.78, 0], [0.9, 0.1], [0.67, 0.24], [0.83, 0.44], [1, 0.54], [0.97, 0.61], [0.82, 0.61], [0.7, 0.48], [0, 0.37]], 16);
  const eaveCap = profile([[0, 0], [0.8, 0], [1, 0.1], [1, 0.39], [0.77, 0.49], [0, 0.49]], 10);
  const pebble = new THREE.IcosahedronGeometry(1, 0);
  const rod = new THREE.CylinderGeometry(1, 1, 1, 7);
  const parts = new Map();
  const temp = new THREE.Object3D(), across = V(), middle = V();
  function add(kind, source, tone, transform = null) {
    const g = source.index ? source.toNonIndexed() : source.clone();
    g.deleteAttribute('uv');
    if (transform) g.applyMatrix4(transform);
    const shade = new Float32Array(g.attributes.position.count).fill(tone);
    g.setAttribute('aPigment', new THREE.BufferAttribute(shade, 1));
    if (!parts.has(kind)) parts.set(kind, []);
    parts.get(kind).push(g);
  }
  function put(kind, g, x, y, z, sx, sy, sz, tone = 1, turn = 0) {
    temp.position.set(x, y, z);
    temp.scale.set(sx, sy, sz);
    temp.rotation.set(0, turn, 0);
    temp.updateMatrix();
    add(kind, g, tone, temp.matrix);
  }
  function beam(kind, a, b, width, thickness, tone = 1, g = foot) {
    across.subVectors(b, a);
    temp.position.copy(middle.copy(a).lerp(b, 0.5));
    temp.scale.set(width, across.length() + 0.018, thickness);
    temp.quaternion.setFromUnitVectors(Y, across.normalize());
    temp.updateMatrix();
    add(kind, g, tone, temp.matrix);
  }
  function rail(kind, points, width, tone = 1) {
    const c = new THREE.CatmullRomCurve3(points);
    const g = new THREE.TubeGeometry(c, (points.length - 1) * 3, width, 6, false);
    add(kind, g, tone);
    g.dispose();
  }
  const stone = (x, y, z, w, h, d, tone = 1) => put('stone', foot, x, y, z, w, h, d, tone);

  for (let course = 0; course < 3; course++) {
    const x = 6.6 - course * 0.36, z = 4.65 - course * 0.24, y = course * 0.39 + 0.06;
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const w = x / 6, shift = (course % 2 - 0.5) * w * 0.36;
        stone(-x + w * (i + 0.5) + shift, y, sign * (z - 0.29), w - 0.036, 0.44, 1.25,
          0.83 + seedOf(i + course * 12 + sign) * 0.32);
      }
      for (let i = 0; i < 8; i++) {
        const d = (z - 0.72) / 4;
        stone(sign * (x - 0.62), y, (i - 3.5) * d, 1.14, 0.44, d - 0.026, 0.82 + seedOf(i + course * 8) * 0.32);
      }
    }
  }
  for (let i = 0; i < 10; i++) for (let j = 0; j < 7; j++) {
    stone((i - 4.5) * 1.19, 1.02, (j - 3) * 1.12, 1.16, 0.26, 1.09, 0.91 + seedOf(i * 7 + j) * 0.26);
  }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const h = 0.26 * (i + 1);
    stone((j - 1.5) * 1.15 + (i % 2 ? 0.09 : -0.09), h / 2 - 0.09, 6.57 - i * 0.62, 1.12, h + 0.18, 0.66,
      1.01 + seedOf(i * 4 + j + 90) * 0.28);
  }

  for (const x of [-5.12, -2.44, 2.44, 5.12]) for (const z of [-3.38, 3.34]) {
    stone(x, 1.25, z, 1.05, 0.31, 1.02, 1.12);
    put('stone', post, x, 1.37, z, 1.68, 0.48, 1.68, 1.04);
    put('lacquer', post, x, 1.68, z, 1.35, 3.96, 1.35);
    for (const y of [1.81, 2, 4.99, 5.22]) put('bronze', eaveCap, x, y, z, 0.425, 0.23, 0.425, 0.79);
    const arm = Math.sign(x);
    beam('lacquer', V(x, 5.25, z), V(x, 5.79, z * 1.29), 0.41, 0.39);
    beam('lacquer', V(x, 5.37, z), V(x + arm * 0.58, 5.78, z), 0.36, 0.47, 1.08);
    beam('bronze', V(x, 5.65, z), V(x, 5.65, z * 1.3), 0.46, 0.13, 0.88);
    beam('lacquer', V(x - 0.83, 5.88, z), V(x + 0.83, 5.88, z), 0.37, 0.52, 1.16);
    put('bronze', pebble, x, 5.84, z * 1.32, 0.15, 0.2, 0.13);
  }
  for (const z of [-3.43, 3.4]) for (const y of [5.16, 5.52, 5.96]) {
    beam('lacquer', V(-5.94, y, z), V(5.94, y, z), 0.42, 0.31, y > 5.9 ? 1.13 : 0.78);
  }
  for (const x of [-5.1, 5.1]) {
    beam('lacquer', V(x, 5.25, -3.68), V(x, 5.25, 3.68), 0.44, 0.3, 0.82);
    beam('lacquer', V(x, 5.97, -3.92), V(x, 5.97, 3.92), 0.45, 0.45, 1.13);
    for (let j = 0; j < 15; j++) {
      const z = (j - 7) * 0.43;
      put('lacquer', foot, x, 3.14, z, 0.19, 2.85, 0.4, 0.47 + seedOf(j) * 0.15);
    }
    beam('bronze', V(x * 1.008, 3.91, -3.34), V(x * 1.008, 3.91, 3.34), 0.2, 0.085, 0.76);
  }
  for (let i = -13; i <= 13; i++) {
    put('lacquer', foot, i * 0.365, 3.4, -3.42, 0.347, 3.91, 0.22, 0.44 + 0.19 * seedOf(i + 13));
  }

  for (const s of [-1, 1]) {
    const x = s * 3.64;
    for (let k = -4; k <= 4; k++) {
      beam('lacquer', V(x + k * 0.235, 1.74, 3.32), V(x + k * 0.235, 4.94, 3.32), 0.082, 0.16, 0.72);
    }
    for (const y of [1.89, 2.26, 3.93, 4.2, 4.78]) {
      beam('lacquer', V(x - 1.11, y, 3.39), V(x + 1.11, y, 3.39), 0.16, 0.16, 1.14);
    }
    for (const lean of [-1, 1]) beam('bronze', V(x - 0.88, 3.09 - lean * 0.66, 3.44),
      V(x + 0.88, 3.09 + lean * 0.66, 3.44), 0.043, 0.055, 0.73, rod);
    stone(s * 2.99, 1.21, 4.85, 0.91, 0.45, 0.89, 0.98);
    put('stone', post, s * 2.99, 1.42, 4.85, 0.97, 0.86, 0.97);
    put('bronze', basin, s * 2.99, 2.06, 4.85, 0.48, 0.64, 0.48);
    put('lantern', pebble, s * 2.99, 2.49, 4.85, 0.15, 0.22, 0.15);
    rail('bronze', [V(s * 2.07, 1.49, 3.3), V(s * 1.78, 3.86, 3.3), V(s * 1.3, 4.66, 3.3),
      V(s * 0.7, 5.03, 3.3), V(0, 5.28, 3.3)], 0.086, 0.92);
    rail('lacquer', [V(s * 2.23, 1.54, 3.12), V(s * 1.99, 3.91, 3.12), V(s * 1.44, 4.89, 3.12),
      V(s * 0.62, 5.23, 3.12), V(0, 5.45, 3.12)], 0.18, 1.18);
  }
  put('stone', basin, 0, 1.12, -1.3, 1.45, 1.67, 0.98, 0.9);
  put('bronze', basin, 0, 1.89, -1.3, 0.66, 0.58, 0.62, 1.05);
  put('lantern', pebble, 0, 2.37, -1.3, 0.18, 0.38, 0.18);

  function roof(y, hx, hz, ridge, rise, lift, bays) {
    const eaves = (u) => lift * Math.abs(u) ** 5;
    const pitch = (v) => rise * (0.34 * v + 0.66 * v ** 2.45);
    const front = (u, v, sign) => V(
      u * THREE.MathUtils.lerp(hx, ridge, v),
      y + pitch(v) + eaves(u) * (1 - v) ** 2,
      sign * hz * (1 - v),
    );
    const end = (u, v, sign) => V(
      sign * THREE.MathUtils.lerp(hx, ridge, v),
      y + pitch(v) + eaves(u) * (1 - v) ** 2,
      u * hz * (1 - v),
    );
    for (const sign of [-1, 1]) {
      for (const [panel, n, reverse] of [[front, bays, sign > 0], [end, Math.ceil(bays * 0.54), sign < 0]]) {
        const trim = [];
        for (let i = 0; i <= n; i++) trim.push(panel(2 * i / n - 1, 0, sign).add(V(0, -0.065, 0)));
        rail('lacquer', trim, 0.15, 1.22);
        rail('bronze', trim.map((p) => p.clone().add(V(0, -0.12, 0))), 0.044, 0.89);
        const deck = surface(n, 9, (u, v) => panel(2 * u - 1, v, sign).add(V(0, -0.13, 0)), !reverse);
        add('lacquer', deck, 0.65);
        deck.dispose();
        for (let i = 0; i < n; i++) {
          const x = 2 * (i + 0.5) / n - 1;
          const a = panel(x, 0, sign), b = panel(x, 0.26, sign);
          a.y -= 0.19; b.y -= 0.2;
          beam('lacquer', a, b, 0.18, 0.21, 1.05);
          put('bronze', pebble, a.x, a.y, a.z, 0.083, 0.097, 0.083, 0.87);
          for (let course = 0; course < 7; course++) {
            const g = surface(4, 2, (u, v) => {
              const t = Math.min(1, (course + 0.99 * v) / 7);
              const p = panel(2 * (i + u) / n - 1, t, sign);
              const rib = Math.sin(Math.PI * u) ** 6;
              p.y += 0.063 + 0.088 * rib * (1 - 0.65 * t ** 5) + 0.067 * (1 - v) ** 3;
              return p;
            }, reverse);
            add('tile', g, 0.78 + seedOf(i + course * n + sign * 13) * 0.44);
            g.dispose();
          }
        }
      }
      rail('bronze', Array.from({ length: 9 }, (_, i) => front(sign, i / 8, 1).add(V(0, 0.12, 0))), 0.085, 0.94);
      rail('bronze', Array.from({ length: 9 }, (_, i) => front(sign, i / 8, -1).add(V(0, 0.12, 0))), 0.085, 0.94);
      const tip = V(sign * ridge, y + rise + 0.17, 0);
      rail('lacquer', [tip, V(sign * (ridge + 0.23), tip.y + 0.1, 0),
        V(sign * (ridge + 0.53), tip.y + 0.39, 0), V(sign * (ridge + 0.57), tip.y + 0.81, 0)], 0.145);
      rail('bronze', [V(tip.x + sign * 0.12, tip.y + 0.12, 0), V(tip.x + sign * 0.51, tip.y + 0.54, 0),
        V(tip.x + sign * 0.43, tip.y + 0.87, 0)], 0.046, 1.24);
    }
    beam('lacquer', V(-ridge, y + rise + 0.15, 0), V(ridge, y + rise + 0.15, 0), 0.28, 0.27);
    beam('bronze', V(-ridge, y + rise + 0.29, 0), V(ridge, y + rise + 0.29, 0), 0.045, 0.1, 0.88, rod);
  }
  roof(6.21, 7.25, 4.91, 3.68, 2.31, 1.29, 30);
  for (const x of [-2.6, 2.6]) for (const z of [-1.61, 1.61]) {
    put('lacquer', post, x, 7.79, z, 0.98, 1.62, 0.98, 1.08);
  }
  for (const z of [-1.62, 1.62]) {
    for (let i = -8; i <= 8; i++) put('lacquer', foot, i * 0.308, 8.62, z, 0.285, 1.17, 0.17, 0.55 + seedOf(i) * 0.35);
    beam('bronze', V(-2.75, 8.92, z), V(2.75, 8.92, z), 0.15, 0.118, 0.85);
  }
  roof(9.11, 4.12, 2.71, 1.96, 1.53, 0.83, 20);
  put('bronze', post, 0, 10.74, 0, 0.94, 0.92, 0.94, 1.2);
  put('bronze', pebble, 0, 11.66, 0, 0.16, 0.34, 0.16, 1.19);

  const kinds = {
    stone: ['#474047', '#8e8274', 0], lacquer: ['#5b252c', '#9d5041', 1],
    tile: ['#322a36', '#746477', 2], bronze: ['#694a3a', '#bd935e', 3],
    lantern: ['#783134', '#f5a371', 4],
  };
  for (const [kind, meshes] of parts) {
    const [dark, light, mode] = kinds[kind];
    const material = shadowed(air, {
      side: THREE.DoubleSide, key: `shrine-${kind}`,
      vertexPars: 'attribute float aPigment; varying vec3 vRest, vWorld, vSurface; varying float vPigment;',
      vertex: /* glsl */ `
        #include <begin_vertex>
        vRest = position; vPigment = aPigment;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vSurface = normalize(mat3(modelMatrix) * normal);`,
      fragmentPars: 'uniform vec3 uDark, uLight; uniform float uMode, uAge, uPower; varying vec3 vRest, vWorld, vSurface; varying float vPigment;',
      fragment: /* glsl */ `
        vec3 n = normalize(vSurface) * (gl_FrontFacing ? 1.0 : -1.0);
        float noon = max(0.0, dot(n, uSun));
        float wood = float(uMode == 1.0);
        vec2 brush = vec2(vRest.x + vRest.z * 0.79, vRest.y + vRest.z * 0.13);
        float broad = aNoise(brush * mix(vec2(2.1, 1.5), vec2(5.2, 0.68), wood));
        float small = aNoise(brush * vec2(6.3, 3.3) + 71.0);
        float coat = smoothstep(0.31, 0.76, broad * 0.81 + small * 0.19);
        vec3 pigment = mix(uDark, uLight, coat * 0.63) * vPigment;
        float sunlight = (0.31 + 0.69 * noon) * mix(0.57, 1.0, outgoingLight.g);
        vec3 colour = lit(pigment, sunlight, 0.53 + 0.42 * n.y);
        float edge = pow(max(dot(reflect(-uSun, n), normalize(cameraPosition - vWorld)), 0.0), 12.0);
        colour += uLight * (0.14 * edge + 0.085 * uPower * (1.0 - noon));
        colour += pigment * lamps(vWorld) * 0.53;
        if (uMode == 4.0) colour += vec3(2.95, 0.76, 0.40) * (0.59 + 0.22 * sin(uAge * 7.0 + vRest.x)) * uPower;
        gl_FragColor = vec4(air(colour, vWorld), 1.0);`,
    });
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer);
      Object.assign(shader.uniforms, uniforms, {
        uDark: { value: new THREE.Color(dark) }, uLight: { value: new THREE.Color(light) }, uMode: { value: mode },
      });
    };
    const geometry = mergeGeometries(meshes);
    for (const g of meshes) g.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = kind !== 'lantern';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const g of [foot, post, basin, eaveCap, pebble, rod]) g.dispose();

  const altar = lanternSeal(atlas, uniforms, 0, 3.43, 2.65, 1.52, false);
  const crown = lanternSeal(atlas, uniforms, 0, 10.09, 0, 8.5, true);
  const second = lanternSeal(atlas, uniforms, 0, 7.97, 0, 7.71, true);
  crown.rotation.y = 0.13;
  second.rotation.y = -0.1;
  group.add(altar, crown, second);
  return { group, uniforms };
}
