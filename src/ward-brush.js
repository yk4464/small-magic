// A brush on a curved surface. Geometry and collision share the same cylindrical coordinates.
import * as THREE from 'three';
import { AIR } from './air.js';

const RADIUS = 4.6, SIZE = 0.38, STEP = Math.sqrt(3) * SIZE, ROW = 1.5 * SIZE, LIFE = 11, MAX = 84;
const TAU = Math.PI * 2, WIDE = 3.9, LOW = -1.2, HIGH = 2.85;
const HEX_AXES = [[1, 0], [0.5, Math.sqrt(3) / 2], [-0.5, Math.sqrt(3) / 2]];
const CYAN = [0.19, 1.5, 2.2];
const VERTEX = /* glsl */ `
  attribute vec4 cell;
  uniform float age;
  varying vec2 facet;
  varying vec2 surface;
  varying vec3 at;
  varying vec3 n;
  varying float born;
  void main() {
    born = clamp((age - cell.z) * 9.0 + 0.23, 0.0, 1.0);
    facet = position.xy;
    surface = cell.xy + position.xy * ${SIZE} * mix(0.34, 1.0, born);
    float a = surface.x / ${RADIUS};
    n = normalize(mat3(modelMatrix) * vec3(sin(a), 0.0, cos(a)));
    float rad = ${RADIUS} + position.z * born;
    at = (modelMatrix * vec4(sin(a) * rad, surface.y, cos(a) * rad, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const FRAGMENT = AIR + /* glsl */ `
  uniform float age;
  uniform float power;
  uniform vec4 impact;
  varying vec2 facet;
  varying vec2 surface;
  varying vec3 at;
  varying vec3 n;
  varying float born;
  void main() {
    vec2 p = abs(facet);
    float edge = 1.0 - max(p.x * 1.1547, p.y + p.x * 0.57735);
    float rim = exp(-max(0.0, edge) * 59.0);
    float bevel = exp(-max(0.0, edge - 0.048) * 16.0) * smoothstep(0.008, 0.06, edge);
    vec3 eye = normalize(cameraPosition - at);
    float fresnel = pow(1.0 - abs(dot(normalize(n), eye)), 2.5);
    float t = clamp((age - impact.z) * 1.5, 0.0, 1.0);
    float ripple = exp(-8.5 * abs(length(surface - impact.xy) - 4.7 * t)) * (1.0 - t) * impact.w;
    float grain = aNoise(surface * 12.0 + vec2(age * 0.23, -age * 0.15));
    float sector = sin(floor((atan(facet.y, facet.x) + 3.1416) * 0.95493) * 2.3 + surface.x);
    float spectrum = 0.5 + 0.5 * sin(surface.x * 1.9 + surface.y * 2.7 + fresnel * 3.0);
    vec3 aurora = mix(vec3(0.09, 0.63, 1.4), vec3(0.42, 0.32, 1.16), spectrum);
    vec3 crystal = aurora * (0.27 + 0.35 * fresnel + grain * 0.15 + sector * 0.08);
    crystal += bevel * aurora * 0.62 + rim * vec3(0.75, 1.9, 2.3);
    crystal += ripple * (0.15 + 1.5 * rim + 0.6 * bevel) * vec3(0.86, 1.58, 2.05);
    crystal += vec3(0.32, 0.84, 1.1) * pow(1.0 - born, 2.0);
    float alpha = (0.15 + fresnel * 0.14 + bevel * 0.15 + rim * 0.58 + ripple * 0.28) * power;
    gl_FragColor = vec4(crystal, min(1.0, alpha));
  }`;

function nearest(x, y) {
  let best = Infinity, q = 0, r = 0;
  const row = Math.round(y / ROW);
  for (let j = row - 1; j <= row + 1; j++) {
    const i = Math.round(x / STEP - j / 2);
    const d = (x - (i + j / 2) * STEP) ** 2 + (y - j * ROW) ** 2;
    if (d < best) { best = d; q = i; r = j; }
  }
  return [q, r];
}

export function createWardBrush({ air, world, scene, fx, heard }) {
  const layers = [], uv = new THREE.Vector2(), hitAt = new THREE.Vector3(), hitNormal = new THREE.Vector3();
  const light = { x: 0, y: 0, z: 0, r: 13, c: CYAN, power: 0 };
  const cursor = new THREE.Vector2(), last = new THREE.Vector2();
  let brush = null, pressed = false, kick = 0, pause = 0, lightAge = 0, soundWait = 0;
  for (let i = 0; i < 2; i++) {
    const points = [0, 0, 0.085], faces = [];
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 2 + k * TAU / 6;
      points.push(Math.cos(a), Math.sin(a), 0);
      faces.push(0, k + 1, (k + 1) % 6 + 1);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setIndex(faces);
    const cells = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('cell', cells);
    geo.instanceCount = 0;
    const uniforms = { age: { value: 0 }, power: { value: 0 }, impact: { value: new THREE.Vector4() } };
    const material = new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: VERTEX, fragmentShader: FRAGMENT });
    air.share(material);
    const mesh = new THREE.Mesh(geo, material);
    mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 28;
    scene.add(mesh);
    layers.push({ mesh, geo, cells, uniforms, tiles: new Map(), age: 0, ends: 0, dirty: false });
  }

  const key = (q, r) => `${q},${r}`;
  function surface(l, x, y, out) {
    const a = x / RADIUS + l.mesh.rotation.y, o = l.mesh.position;
    return out.set(o.x + Math.sin(a) * RADIUS, o.y + y, o.z + Math.cos(a) * RADIUS);
  }
  function flash(p, power) {
    Object.assign(light, { x: p.x, y: p.y, z: p.z, power });
    lightAge = 0.32;
  }
  function put(q, r) {
    const x = (q + r / 2) * STEP, y = r * ROW, id = key(q, r);
    if (Math.abs(x) > WIDE || y < LOW || y > HIGH || brush.tiles.size >= MAX || brush.tiles.has(id)) return;
    surface(brush, x, y, hitAt);
    if (hitAt.y < world.ground(hitAt.x, hitAt.z) + 0.13) return;
    const a = x / RADIUS + brush.mesh.rotation.y;
    brush.tiles.set(id, { q, r, x, y, nx: Math.sin(a), nz: Math.cos(a), born: brush.age, hp: 2.05 });
    brush.dirty = true;
    flash(hitAt, 0.42);
    if (soundWait <= 0) { heard?.('wardBrush', { what: 'tile', p: hitAt, count: brush.tiles.size }); soundWait = 0.065; }
  }
  function paint(to) {
    const n = Math.max(1, Math.ceil(last.distanceTo(to) / (SIZE * 0.42)));
    for (let j = 1; j <= n; j++) {
      uv.copy(last).lerp(to, j / n);
      put(...nearest(uv.x, uv.y));
    }
    last.copy(to);
  }
  function close(discard) {
    if (!brush) return;
    if (discard || !brush.tiles.size) { brush.tiles.clear(); brush.dirty = true; brush.ends = 0; }
    else {
      brush.ends = brush.age + LIFE;
      surface(brush, last.x, last.y, hitAt);
      heard?.('wardBrush', { what: 'seal', p: hitAt, count: brush.tiles.size });
      flash(hitAt, 0.85);
      pause = 0.065; kick = 0.32;
    }
    brush = null;
  }
  function begin(feet, dir) {
    brush = layers.find((l) => l.tiles.size === 0) ?? layers.reduce((a, b) => a.ends - a.age < b.ends - b.age ? a : b);
    brush.tiles.clear(); brush.dirty = true; brush.age = 0; brush.ends = 0;
    brush.uniforms.impact.value.set(0, 0, -1, 0);
    brush.mesh.position.copy(feet).add(new THREE.Vector3(0, 1.55, 0));
    brush.mesh.rotation.y = Math.atan2(dir.x, dir.z);
    cursor.set(0, THREE.MathUtils.clamp(dir.y * 2.8, -0.68, 2.2));
    last.copy(cursor);
    surface(brush, cursor.x, cursor.y, hitAt);
    heard?.('wardBrush', { what: 'begin', p: hitAt });
    paint(cursor);
  }

  return {
    light,
    get locked() { return brush !== null; },
    get count() { return layers[0].tiles.size + layers[1].tiles.size; },
    get charge() { return brush ? Math.min(1, 0.12 + brush.tiles.size / 33) : 0; },
    get pace() { return brush ? 0.29 : pause > 0 ? 0.12 : 1; },
    get shake() { return kick; },
    get fov() { return (brush ? -2.1 : 0) + kick * 3; },
    hold(down, feet, dir) {
      if (down && !pressed && !brush) begin(feet, dir);
      else if (!down && pressed) close(false);
      pressed = down;
    },
    steer(dx, dy) {
      if (!brush) return false;
      cursor.x = THREE.MathUtils.clamp(cursor.x - dx * 7.1, -WIDE, WIDE);
      cursor.y = THREE.MathUtils.clamp(cursor.y - dy * 7.1, LOW + 0.12, HIGH);
      if (cursor.distanceToSquared(last) > 0.0004) paint(cursor);
      return true;
    },
    cancel() { close(true); pressed = false; },
    nearby(x, y, z, margin = 0) {
      return layers.some((l) => l.tiles.size && Math.abs(l.mesh.position.y - y) < HIGH + margin
        && Math.abs(l.mesh.position.x - x) < RADIUS + margin && Math.abs(l.mesh.position.z - z) < RADIUS + margin);
    },
    impact(a, b, energy, padding = 0) {
      let best = 1 + 1e-6, target = null, cell = null;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const depth = Math.max(0, padding) + 0.09, edge = Math.max(0, padding) + STEP / 2;
      let enter, exit;
      function clip(p, v, half) {
        if (Math.abs(v) < 1e-8) return Math.abs(p) <= half;
        const t = -p / v, span = half / Math.abs(v);
        enter = Math.max(enter, t - span);
        exit = Math.min(exit, t + span);
        return enter <= exit;
      }
      for (const l of layers) {
        if (!l.tiles.size) continue;
        const o = l.mesh.position, x = a.x - o.x, y = a.y - o.y, z = a.z - o.z;
        if (Math.min(Math.abs(y), Math.abs(y + dy)) > HIGH + edge && y * (y + dy) > 0) continue;
        // Clip the sweep against a padded hexagonal prism, including its thickness and side edges.
        cells: for (const c of l.tiles.values()) {
          enter = 0; exit = Math.min(1, best);
          if (!clip(x * c.nx + z * c.nz - RADIUS, dx * c.nx + dz * c.nz, depth)) continue;
          const u = x * c.nz - z * c.nx, v = y - c.y, du = dx * c.nz - dz * c.nx;
          for (const [hx, hy] of HEX_AXES) if (!clip(u * hx + v * hy, du * hx + dy * hy, edge)) continue cells;
          if (enter < best) { best = enter; target = l; cell = c; }
        }
      }
      if (!target) return null;
      hitAt.copy(a).lerp(b, best);
      const o = target.mesh.position;
      const radialX = hitAt.x - o.x, radialZ = hitAt.z - o.z, radialLength = Math.hypot(radialX, radialZ) || 1;
      hitNormal.set(radialX / radialLength, 0, radialZ / radialLength);
      hitAt.x = o.x + hitNormal.x * RADIUS; hitAt.z = o.z + hitNormal.z * RADIUS;
      if ((a.x - o.x) * cell.nx + (a.z - o.z) * cell.nz < RADIUS) hitNormal.negate();
      if (energy <= 0) return { point: hitAt, normal: hitNormal, fraction: best, broken: false };
      const broken = (cell.hp -= energy) <= 0;
      if (broken) { target.tiles.delete(key(cell.q, cell.r)); target.dirty = true; }
      target.uniforms.impact.value.set(cell.x, cell.y, target.age, Math.min(1.4, 0.45 + energy));
      flash(hitAt, Math.min(1.9, 0.7 + energy));
      if (energy >= 0.65) { kick = Math.min(1.0, 0.23 + energy * 0.4); pause = Math.max(pause, 0.07); }
      if (soundWait <= 0 || energy >= 0.65) {
        heard?.('wardBrush', { what: broken ? 'break' : 'hit', p: hitAt, energy });
        soundWait = 0.09;
      }
      for (let i = 0; i < (broken ? 26 : 12); i++) fx.spawn({ kind: broken && i % 3 === 0 ? 4 : 1, x: hitAt.x, y: hitAt.y, z: hitAt.z,
        vx: hitNormal.x * 4 + fx.rnd(4), vy: 1 + fx.rnd(5), vz: hitNormal.z * 4 + fx.rnd(4),
        life: 0.33 + Math.random() * 0.65, size: broken ? [0.19, 0.055] : [0.06, 0.013], colour: [0.42, 0.91, 1.6], spin: fx.rnd(12), drag: 1, grav: -3 });
      return { point: hitAt, normal: hitNormal, fraction: best, broken };
    },
    update(dt, realDt) {
      pause = Math.max(0, pause - realDt); kick = Math.max(0, kick - realDt * 2.15);
      soundWait = Math.max(0, soundWait - realDt);
      lightAge = Math.max(0, lightAge - dt);
      light.power *= Math.exp(-dt * 6);
      if (!lightAge) light.power = 0;
      for (const l of layers) {
        if (l.tiles.size) l.age += l === brush ? realDt : dt;
        if (l.ends && l.age >= l.ends && l.tiles.size) {
          heard?.('wardBrush', { what: 'fade', p: l.mesh.position });
          l.tiles.clear(); l.ends = 0; l.dirty = true;
        }
        if (l.dirty) {
          let i = 0;
          for (const tile of l.tiles.values()) l.cells.setXYZW(i++, tile.x, tile.y, tile.born, tile.hp);
          l.geo.instanceCount = i; l.cells.needsUpdate = true; l.dirty = false;
          l.mesh.visible = i > 0;
        }
        l.uniforms.age.value = l.age;
        l.uniforms.power.value = l.ends ? Math.min(1, (l.ends - l.age) * 1.8) : 0.92;
      }
    },
    clear() {
      close(true); pressed = false; kick = pause = lightAge = soundWait = light.power = 0;
      for (const l of layers) { l.tiles.clear(); l.ends = 0; l.age = 0; l.geo.instanceCount = 0; l.mesh.visible = false; }
    },
    memory() {
      return { layers: layers.map((l) => l !== brush && l.tiles.size ? [l.age, l.ends, l.mesh.position.toArray(),
        l.mesh.rotation.y, l.uniforms.impact.value.toArray(), Array.from(l.tiles.values(), (t) => [t.q, t.r, t.born, t.hp])] : null) };
    },
    restore(o) {
      for (const [i, l] of layers.entries()) {
        l.tiles.clear(); l.dirty = true;
        const s = o.layers[i];
        if (!s) { l.age = l.ends = 0; continue; }
        l.age = s[0]; l.ends = s[1]; l.mesh.position.fromArray(s[2]); l.mesh.rotation.y = s[3]; l.uniforms.impact.value.fromArray(s[4]);
        for (const [q, r, born, hp] of s[5]) {
          const x = (q + r / 2) * STEP, a = x / RADIUS + s[3];
          l.tiles.set(key(q, r), { q, r, x, y: r * ROW, nx: Math.sin(a), nz: Math.cos(a), born, hp });
        }
      }
      brush = null; pressed = false; kick = pause = lightAge = light.power = 0;
    },
  };
}
