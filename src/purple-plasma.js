import * as THREE from 'three';

const shell = new THREE.SphereGeometry(1, 48, 28);

export function createPlasma(scene, ink, colour, hot, core, spin) {
  const uniforms = {
    uInk: { value: new THREE.Vector3(...ink) },
    uColour: { value: new THREE.Vector3(...colour) },
    uHot: { value: new THREE.Vector3(...hot) },
    uCentre: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uRadius: { value: 1 },
    uPower: { value: 0 },
    uCore: { value: core },
    uSpin: { value: spin },
  };
  const mesh = new THREE.Mesh(shell, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uSpin;
      varying vec3 vWorld;
      void main() {
        vec3 n = normalize(position);
        float phase = uTime * uSpin;
        float fold = sin(n.x * 8.1 + n.y * 5.2 - phase) * sin(n.z * 7.3 + n.y * 4.8 + phase * 0.73);
        vec3 p = position + n * fold * 0.022;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk, uColour, uHot, uCentre;
      uniform float uTime, uRadius, uPower, uCore, uSpin;
      varying vec3 vWorld;

      float hash(vec3 p) {
        p = fract(p * vec3(0.1031, 0.11369, 0.13787));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
      float grain(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                       mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                       mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
  float grain(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(vec3(i, 0.0)), hash(vec3(i + vec2(1,0), 0.0)), f.x),
               mix(hash(vec3(i + vec2(0,1), 0.0)), hash(vec3(i + vec2(1,1), 0.0)), f.x), f.y);
  }

      void main() {
        vec3 ro = (cameraPosition - uCentre) / uRadius;
        vec3 rd = normalize(vWorld - cameraPosition);
        float b = -dot(ro, rd);
        vec3 nearest = ro + rd * b;
        float impact = dot(nearest, nearest);
        float span = sqrt(max(1.2321 - impact, 0.0));
        float entry = max(b - span, 0.0), ds = (b + span - entry) / 5.0;
        vec3 sum = vec3(0.0);
        float cover = 0.0, t = uTime * uSpin;

        // 每条视线穿过五层深度，外层卷曲与里层白热各自积光。
        for (int i = 0; i < 5; ++i) {
          vec3 p = ro + rd * (entry + (float(i) + 0.5) * ds);
          float r = length(p);
          float twist = t * 1.15 + r * 3.4 + p.y * 1.7;
          float s = sin(twist), c = cos(twist);
          vec3 q = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
          q += 0.22 * sin(q.yzx * 5.0 + vec3(0.0, 2.1, 4.2) - t * 1.35);
          float brush = grain(q * vec3(3.7, 7.2, 3.7) + vec3(0, -t, 0));
          vec2 fineAt = vec2(q.x + q.y * 0.37, q.z - q.y * 0.29) * 13.2 + vec2(13.0, -t * 0.17);
          float fine = grain(fineAt);
          float folds = sin(q.y * 16.4 + q.z * 7.2 + brush * 5.9 + t * 2.0);
          float cloud = smoothstep(0.22, 0.8, brush * 0.79 + fine * 0.21);
          float edge = 1.0 - smoothstep(0.78, 1.10, r + 0.22 * (0.5 - brush));
          float flame = edge * cloud * (0.35 + 0.65 * (0.5 + 0.5 * folds));
          float wire = (1.0 - smoothstep(0.045, 0.25, abs(folds))) * smoothstep(0.53, 0.79, brush) * edge;
          float rCore = length(p - vec3(0.11, 0.09, -0.07)) + 0.15 * (0.5 - fine);
          float heart = exp(-rCore * rCore * (5.8 + 4.6 * uCore));
          vec3 body = mix(uInk, uColour, clamp(cloud * 1.25 + wire * 0.65, 0.0, 1.0));
          vec3 emission = body * (0.34 * edge + 1.05 * flame) + uHot * (uCore * 2.8 * heart + 0.88 * wire);
          float alpha = min(0.82, ds * (edge * 0.48 + flame * 2.8 + heart * uCore * 2.7));
          sum += emission * alpha * (1.0 - cover);
          cover += alpha * (1.0 - cover);
        }

        // 外面一层是散开的细焰，留出断口，让林木和草地能从边缘透过。
        vec3 rim = normalize(nearest + rd * span * 0.28);
        float feather = grain(rim * 7.1 + vec3(t * 0.48, -t, 1.7));
        float flicker = grain(rim * 18.0 - vec3(0, t * 2.4, t));
        float r = sqrt(impact), skin = r - (0.88 + 0.19 * feather);
        float halo = exp(-skin * skin * 108.0) * (0.09 + 0.49 * feather * feather);
        float crest = exp(-skin * skin * 520.0) * smoothstep(0.52, 0.85, feather * 0.59 + flicker * 0.41);
        sum += (uColour * halo * 0.58 + uHot * crest * 0.44) * (1.0 - cover * 0.46);
        cover = min(1.0, cover + halo * 0.36 + crest * 0.17);
        if (cover * uPower < 0.012) discard;
        gl_FragColor = vec4(sum / cover, cover * uPower);
      }`,
  }));
  mesh.name = 'purple-plasma';
  mesh.visible = false;
  mesh.renderOrder = 12;
  scene.add(mesh);

  return {
    draw(at, radius, time, power) {
      mesh.visible = power > 0.012 && radius > 0.04;
      if (!mesh.visible) return;
      mesh.position.copy(at);
      mesh.scale.setScalar(radius * 1.11);
      uniforms.uCentre.value.copy(at);
      uniforms.uRadius.value = radius;
      uniforms.uTime.value = time;
      uniforms.uPower.value = power;
    },
  };
}
