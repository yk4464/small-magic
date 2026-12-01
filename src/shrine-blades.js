import * as THREE from 'three';
import { seedOf, TAU } from './arcane-vfx.js';
import { SIGIL } from './sigil.js';

const COUNT = 40, SIDES = 22;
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
  const uniforms = { tAir: { value: null }, uPixel: { value: new THREE.Vector2() } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 iMid, iEdge, iLift; attribute vec4 iStyle;
      varying vec2 vBlade; flat varying vec4 vStyle; flat varying float vLayer;
      void main() {
        float u = position.x, curve = 4.0 * u * (1.0 - u);
        float age = iStyle.x, seed = iStyle.z;
        vec3 tangent = normalize(iEdge);
        vec3 up = normalize(iLift);
        float bend = curve * (0.74 + 0.23 * u);
        vec3 p = iMid + iEdge * (2.0 * u - 1.0) + iLift * bend;
        vec3 facing = cross(tangent, cameraPosition - p);
        vec3 axis = position.z > 0.5 ? up : normalize(facing + up * 0.001);
        float flicker = sin(u * 26.0 + seed - age * 23.0) * sin(age * 26.0 + u * 11.0);
        p += axis * (position.y * iStyle.y * (0.22 + 0.78 * sqrt(curve)) + 0.049 * flicker * curve);
        vBlade = position.xy;
        vStyle = iStyle;
        vLayer = position.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tAir; uniform vec2 uPixel;
      varying vec2 vBlade; flat varying vec4 vStyle; flat varying float vLayer;
      void main() {
        float u = vBlade.x, y = vBlade.y, age = vStyle.x, seed = vStyle.z, strength = vStyle.w;
        float taper = pow(max(0.0, 4.0 * u * (1.0 - u)), 0.5);
        float sweep = min(age * 21.0 + 0.22, 1.14);
        float skew = sin(u * 33.0 - age * 46.0 + seed);
        float bitten = abs(y + 0.045 * skew);
        float d = bitten / max(0.08, taper);
        vec2 crossBlade = vec2(dFdx(y), dFdy(y));
        if (d > 1.19 || u > sweep + 0.075) discard;
        float head = exp(-abs(u - sweep) * 18.0);
        float face = 1.0 - smoothstep(sweep, sweep + 0.075, u);
        float fluid = sin(u * 79.0 - age * 59.0 + seed + 22.0 * y + 2.3 * skew);
        float fibre = smoothstep(0.57, 0.96, fluid);
        float halfCore = mix(0.12, 0.32, exp(-age * 5.4)) + 0.14 * head;
        float core = (1.0 - smoothstep(halfCore, halfCore + 0.17, d)) * (0.77 + 0.23 * fibre);
        float red = (1.0 - smoothstep(0.28, 0.83, d)) * (0.62 + 0.22 * fibre + 0.17 * head);
        float ink = 1.0 - smoothstep(0.53, 0.85, d + 0.11 * fluid);
        float ripple = d - (0.66 + 0.24 * age + 0.082 * fluid);
        float airEdge = (1.0 - smoothstep(0.014, 0.1, abs(ripple))) * (0.24 + 0.76 * fibre);
        float shade = 1.0 - smoothstep(0.02, 0.15, abs(ripple - 0.084));
        vec3 colour = mix(vec3(0.041, 0.009, 0.018), vec3(0.82, 0.044, 0.068), red);
        colour = mix(colour, vec3(0.88, 0.58, 0.38), airEdge * 0.57);
        colour = mix(colour, vec3(3.6, 3.03, 2.44) * (1.0 + 0.32 * head), core);
        float a = max(max(ink * 0.62, red + core * 0.56), max(airEdge * 0.28, shade * 0.12)) * taper * face * strength;
        if (vLayer < 0.5 && d > 0.49 && uPixel.x > 0.0) {
          float refraction = (1.0 - smoothstep(0.04, 0.37, abs(ripple))) * face * taper * strength;
          vec2 uv = gl_FragCoord.xy * uPixel;
          vec2 bend = normalize(crossBlade + 0.00001) * uPixel * (3.0 + 8.0 * fluid) * refraction * sign(y);
          vec3 behind = texture2D(tAir, clamp(uv + bend, uPixel, 1.0 - uPixel)).rgb;
          float alpha = max(a, refraction * 0.57);
          colour = mix(behind, colour, a / max(alpha, 0.001));
          a = alpha;
        }
        if (vLayer > 0.5) a *= 0.34;
        if (a < 0.012) discard;
        gl_FragColor = vec4(colour, min(a, 1.0));
      }`,
  }));
  mesh.name = 'Shrine cut sheets';
  mesh.frustumCulled = false;
  mesh.renderOrder = 15;
  scene.add(mesh);
  let airCopy, airBuffer;
  mesh.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    if (!target || target.isWebGLCubeRenderTarget || target.textures.length !== 1) {
      uniforms.uPixel.value.set(0, 0);
      return;
    }
    const { width, height, texture } = target;
    const gl = renderer.getContext();
    if (!airCopy || airCopy.width !== width || airCopy.height !== height || airCopy.texture.type !== texture.type) {
      airCopy?.dispose();
      airCopy = new THREE.WebGLRenderTarget(width, height, {
        type: texture.type, format: texture.format, colorSpace: texture.colorSpace,
        internalFormat: texture.internalFormat, depthBuffer: false,
      });
      renderer.setRenderTarget(airCopy);
      airBuffer = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      renderer.setRenderTarget(target);
      uniforms.tAir.value = airCopy.texture;
    }
    // 在刀光落笔前复制当前颜色，顺便解析多重采样。折射只影响刀刃周围的窄带。
    const framebuffer = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, airBuffer);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    uniforms.uPixel.value.set(1 / width, 1 / height);
  };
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
        mid.setXYZ(count, s.mid.x, s.mid.y, s.mid.z);
        edge.setXYZ(count, s.edge.x, s.edge.y, s.edge.z);
        lift.setXYZ(count, s.lift.x, s.lift.y, s.lift.z);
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
