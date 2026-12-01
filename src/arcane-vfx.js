import * as THREE from 'three';

const strips = 28;
const positions = [], indices = [];
for (let i = 0; i <= strips; i++) {
  positions.push(i / strips, -1, 0, i / strips, 1, 0);
  if (i < strips) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
}
const ribbon = new THREE.BufferGeometry();
ribbon.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
ribbon.setIndex(indices);

export const unit = (n) => Math.max(0, Math.min(1, n));
export const ease = (n) => { const t = unit(n); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const seedOf = (i) => { const a = Math.sin(i * 127.1 + 311.7) * 43758.5453; return a - Math.floor(a); };

// 端点、弧高和闪纹参数独立，电弧、尾迹与斩痕共用同一份条带几何。
export function arcaneRibbon(scene, core, fringe, opaqueInk = false) {
  const uniforms = {
    uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() },
    uBow: { value: new THREE.Vector3() }, uWidth: { value: 1 },
    uAge: { value: 0 }, uSeed: { value: 0 }, uJitter: { value: 0 },
    uPower: { value: 0 }, uCore: { value: new THREE.Vector3(...core) },
    uFringe: { value: new THREE.Vector3(...fringe) }, uInk: { value: Number(opaqueInk) },
  };
  const mesh = new THREE.Mesh(ribbon, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: opaqueInk ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms,
    vertexShader: /* glsl */ `
      uniform vec3 uA, uB, uBow;
      uniform float uWidth, uAge, uSeed, uJitter;
      varying vec2 vStrip;
      void main() {
        float t = position.x, middle = 4.0 * t * (1.0 - t);
        vec3 curve = mix(uA, uB, t) + uBow * middle;
        vec3 tangent = uB - uA + 4.0 * (1.0 - 2.0 * t) * uBow;
        vec3 crossEye = cross(tangent, cameraPosition - curve);
        if (dot(crossEye, crossEye) < 0.00001) crossEye = cross(tangent, vec3(0.13, 1.0, 0.07));
        vec3 side = normalize(crossEye + vec3(0.00001, 0.0, 0.0));
        float serration = sin(t * 54.0 - uAge * 43.0 + uSeed) * sin(t * 123.0 + uAge * 23.0);
        curve += side * (serration * middle * uJitter + position.y * uWidth * mix(0.06, 1.0, pow(middle, 0.65)));
        vStrip = vec2(t, position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(curve, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCore, uFringe;
      uniform float uPower, uAge, uSeed, uInk;
      varying vec2 vStrip;
      void main() {
        float t = vStrip.x, across = abs(vStrip.y);
        float flare = 0.75 + 0.25 * sin(t * 58.0 - uAge * 20.0 + uSeed) * cos(t * 31.0 + uAge * 14.0);
        float tips = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.94, 1.0, t));
        float wire = 1.0 - smoothstep(0.07, 0.19 + fwidth(across), across);
        float corona = exp(-across * across * 8.0) * (1.0 - smoothstep(0.73, 1.0, across));
        float rim = 1.0 - smoothstep(0.62, 1.0, across);
        vec3 blade = mix(uCore, mix(uFringe * vec3(0.52, 0.13, 0.3), uCore, smoothstep(0.23, 0.65, uPower)), uInk);
        vec3 c = mix(uFringe * flare, blade, wire);
        c = mix(c, vec3(0.034, 0.001, 0.009), uInk * smoothstep(0.34, 0.85, across));
        gl_FragColor = vec4(c, max(max(wire, 0.7 * corona), uInk * rim * 0.72) * tips * uPower);
      }`,
  }));
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 16;
  scene.add(mesh);
  return {
    mesh,
    draw(a, b, bow, width, age, seed, jitter, power) {
      mesh.visible = power > 0.002 && a.distanceToSquared(b) > 1e-6;
      if (!mesh.visible) return;
      uniforms.uA.value.copy(a);
      uniforms.uB.value.copy(b);
      uniforms.uBow.value.copy(bow);
      uniforms.uWidth.value = width;
      uniforms.uAge.value = age;
      uniforms.uSeed.value = seed;
      uniforms.uJitter.value = jitter;
      uniforms.uPower.value = Math.min(1, power);
    },
  };
}

export function arcaneLight(colour) {
  return { x: 0, y: -999, z: 0, r: 1, c: colour, power: 0 };
}
