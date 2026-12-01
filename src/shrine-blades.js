import * as THREE from 'three';
import { seedOf, TAU } from './arcane-vfx.js';
import { SIGIL } from './sigil.js';

const COUNT = 36, SIDES = 24;
const V = () => new THREE.Vector3();

export function makeBlades(scene) {
  const geometry = new THREE.InstancedBufferGeometry();
  const positions = [], indices = [];
  for (const layer of [0, 1]) for (let i = 0; i <= SIDES; i++) {
    const a = positions.length / 3;
    positions.push(i / SIDES, -1, layer, i / SIDES, 1, layer);
    if (i < SIDES) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const attr = (name, size) => {
    const data = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, data);
    return data;
  };
  const mid = attr('iMid', 3), edge = attr('iEdge', 3), lift = attr('iLift', 3), style = attr('iStyle', 4);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
      attribute vec3 iMid, iEdge, iLift; attribute vec4 iStyle;
      varying vec2 vBlade; flat varying vec4 vStyle; flat varying float vLayer;
      void main() {
        float u = position.x, curve = 4.0 * u * (1.0 - u);
        float age = iStyle.x, seed = iStyle.z;
        vec3 tangent = normalize(iEdge);
        vec3 up = normalize(iLift);
        vec3 normal = normalize(cross(tangent, up));
        vec3 axis = position.z > 0.5 ? normal : up;
        float bend = curve * (0.74 + 0.23 * u);
        float flicker = sin(u * 58.0 + seed) * sin(age * 26.0 + u * 11.0);
        vec3 p = iMid + iEdge * (2.0 * u - 1.0) + iLift * bend;
        p += axis * (position.y * iStyle.y * (0.24 + 0.76 * curve) + 0.068 * flicker * curve);
        vBlade = position.xy;
        vStyle = iStyle;
        vLayer = position.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vBlade; flat varying vec4 vStyle; flat varying float vLayer;
      void main() {
        float u = vBlade.x, y = vBlade.y, age = vStyle.x, seed = vStyle.z, strength = vStyle.w;
        float taper = pow(max(0.0, 4.0 * u * (1.0 - u)), 0.5);
        float sweep = clamp(age * 15.0 + 0.12, 0.0, 1.17);
        float bitten = abs(y + 0.035 * sin(u * 54.0 - age * 37.0 + seed));
        float d = bitten / max(0.08, taper);
        float head = exp(-abs(u - sweep) * 18.0);
        float face = 1.0 - smoothstep(sweep, sweep + 0.075, u);
        float fluid = sin(u * 91.0 - age * 35.0 + seed + 7.0 * y);
        float fibre = pow(clamp(0.5 + 0.5 * fluid, 0.0, 1.0), 5.0);
        float halfCore = mix(0.075, 0.29, exp(-age * 8.5)) + 0.115 * head;
        float core = (1.0 - smoothstep(halfCore, halfCore + 0.105, d)) * exp(-age * 2.0);
        float red = (1.0 - smoothstep(0.12, 0.84, d)) * (0.65 + 0.24 * fibre + 0.27 * head);
        float ink = 1.0 - smoothstep(0.66, 0.99, d + 0.095 * fluid);
        vec3 colour = mix(vec3(0.055, 0.009, 0.032), vec3(1.26, 0.091, 0.128), red);
        colour = mix(colour, vec3(3.0, 2.13, 1.80) * (1.0 + 0.43 * head), core);
        float a = max(ink * 0.75, red + core * 0.4) * taper * face * strength;
        if (vLayer > 0.5) a *= 0.54;
        if (a < 0.012) discard;
        gl_FragColor = vec4(colour, min(a, 1.0));
      }`,
  }));
  mesh.name = 'Shrine cut sheets';
  mesh.frustumCulled = false;
  mesh.renderOrder = 15;
  scene.add(mesh);
  const slots = Array.from({ length: COUNT }, () => ({
    mid: V(), edge: V(), lift: V(), birth: -Infinity, life: 0, width: 0, seed: 0, strength: 0,
  }));
  let write = 0;
  return {
    add(a, b, up, birth, width, seed, life, strength, curve) {
      const s = slots[write];
      write = (write + 1) % COUNT;
      s.mid.copy(a).lerp(b, 0.5);
      s.edge.subVectors(b, a).multiplyScalar(0.5);
      s.lift.copy(up).multiplyScalar(curve);
      Object.assign(s, { birth, life, width, seed, strength });
    },
    draw(age, power) {
      let count = 0;
      if (power > 0.001) for (const s of slots) {
        const t = age - s.birth;
        if (t < 0 || t >= s.life) continue;
        mid.setXYZ(count, ...s.mid);
        edge.setXYZ(count, ...s.edge);
        lift.setXYZ(count, ...s.lift);
        style.setXYZW(count, t, s.width * (1 - 0.26 * t / s.life), s.seed,
          s.strength * power * (1 - (t / s.life) ** 1.7));
        count++;
      }
      mesh.visible = count > 0;
      geometry.instanceCount = count;
      if (count) mid.needsUpdate = edge.needsUpdate = lift.needsUpdate = style.needsUpdate = true;
    },
    clear() {
      write = 0;
      for (const s of slots) s.birth = -Infinity;
    },
    memory(age) {
      return [write, slots.flatMap((s, i) => age - s.birth < s.life ?
        [[i, s.birth, s.life, s.width, s.seed, s.strength, ...s.mid, ...s.edge, ...s.lift]] : [])];
    },
    restore(saved) {
      this.clear();
      const [cursor, cuts] = saved;
      write = cursor;
      for (const [i, birth, life, width, seed, strength, ...coords] of cuts) {
        const s = slots[i];
        Object.assign(s, { birth, life, width, seed, strength });
        s.mid.fromArray(coords); s.edge.fromArray(coords, 3); s.lift.fromArray(coords, 6);
      }
    },
  };
}

export function makeBoundary(scene, world) {
  const sides = 112, geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array((sides + 1) * 9), 3).setUsage(THREE.DynamicDrawUsage);
  const uv = [], indices = [];
  for (let i = 0; i <= sides; i++) {
    for (const v of [0, 0.17, 1]) uv.push(i / sides, v);
    if (i === sides) continue;
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j, b = a + 3;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const uniforms = {
    uAge: { value: 0 }, uPower: { value: 0 }, uPulse: { value: 0 }, tRunes: { value: world.atlas ?? null },
  };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAge, uPower, uPulse; uniform sampler2D tRunes; varying vec2 vUv;
      ${SIGIL}
      void main() {
        float a = vUv.x * 6.2831853, y = vUv.y;
        float wind = sin(a * 27.0 + y * 11.0 - uAge * 2.1) * sin(a * 47.0 - y * 17.0 + uAge * 1.1);
        float fringe = 0.21 + 0.075 * wind + 0.42 * pow(0.5 + 0.5 * cos(a * 13.0 + uAge * 0.65), 6.0);
        float ink = (1.0 - smoothstep(0.01, fringe, y)) * (0.49 + 0.16 * wind);
        float foot = exp(-abs(y - 0.035 - 0.012 * wind) * 70.0);
        float hem = exp(-abs(y - 0.18 - 0.013 * wind) * 42.0);
        float stepAlong = vUv.x * 104.0 - uAge * 1.13;
        float rune = sgGlyph(floor(stepAlong) * 7.0 + 11.0,
          vec2(fract(stepAlong) * 1.33 - 0.16, (y - 0.06) / 0.104));
        float light = max(rune * 0.71, max(foot, hem * 0.49));
        light = max(light, exp(-abs(y - 0.29 - 0.055 * wind) * 29.0) * uPulse);
        vec3 colour = mix(vec3(0.049, 0.012, 0.033), vec3(1.64, 0.36, 0.31), min(1.0, light));
        float alpha = max(ink, light * 0.87) * uPower;
        if (alpha < 0.009) discard;
        gl_FragColor = vec4(colour, alpha);
      }`,
  }));
  mesh.name = 'Shrine domain perimeter';
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  scene.add(mesh);
  let lastX = NaN, lastZ = NaN, lastR = NaN, lastGround;
  return (p, radius, age, power, pulse) => {
    mesh.visible = radius > 0.06 && power > 0.002;
    if (!mesh.visible) return;
    uniforms.uAge.value = age;
    uniforms.uPower.value = power;
    uniforms.uPulse.value = pulse;
    if (radius === lastR && p.x === lastX && p.z === lastZ && lastGround === world.bared) return;
    lastR = radius; lastX = p.x; lastZ = p.z; lastGround = world.bared;
    const height = 2.6 + radius * 0.17;
    for (let i = 0; i <= sides; i++) {
      const a = i * TAU / sides, x = p.x + Math.cos(a) * radius, z = p.z + Math.sin(a) * radius;
      const y = Math.max(world.ground(x, z), world.water ?? -Infinity) + 0.07;
      position.setXYZ(i * 3, x, y, z);
      position.setXYZ(i * 3 + 1, x, y + height * 0.17, z);
      position.setXYZ(i * 3 + 2, x, y + height * (0.93 + 0.18 * seedOf(i % sides)), z);
    }
    position.needsUpdate = true;
  };
}
