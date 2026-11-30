// Zenith: a sun made over the staff, carried up into the sky, and thrown.
//
// Held, a small sun comes to be over the staff and grows slowly; the air about it wavers with its heat, the grass
// under it browns, and the place is lit by it as by a second, nearer sun. Held on, whoever cast it leaps into the
// sky and hangs there, and over them the sun swells fast to many times its size. From up there they look about: a
// circle on the ground far below marks where it will go. Let go, and it is thrown there, faster and faster, and
// what it lands on is burnt, broken and hollowed out.
//
// While they are aloft the eye is taken back behind them (`view`, as for the Colossus), so that they, the sun over
// them and the place it is meant for are all in it; they turn it by looking, and where they look is where it goes.
//
// (This is the spell's first cut: it forms, rises, is aimed, is thrown and lands. What its heat does to stone and
// water, the frames of its landing and its music are still to come.)
import * as THREE from 'three';
import { AIR } from './air.js';
import { createBillows } from './billows.js';

/** On the ground: how long it grows before they rise (s), and from how small to how big (m). */
const FORM = 3.2, R0 = 0.16, R1 = 1.3;
/** The rise: how long it takes (s) and how high they hang over the ground they left (m). */
const LIFT = 0.8, HIGH = 16;
/** Aloft: how long the sun takes to swell (s), how big it gets (m), and how long it can be held before it goes by itself (s). */
const SWELL = 2.3, RMAX = 4.5, LAST = 14;
/** How much it does where it lands, as the radius of a sun that size would (m): it is drawn half as big as it is strong. */
const MIGHT = 9;
/** Thrown: how fast it goes at first and at last (m/s). After it lands: how long before it is over (s). */
const V0 = 14, V1 = 62, AFTER = 11;
/** The landing's frames: how long each is (s) and how many. Its shock: how fast its first front goes, and its wind after (m/s);
 *  how long after the first the wind sets out (s); and how long it blows over whoever it reaches (s). */
const FR = 1 / 30, BEATS = 12, CRACK = 230, GALE = 58, LAG = 0.16, HOWL = 2.8;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const out3 = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export function createZenith({ air, world, fx, ruin, scene, fire = null, heard = null }) {
  const U = air.uniforms, rnd = fx.rnd;
  const say = (what, o) => heard?.(what, o);

  // ---- the sun: a ball of fire painted in a few flat tones that crawl over it, brightest at its limb ----
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 6), new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 1 }, uFall: { value: new THREE.Vector4(0, -1, 0, 0) } },
    vertexShader: AIR + /* glsl */ `
      varying vec3 vO; varying vec3 vW; varying vec3 vN;
      void main() {
        vO = position;
        // (its skin heaves a little: it is not a hard thing)
        vec3 p = position;
        vN = normalize(mat3(modelMatrix) * position);
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: AIR + /* glsl */ `
      uniform float uOn; uniform vec4 uFall; varying vec3 vO; varying vec3 vW; varying vec3 vN;
      void main() {
        float t = uNow * 0.2; vec3 n3 = normalize(vO), q = n3 * 3.4;
        // (the place its skin is read at is pulled about, and drifts: it boils, slowly)
        vec3 w = vec3(aNoise3(q * 1.3 + t), aNoise3(q * 1.3 + 5.0 - t), aNoise3(q * 1.3 + 9.0 + t * 0.7)) - 0.5;
        q += w * 0.9;
        // mottling at five sizes, each finer one drifting faster: soft patches, hotter and cooler, none with an edge
        float f = 0.0, a = 1.0, sum = 0.0; vec3 p = q;
        for (int i = 0; i < 6; i++) { f += a * aNoise3(p + vec3(0.0, -t * (0.8 + 0.7 * float(i)), t)); sum += a; p = p * 2.13 + 3.1; a *= 0.66; }
        f /= sum;
        // and over it a fine grain: small brighter flecks, and smaller ones still
        float s1 = aNoise3(n3 * 42.0 + w * 3.0 + vec3(0.0, t * 2.0, 0.0)), s2 = aNoise3(n3 * 95.0 - vec3(t * 3.0, 0.0, 0.0));
        float fleck = smoothstep(0.42, 0.72, s1) * 0.55 + smoothstep(0.45, 0.75, s2) * 0.45;
        float heat = (f - 0.5) * 3.0 + 0.4 + 0.42 * (fleck - 0.35);
        // (thrown, the face it goes by is pressed against the air and burns yellow-white; its back keeps its orange)
        heat += 0.1 * uFall.w * smoothstep(-0.35, 1.0, dot(normalize(vN), uFall.xyz));
        // (by its heat: red-orange where it is coolest, orange, then yellow, and a little white where it is hottest)
        vec3 c = mix(vec3(0.84, 0.17, 0.01), vec3(1.0, 0.38, 0.03), smoothstep(0.15, 0.4, heat));
        c = mix(c, vec3(1.0, 0.56, 0.06), smoothstep(0.38, 0.56, heat));
        c = mix(c, vec3(1.0, 0.78, 0.18), smoothstep(0.58, 0.78, heat));
        c = mix(c, vec3(1.0, 0.95, 0.6), smoothstep(0.82, 1.02, heat));
        // its edge: it brightens toward it, and right at it there is a soft band of yellow light
        float rim = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        c = mix(c, vec3(1.0, 0.7, 0.12), smoothstep(0.35, 0.8, rim) * 0.45);
        c = mix(c, vec3(1.0, 0.9, 0.34), smoothstep(0.72, 0.9, rim) * 0.7);
        c = mix(c, vec3(1.0, 0.98, 0.6), smoothstep(0.88, 0.97, rim));
        gl_FragColor = vec4(c * (1.05 + 0.3 * uOn), 1.0);
      }`,
  }));
  // ---- the fire that stands off it all round, and the light it throws into the air: one sheet that faces the eye ----
  const crown = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uOn: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vC; void main() { vC = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: AIR + /* glsl */ `
      varying vec2 vC; uniform float uOn; uniform float uSeed;
      void main() {
        // (in radii of the sun: the sheet reaches three of them)
        float r = length(vC) * 3.0, h = r - 1.0; vec2 d = vC / max(length(vC), 1e-4);
        if (h < -0.06) discard;
        // small fires all round it, read with no seam at three finenesses, each climbing outward as it goes
        float f1 = aNoise3(vec3(d * 7.0, r * 3.4 - uNow * 1.1 + uSeed)), f2 = aNoise3(vec3(d * 19.0 + 4.0, r * 9.0 - uNow * 2.1)), f3 = aNoise3(vec3(d * 52.0 + 9.0, r * 24.0 - uNow * 3.6));
        // (how far the fire stands off it here: mostly a little, in places a long tongue)
        float reach = 0.09 + 0.3 * f1 * f1 + 0.14 * f2;
        float up = clamp(h / reach, 0.0, 1.0);
        // (soft, and grainy: thinned toward its tips, and eaten into by the finest of the three)
        float body = (1.0 - up) * (0.5 + 0.8 * f2) + (f3 - 0.5) * 0.7;
        float flame = smoothstep(0.08, 0.6, body);
        vec3 col = mix(vec3(1.0, 0.52, 0.07), vec3(0.98, 0.34, 0.03), smoothstep(0.0, 0.45, up));
        col = mix(col, vec3(0.86, 0.17, 0.02), smoothstep(0.45, 1.0, up));
        // and its light in the air about it: bright hard by it, gone at three radii
        float glow = exp(-max(h, 0.0) * 2.4) * 0.2 + exp(-max(h, 0.0) * 9.0) * 0.4;
        float fade = uOn * (1.0 - smoothstep(2.3, 3.0, r)), al = clamp(flame * 0.92 + glow * 0.8, 0.0, 1.0) * fade;
        if (al < 0.004) discard;
        gl_FragColor = vec4((col * flame * 1.25 + vec3(1.0, 0.6, 0.18) * glow * 1.3) / max(flame + glow, 1e-3), al);
      }`,
  }));
  // ---- thrown, its tail: fire streaming back from it. One sheet that faces the eye and passes through the sun's
  // middle, laid along the way the sun has come as the eye sees that way: the sun itself stands in front of the half
  // of the sheet that is behind it, so the tail comes out from behind its edge and is never over its face. Seen along
  // the way it goes, there is little of a tail to see, and it is drawn short. ----
  const tailGeo = new THREE.PlaneGeometry(2, 1); tailGeo.translate(0, 0.5, 0);
  const tail = new THREE.Mesh(tailGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uHot: { value: 0 }, uLen: { value: 4 }, uSeed: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: AIR + /* glsl */ `
      varying vec2 vUv; uniform float uHot; uniform float uLen; uniform float uSeed;
      float fbm(vec2 p) { float f = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { f += a * aNoise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; } return f; }
      void main() {
        // (in radii of the sun: across it, and back along it from the sun's middle)
        float x = (vUv.x * 2.0 - 1.0) * 1.6, y = vUv.y * uLen, t = uNow;
        float along = clamp((y - 0.7) / max(uLen - 0.7, 0.01), 0.0, 1.0);
        // (all of it sways, more toward its end)
        float xs = x - (aNoise(vec2(y * 0.7 - t * 1.5, uSeed)) - 0.5) * 1.1 * along;
        // (a little narrower than the sun where it leaves it, and drawn to a point)
        float w = mix(1.02, 0.14, pow(along, 1.15)), e = 1.0 - abs(xs) / w;
        // fire running back along it, read at a place that is itself pulled about: clumps of it, with gaps between
        vec2 q = vec2(xs * 2.5, y * 1.7 - t * 4.2);
        q += (vec2(aNoise(q * 1.3 + 4.0), aNoise(q * 1.3 + 9.0)) - 0.5) * 1.1;
        float n = fbm(q + uSeed), n2 = fbm(q * 2.7 + 7.0 - vec2(0.0, t * 1.6));
        float body = e * 0.85 + (n - 0.5) * 1.9 + (n2 - 0.5) * 0.5 - along * 0.3;
        float mask = smoothstep(0.03, 0.2, body) * (1.0 - smoothstep(0.86, 1.0, along));
        // (by how hot: white-yellow in the thick of it near the sun, yellow, orange, and dark red at its edges and its end)
        float heat = clamp(body * 0.95 + (n2 - 0.5) * 1.7 + 0.1, 0.0, 1.4) * (1.0 - 0.45 * along);
        vec3 col = mix(vec3(0.76, 0.11, 0.01), vec3(1.0, 0.34, 0.03), smoothstep(0.08, 0.36, heat));
        col = mix(col, vec3(1.0, 0.58, 0.07), smoothstep(0.36, 0.6, heat));
        col = mix(col, vec3(1.0, 0.84, 0.28), smoothstep(0.6, 0.84, heat));
        col = mix(col, vec3(1.0, 0.97, 0.7), smoothstep(0.9, 1.15, heat));
        float a = mask * uHot;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col * 1.25, min(a, 0.97));
      }`,
  }));
  // ---- and a soft pale light all round it ----
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uOn: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vC; void main() { vC = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vC; uniform float uOn;
      void main() {
        // (in radii of the sun: a pale light hard by it, thinning to nothing at six)
        float r = length(vC) * 6.0, h = max(r - 0.9, 0.0);
        float a = (exp(-h * 0.85) * 0.42 + exp(-h * 4.0) * 0.5) * (1.0 - smoothstep(4.4, 6.0, r)) * uOn;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.6) * a, 1.0);
      }`,
  }));
  for (const m of [ball, crown, tail, halo]) { air.share(m.material); m.visible = false; m.frustumCulled = false; scene.add(m); }
  crown.renderOrder = 8; tail.renderOrder = 7; halo.renderOrder = 6;
  const toEye = new THREE.Vector3(), tailY = new THREE.Vector3(), tailX = new THREE.Vector3(), tailM = new THREE.Matrix4();
  const fall = new THREE.Vector3(0, -1, 0), across = new THREE.Vector3(), over = new THREE.Vector3();
  // ---- its shock's first front: a thin ball of pressed air that leaves the place far faster than anything else
  // of it, white-gold where it is seen along its skin and where it runs over the ground ----
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 36), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOn: { value: 0 }, uFloor: { value: 0 }, uWide: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vN; void main() { vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR + /* glsl */ `
      uniform float uOn; uniform float uFloor; uniform float uWide; varying vec3 vW; varying vec3 vN;
      void main() {
        vec3 n = normalize(vN); float nv = abs(dot(n, normalize(cameraPosition - vW)));
        float torn = 0.75 + 0.5 * aNoise(vec2(atan(n.z, n.x) * 7.0, n.y * 9.0 - uNow * 2.0));
        float a = (0.04 + 0.9 * pow(1.0 - nv, 3.0)) * torn + 1.3 * pow(1.0 - nv, 11.0);
        a += 0.9 * exp(-max(vW.y - uFloor, 0.0) / (1.0 + uWide * 0.03)) * torn;
        a *= uOn;
        if (a < 0.004 || vW.y < uFloor - 2.0) discard;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.8) * 1.25, min(a, 0.92));
      }`,
  }));
  air.share(shell.material); shell.visible = false; shell.frustumCulled = false; shell.renderOrder = 6; scene.add(shell);
  // ---- the fire it makes where it lands (billows.js, as an explosion has) ----
  const cloud = createBillows(air, scene);
  /** Its light on the place (spells.js sets the lamp from it). */
  const light = { x: 0, y: -999, z: 0, r: 40, c: [2.7, 1.9, 0.85], power: 0 };
  /** For the page: the air wavering with its heat, and the day gone white-gold (page.js `sear`). */
  const sear = { on: false, C: V(), R: 1, power: 0, noon: 0 };
  /** Where the eye is taken to while they are aloft: `k` how far (0 not at all), from `eye`, looking at `target`. */
  const view = { k: 0, eye: V(), target: V() };
  /** For the page: the frames of the instant it lands (page.js `nova`): which kind of frame, how far through, which beat; where on the picture it struck, and how big that is there. */
  const nova = { on: false, mode: 0, k: 0, frame: 0, at: new THREE.Vector2(0.5, 0.5), r: 0.1 };
  /** For the page: the dust its wind carries (page.js `dust`, as Gather's). */
  const dust = { on: false, C: V(), R: 0, T: 10, power: 0, floor: 0, tall: 8 };

  let phase = 'idle', t = 0, held = 0, R = 0, who = null, base = 0, high = 0, shake = 0, white = 0, fov = 0, kick = 0;
  /** Where there was water in what it burnt (so many places in it, each [x, z]): steam goes up from them. */
  const pools = [], vents = [];
  /** What of a landing is still to be done, a piece a frame. */
  const later = [];
  let sounding = false, hollow = null, ventT = -1, steamed = false, pin = null, real = 0, pace = 1, t0 = -1, cracked = false, galed = false, whooshed = false, gale = 0, bump = 0;
  let W = 0, shockR = 0, shockP = 0, browned = 0, lit = 0, trail = 0, fell = 0, flyT = 1, big = 0, seed = 0;
  const C = V(), aim = V(), G = V(), from = V(), head = V(), look = V(0, 0, 1), flat = V(0, 0, 1), side = V(1, 0, 0), tA = V(), tB = V();
  const UP = V(0, 1, 0), seated = V();

  /** Where they look, as a way; and where on the ground that falls. */
  function sight() {
    const cp = Math.cos(who.pitch);
    look.set(Math.sin(who.yaw) * cp, -Math.sin(who.pitch), Math.cos(who.yaw) * cp);
    flat.set(Math.sin(who.yaw), 0, Math.cos(who.yaw)); side.set(-flat.z, 0, flat.x);
    head.copy(who.feet).setY(who.feet.y + 1.66);
    const hit = world.aim(head, look, 240);
    if (hit.none) tA.copy(head).addScaledVector(flat, 95); else tA.copy(hit.point);
    // (never through themselves: no nearer than it is wide; and never off the meadow)
    let dx = tA.x - head.x, dz = tA.z - head.z; const d = Math.hypot(dx, dz), near = 2 + R;
    if (d < near) { tA.x = head.x + flat.x * near; tA.z = head.z + flat.z * near; }
    dx = tA.x - world.home[0]; dz = tA.z - world.home[1]; const e = Math.hypot(dx, dz), most = world.edge + 14;
    if (e > most) { tA.x = world.home[0] + (dx / e) * most; tA.z = world.home[1] + (dz / e) * most; }
    tA.y = Math.max(world.ground(tA.x, tA.z), world.water);
    // (it does not leap from place to place as the eye crosses a tree or a roof: it is drawn to where they look)
    if (aim.y < -900) aim.copy(tA); else aim.lerp(tA, 0.35);
  }
  /** Where the sun is: over the staff while they stand, over their head once they are in the sky. */
  function seat(dt, snap) {
    const up = phase === 'form' ? 0.95 + R * 1.05 : 1.7 + R * 1.05, fwd = phase === 'form' ? 2.7 : 0.6;
    tA.copy(head).addScaledVector(flat, fwd).addScaledVector(UP, up + 0.12 * Math.sin(U.uNow.value * 1.7));
    // (it is carried with them: only its place about them is eased to, so however fast they go up it is never left
    // behind for them to pass through)
    if (snap) C.copy(tA); else { C.sub(seated).lerp(tA.sub(head), Math.min(1, dt * 9)).add(head); }
    seated.copy(head);
  }
  function show(camera) {
    const on = phase !== 'idle' && phase !== 'after' && R > 0.01;
    ball.visible = crown.visible = on;
    const thrown = on && phase === 'flight', k = thrown ? Math.min(1, t / 0.18) : 0;
    halo.visible = tail.visible = thrown;
    ball.material.uniforms.uFall.value.set(fall.x, fall.y, fall.z, k);
    if (!on) return;
    if (thrown) {
      const s = Math.min(1, t / flyT);
      // (the way it has come, as the eye sees it: across the line from the sun to the eye. How much of that there is, is how long the tail is drawn)
      toEye.copy(camera.position).sub(C).normalize();
      tailY.copy(fall).negate(); tailY.addScaledVector(toEye, -tailY.dot(toEye));
      const seen = tailY.length();
      if (seen < 0.05) tailY.copy(camera.up).addScaledVector(toEye, -camera.up.dot(toEye));
      tailY.normalize(); tailX.crossVectors(tailY, toEye).normalize();
      const len = 1 + (2.6 + 2.8 * s) * Math.max(0.32, seen);
      tail.quaternion.setFromRotationMatrix(tailM.makeBasis(tailX, tailY, toEye)); tail.position.copy(C); tail.scale.set(R * 1.6, R * len, 1);
      tail.material.uniforms.uHot.value = k; tail.material.uniforms.uLen.value = len; tail.material.uniforms.uSeed.value = seed;
      halo.position.copy(C); halo.scale.setScalar(R * 6); halo.quaternion.copy(camera.quaternion); halo.material.uniforms.uOn.value = k * (0.55 + 0.35 * s);
    }
    ball.position.copy(C); ball.scale.setScalar(R); ball.rotation.y = U.uNow.value * 0.3; ball.rotation.x = U.uNow.value * 0.11;
    crown.position.copy(C); crown.scale.setScalar(R * 3); crown.quaternion.copy(camera.quaternion);
    crown.material.uniforms.uOn.value = 1; crown.material.uniforms.uSeed.value = seed;
  }
  /** What stands under and about it is browned, and what will burn takes fire: more of it the bigger it is. */
  function scorch(dt, x, z, far) {
    browned += dt;
    if (browned < 0.2) return;
    browned = 0;
    world.mark(x, z, far, 0, 0.1 + 0.1 * big);
    if (big > 0.25 && fire) {
      lit += 0.2;
      if (lit > 0.6) { lit = 0; const a = Math.random() * 6.283, d = far * Math.sqrt(Math.random()); fire.ignite(x + Math.cos(a) * d, z + Math.sin(a) * d, 1.6 + 2 * big, 1); }
      for (let i = 1; i < world.trees.length; i++) { const tr = world.trees[i]; if (tr && tr.burnt < 0.9 && !tr.burning && Math.hypot(tr.x - x, tr.z - z) < far * 0.8 && Math.random() < 0.06) fire.kindle(tr); }
    }
  }

  function land() {
    phase = 'after'; t = 0; shockR = 0; shockP = 0; white = 0; shake = 2.6 + 0.2 * W; kick = 1;
    real = 0; pace = 0.02; t0 = -1; cracked = false; galed = false; whooshed = false; gale = 0; bump = 0;
    const g = world.ground(G.x, G.z), wet = g < world.water && (world.boiled?.(G.x, G.z) ?? 0) < 0.5, y = wet ? world.water : g;
    // Landing ON water (the stream, the pond, a hollow an earlier one left that has filled), it boils it: all the
    // water within what it burns goes up as steam, and none is left. Landing on dry ground it boils nothing, however
    // near water is; and the hollow it digs fills from below as any hollow that deep does, whatever was boiled there before.
    pools.length = 0; vents.length = 0; steamed = false; ventT = -1;
    if (wet) {
      const far = 2.5 + W * 2.9;
      for (let i = 0; i < 130; i++) { const a = Math.random() * 6.283, d = far * Math.sqrt(Math.random()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d, bed = world.ground(x, z); if (bed < world.water - 0.04 && (world.boiled?.(x, z) ?? 0) < 0.5) pools.push([x, z, bed]); }
      if (!pools.length) pools.push([G.x, G.z, g]);
      world.boil?.(G.x, G.z, far * 1.06);
      // (and here and there on the bed it leaves, steam goes on coming up for a while, and dies down)
      for (let n = Math.min(12, pools.length); n > 0; n--) vents.push(pools[Math.floor(Math.random() * pools.length)]);
    } else if (world.digs && W > 0.8) world.unboil?.(G.x, G.z, W * 2.2 + 2.5);
    G.y = y; C.set(G.x, y + W * 0.4, G.z);
    say('sunImpact', { x: G.x, y, z: G.z, R: W });
    // (its shape was worked out as it fell; and whoever keeps the physics' ground is told of it a little a frame, through the frames of its landing)
    if (world.digs && !wet && W > 0.8) { world.dig(G.x, G.z, W * 2.2 + 1.5, Math.min(8.5, 0.6 + W * 0.75), { rays: 1, later: true, plan: hollow }); world.tellDug?.(Infinity, 2, true); }
    hollow = null;
    later.length = 0;
    later.push(() => {
    ruin?.blast(tA.set(G.x, y + 1, G.z), 5 + W * 4.2, 3 + 0.3 * W);
    if (world.digs && !wet && W > 0.8) ruin?.heave?.(G.x, G.z, W * 1.5, { sods: 20, clods: 50, power: 1.3 });
    }, () => {
    if (!wet) { fire?.scorch(G.x, G.z, 2.5 + W * 2.9); world.mark(G.x, G.z, 4 + W * 3.6, 0, 1); world.mark(G.x, G.z, 4 + W * 3.6, 3, -1); }
    if (fire) for (let n = 0; n < 10 + W * 3; n++) { const a = Math.random() * 6.283, d = (2.5 + W * 2.9) * (1 + 0.7 * Math.random()); fire.ignite(G.x + Math.cos(a) * d, G.z + Math.sin(a) * d, 2 + 2 * Math.random(), 1); }
    if (fire) for (let i = 1; i < world.trees.length; i++) { const tr = world.trees[i]; if (tr && tr.burnt < 0.9 && Math.hypot(tr.x - G.x, tr.z - G.z) < 8 + W * 5.5) fire.kindle(tr); }
    });
    const N = 0.25 + 0.75 * big;
    // fire thrown up and out, embers far, and smoke (over water: steam)
    for (let i = 0; i < 150 * N; i++) { const a = Math.random() * 6.283, sp = 6 + 26 * Math.random(), r0 = W * 1.2 * Math.random(); fx.spawn({ kind: 0, x: G.x + Math.cos(a) * r0, y: y + 0.5 + W * 0.6 * Math.random(), z: G.z + Math.sin(a) * r0, vx: Math.cos(a) * sp, vy: 4 + 20 * Math.random(), vz: Math.sin(a) * sp, life: 0.7 + 0.9 * Math.random(), size: [1.6 + W * 0.25, 0.4], drag: 1.6 }); }
    for (let i = 0; i < 260 * N; i++) { const a = Math.random() * 6.283, sp = 10 + 46 * Math.random(); fx.spawn({ kind: 1, x: G.x + Math.cos(a) * W * 0.6, y: y + 0.6, z: G.z + Math.sin(a) * W * 0.6, vx: Math.cos(a) * sp, vy: 8 + 34 * Math.random(), vz: Math.sin(a) * sp, life: 1.4 + 2 * Math.random(), size: [0.09, 0.03], colour: [1, 0.6 + 0.3 * Math.random(), 0.2], grav: -12, drag: 0.5 }); }
    for (let i = 0; i < 120 * N; i++) { const a = Math.random() * 6.283, sp = 8 + 26 * Math.random(), r0 = W * (0.5 + 1.2 * Math.random()); fx.spawn({ kind: 2, x: G.x + Math.cos(a) * r0, y: y + 0.6 + 1.5 * Math.random(), z: G.z + Math.sin(a) * r0, vx: Math.cos(a) * sp, vy: 1 + 6 * Math.random(), vz: Math.sin(a) * sp, life: 3 + 3 * Math.random(), size: [2.5, 9 + 6 * Math.random()], colour: wet ? [0.93, 0.96, 1] : [0.2, 0.16, 0.13], alpha: wet ? 0.5 : 0.42, drag: 1.2 }); }
    if (wet) for (let i = 0; i < 140 * N; i++) fx.spawn({ kind: 2, x: G.x + rnd(W * 1.4), y: y + 0.5 + W * Math.random(), z: G.z + rnd(W * 1.4), vx: rnd(5), vy: 8 + 22 * Math.random(), vz: rnd(5), life: 4 + 4 * Math.random(), size: [4, 15 + 10 * Math.random()], colour: [0.95, 0.97, 1], alpha: 0.55, drag: 0.5 });
    fx.spawn({ kind: 6, x: G.x, y: y + 3, z: G.z, life: 0.55, size: [14 + W * 2, 60 + W * 9], colour: [1, 0.86, 0.6], alpha: 1.2 });
  }

  return {
    get phase() { return phase; },
    get busy() { return phase !== 'idle' && !(phase === 'after' && t > 2.4 && view.k < 0.02); },
    /** While they are carried by it they do not walk, jump or change spell. */
    get locked() { return phase === 'rise' || phase === 'aloft' || phase === 'flight' || (phase === 'after' && who?.aloft != null); },
    /** How far gathered, 0 to 1: a little while it grows on the ground, the rest as it swells in the sky. */
    get heat() { return phase === 'form' ? 0.3 * Math.min(1, t / FORM) : phase === 'rise' ? 0.3 : phase === 'aloft' ? 0.3 + 0.7 * big : 0; },
    get centre() { return C; }, get radius() { return R; }, get aim() { return aim; }, get ground() { return G; },
    /** How wide a circle it will burn where it lands (m). */
    get reach() { return 2.5 + W * 2.9; },
    /** How strong it is now, as a radius (m): what it will do where it lands goes by this, not by how big it is drawn. */
    get might() { return W; },
    get aiming() { return (phase === 'form' && t > 0.25) || phase === 'rise' || phase === 'aloft'; },
    get shake() { return shake; }, get white() { return white; }, get fov() { return fov; }, get kick() { return kick; }, get pace() { return phase === 'after' ? pace : 1; },
    get shockR() { return shockR; }, get shockP() { return phase === 'after' ? shockP : 0; }, get shockAt() { return G; },
    /** How red the whole view is with it (the page's `blaze`): only as it lands. */
    get blaze() { return phase === 'after' ? 0.5 * Math.exp(-t * 1.4) * (0.3 + 0.7 * big) : 0; },
    light, sear, view, nova, dust,
    /** What it is drawn with, by name (for finding out what each costs). */
    parts: { ball, crown, tail, halo, shell, cloud: cloud.mesh },
    /** How long since it landed (s, by the clock on the wall), or -1. */
    get landed() { return phase === 'after' ? real : -1; },
    /** For looking at its landing a frame at a time: held on that beat of it (null: let go). */
    set beat(v) { pin = v == null ? null : Number(v); },
    get state() { return { phase, t: +t.toFixed(2), R: +R.toFixed(2), big: +big.toFixed(2), aloft: who?.aloft ?? null, C: C.toArray().map((v) => +v.toFixed(1)), aim: aim.toArray().map((v) => +v.toFixed(1)), view: +view.k.toFixed(2) }; },

    /** Taken up: by whom (their feet, and the way they look). */
    begin(walker) {
      who = walker; phase = 'form'; t = 0; held = 0; R = R0; W = R0; big = 0; aim.set(0, -999, 0); browned = 0; lit = 0; seed = Math.random() * 40;
      base = walker.feet.y; high = 0; view.k = 0; cloud.hide();
      sight(); seat(0, true);
      say('sunForm', { x: C.x, y: C.y, z: C.z }); sounding = true;
    },
    /** Held on for another frame. Says true when it has been held as long as it can be, and goes by itself. */
    hold(dt) {
      if (phase === 'idle' || phase === 'flight' || phase === 'after') return false;
      held += dt;
      return phase === 'aloft' && t > LAST;
    },
    /** Let go: it is thrown at where they look. (Let go before it is anything, it goes out.) */
    release() {
      if (phase !== 'form' && phase !== 'rise' && phase !== 'aloft') return;
      if (phase === 'form' && t < 0.45) { phase = 'idle'; ball.visible = crown.visible = halo.visible = tail.visible = false; light.power = 0; sear.on = false; say('sunOut', {}); return; }
      G.copy(aim); from.copy(C);
      const d = from.distanceTo(tA.set(G.x, G.y + R * 0.4, G.z));
      W = R <= R1 ? R : R1 + (MIGHT - R1) * big;
      // (it gathers speed all the way: so long in the air, by how far it has to go)
      flyT = Math.min(3, Math.max(0.9, (2 * d) / (V0 + V1)));
      phase = 'flight'; t = 0; trail = 0; fell = 0; kick = 1;
      // (the hollow it will dig, if it comes down on dry ground: begun now, and worked out a little each frame of its fall)
      hollow = world.digs && world.digPlan && W > 0.8 ? world.digPlan(G.x, G.z, W * 2.2 + 1.5, Math.min(8.5, 0.6 + W * 0.75), { rays: 1 }) : null; shake = Math.max(shake, 0.5 + 0.1 * R);
      say('sunThrow', { x: C.x, y: C.y, z: C.z, R: W, T: flyT });
    },
    /** All of it gone at once (the meadow is being put back, or time wound back). */
    clear() {
      // (and whatever of it is still sounding is stopped)
      if (phase !== 'idle' || sounding) { sounding = false; say('sunClear', {}); }
      if (who && who.aloft != null) { who.aloft = null; who.feet.y = world.ground(who.feet.x, who.feet.z); who.vel.y = 0; who.grounded = true; }
      phase = 'idle'; t = 0; R = 0; W = 0; big = 0; shake = 0; white = 0; fov = 0; kick = 0; shockP = 0; view.k = 0; light.power = 0; sear.on = false; sear.power = 0; sear.noon = 0; nova.on = false; dust.on = false; later.length = 0; pools.length = 0; vents.length = 0; ventT = -1; pace = 1; gale = 0; bump = 0; shell.visible = false; U.uShock.value.w = 0;
      ball.visible = crown.visible = halo.visible = tail.visible = false; cloud.hide();
    },

    update(dt, realDt, camera) {
      // Steam still coming up out of the bed where water was boiled: from a few places on it, thick at first, in
      // soft low clouds that drift and thin; it dies down over a quarter of a minute. (It goes on after the spell is over.)
      if (ventT >= 0 && vents.length) {
        ventT += dt;
        const k = sstep(1.5, 3.5, ventT) * (1 - sstep(9, 17, ventT)), m = dt * vents.length * 4.5 * k;
        for (let q = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); q > 0; q--) {
          const [x, z, bed] = vents[Math.floor(Math.random() * vents.length)];
          fx.spawn({ kind: 2, x: x + rnd(1.6), y: bed + 0.3 + 0.6 * Math.random(), z: z + rnd(1.6), vx: rnd(0.6), vy: 0.7 + 1.8 * Math.random(), vz: rnd(0.6), life: 3 + 3 * Math.random(), size: [1.4, 4 + 4 * Math.random()], colour: Math.random() < 0.75 ? [1.1, 1.11, 1.15] : [0.86, 0.89, 0.94], alpha: 0.5 + 0.2 * k, drag: 0.55 });
        }
        if (ventT > 17) { ventT = -1; vents.length = 0; }
      }
      kick = Math.max(0, kick - realDt * 2.5); white = Math.max(0, white - realDt * 3.2);
      if (phase === 'idle') { shake = Math.max(0, shake - realDt * 3); fov += (0 - fov) * Math.min(1, realDt * 4); view.k = Math.max(0, view.k - realDt * 1.2); light.power = Math.max(0, light.power - realDt * 3); sear.power = Math.max(0, sear.power - realDt * 2); sear.noon = Math.max(0, sear.noon - realDt * 2); sear.on = sear.power > 0.003 || sear.noon > 0.003; return; }
      t += dt;
      let wantView = 0, wantFov = 0, wantShake = 0, wantSear = 0, wantNoon = 0;
      if (phase === 'form' || phase === 'rise' || phase === 'aloft') {
        sight();
        if (phase === 'form') {
          R = R0 + (R1 - R0) * out3(t / FORM) ** 0.8;
          wantShake = 0.05 + 0.12 * (t / FORM);
          if (t >= FORM) {
            phase = 'rise'; t = 0; base = who.feet.y; who.aloft = base; shake = 1.1; kick = 1;
            say('sunRise', { x: who.feet.x, y: base, z: who.feet.z });
            // (the ground they left: dust and torn grass thrown out in a ring)
            for (let i = 0; i < 46; i++) { const a = (i / 46) * 6.283 + rnd(0.1), sp = 5 + 7 * Math.random(); fx.spawn({ kind: 2, x: who.feet.x + Math.cos(a) * 0.8, y: base + 0.3, z: who.feet.z + Math.sin(a) * 0.8, vx: Math.cos(a) * sp, vy: 0.6 + 1.6 * Math.random(), vz: Math.sin(a) * sp, life: 1.2 + Math.random(), size: [0.8, 3.4 + 2 * Math.random()], colour: [0.56, 0.47, 0.34], alpha: 0.4, drag: 2.2 }); }
            for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283, sp = 3 + 9 * Math.random(); fx.spawn({ kind: 4, x: who.feet.x + Math.cos(a), y: base + 0.3, z: who.feet.z + Math.sin(a), vx: Math.cos(a) * sp, vy: 3 + 8 * Math.random(), vz: Math.sin(a) * sp, life: 1.6 + 1.4 * Math.random(), size: [0.09, 0.09], colour: Math.random() < 0.6 ? [0.3, 0.55, 0.14] : [0.4, 0.32, 0.2], grav: -9, drag: 0.8 }); }
          }
        } else if (phase === 'rise') {
          high = HIGH * out3(t / LIFT);
          wantView = sstep(0, 0.5, t / LIFT); wantFov = 6; wantShake = 0.35;
          if (t >= LIFT) { phase = 'aloft'; t = 0; say('sunSwell', { x: C.x, y: C.y, z: C.z }); }
        } else {
          high = HIGH + 0.3 * Math.sin(t * 1.3);
          big = out3(t / SWELL); R = R1 + (RMAX - R1) * big;
          wantView = 1; wantFov = 6 + 5 * big; wantShake = 0.16 + 0.3 * big + 0.25 * sstep(LAST - 3, LAST, t);
        }
        if (phase !== 'form') { who.aloft = base + high; head.copy(who.feet).setY(who.aloft + 1.66); }
        seat(dt, false);
        wantSear = 0.25 + 0.75 * Math.min(1, R / RMAX) ** 0.6; wantNoon = 0.1 + 0.9 * Math.min(1, R / RMAX) ** 0.8;
        const gx = C.x, gz = C.z;
        W = R <= R1 ? R : R1 + (MIGHT - R1) * big;
        scorch(dt, gx, gz, 2 + W * (phase === 'form' ? 2.2 : 2.6));
        light.x = C.x; light.y = C.y; light.z = C.z; light.r = 26 + W * 12; light.power = Math.min(1.7, 0.35 + W / 5);
        // (sparks let go of it, and round it, a little of its fire)
        if (Math.random() < dt * (6 + 26 * R / RMAX)) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); fx.spawn({ kind: 1, x: C.x + tA.x * R, y: C.y + tA.y * R, z: C.z + tA.z * R, vx: tA.x * (2 + 5 * Math.random()), vy: tA.y * 4 + 2, vz: tA.z * (2 + 5 * Math.random()), life: 0.6 + 0.8 * Math.random(), size: [0.05 + 0.006 * R, 0.02], colour: [1, 0.75, 0.25], grav: 2, drag: 1 }); }
      } else if (phase === 'flight') {
        const s = Math.min(1, t / flyT), u = (V0 * s + (V1 - V0) * s * s * 0.5) / (V0 + (V1 - V0) * 0.5);
        tB.copy(C);
        C.lerpVectors(from, tA.set(G.x, G.y + R * 0.4, G.z), u);
        if (hollow && !hollow.done) hollow.work(1.2);
        // (which way it goes, and two ways across that)
        fall.copy(G).setY(G.y + R * 0.4).sub(from).normalize();
        across.crossVectors(fall, UP).normalize(); over.crossVectors(across, fall).normalize();
        // (sparks let go behind it; its tail of fire is drawn in show())
        trail += dt;
        for (let i = 0; i < 3; i++) { tA.copy(C).addScaledVector(fall, -R * (1 + 2 * Math.random())); fx.spawn({ kind: 1, x: tA.x + rnd(R * 0.7), y: tA.y + rnd(R * 0.7), z: tA.z + rnd(R * 0.7), vx: rnd(4), vy: rnd(4), vz: rnd(4), life: 0.5 + 0.7 * Math.random(), size: [0.07, 0.03], colour: [1, 0.7, 0.25], grav: -3, drag: 1 }); }
        if (who.aloft != null) who.aloft = base + high;
        wantView = who.aloft != null ? 1 : 0; wantFov = 8 * big + 4; wantShake = 0.5 + 0.5 * s;
        wantSear = 1; wantNoon = 0.2 + 0.8 * Math.min(1, R / RMAX);
        light.x = C.x; light.y = C.y; light.z = C.z; light.r = 26 + W * 12; light.power = Math.min(1.9, 0.5 + W / 4.5);
        scorch(dt * 4, C.x, C.z, 2 + W * 2);
        if (s >= 1) land();
      } else if (phase === 'after') {
        real += realDt;
        if (later.length) later.shift()();
        if (pin !== null) real = (pin + 0.5) * FR;
        const eye = camera.position, near = eye.distanceTo(G), far = Math.max(0.45, 1 - near / 220), strong = 0.35 + 0.65 * big;
        // ---- The instant it lands, in frames of a thirtieth of a second, the world all but stopped for them
        // (drawn by the page, `nova`): two of white with the world in black and black lines of speed from the place;
        // one of black, the place a disc of light with rays; four in the sun's own colours, flat, the rays new each
        // time and the picture knocked about; a blink of white drawn in fire; black again; the colours once more; and
        // the day coming back through gold. ----
        const f = Math.floor(real / FR), framed = f < BEATS;
        pace = framed ? 0.02 : 1;
        nova.on = framed; nova.frame = f;
        if (f < 2) { nova.mode = 1; nova.k = f; }
        else if (f < 3) { nova.mode = 2; nova.k = 0; }
        else if (f < 7) { nova.mode = 3; nova.k = (f - 3) / 4; }
        else if (f < 8) { nova.mode = 4; nova.k = 0; }
        else if (f < 9) { nova.mode = 2; nova.k = 1; }
        else if (f < 10) { nova.mode = 3; nova.k = 1; }
        else { nova.mode = 5; nova.k = f === 10 ? 0.3 : 0.7; }
        if (framed) {
          tA.set(G.x, G.y + 1.5, G.z).project(camera);
          if (tA.z < 1 && tA.z > -1) nova.at.set(tA.x * 0.5 + 0.5, tA.y * 0.5 + 0.5); else nova.at.set(0.5, 0.42);
          nova.r = Math.min(0.3, Math.max(0.035, (W * 1.25) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(near, 1))));
        }
        // (as the frames let go: a blink of white, and its shock sets out)
        if (!framed && t0 < 0) { t0 = t; white = 0.85; say('sunShock', { x: G.x, y: G.y, z: G.z, near: far }); }
        const tau = t0 < 0 ? 0 : t - t0;
        // the fireball, and the light of it dying
        const damp = 1 - 0.68 * Math.min(1, pools.length / 50), rb = ((1.2 + W * 2.6) * (1 - Math.exp(-t * 2.4)) + 0.5 * t) * damp;
        if (t < AFTER - 0.5) cloud.set(tA.set(G.x, G.y, G.z), rb, rb * 0.55 + (1 + W * 0.55) * Math.max(t - 0.35, 0) ** 1.15, t); else cloud.hide();
        light.x = G.x; light.y = G.y + 4 + W; light.z = G.z; light.r = 40 + W * 12; light.power = framed ? 0 : 2 * Math.exp(-tau * 1.1) * (0.4 + 0.6 * big);
        wantSear = Math.exp(-t * 0.5) * 0.8; wantNoon = framed ? 0 : Math.exp(-tau * 1.6) * (0.3 + 0.7 * big);
        // ---- The water it has boiled: a great column of steam, all at once and then for some seconds more, rolling
        // up out of every place that held any; and after it, thin steam still rising from the wet bed. ----
        if (pools.length && tau > 0) {
          const much = Math.min(1, 0.35 + pools.length / 45), y0 = world.water;
          if (!steamed) {
            steamed = true; ventT = 0; say('sunSteam', { x: G.x, y: y0, z: G.z, amount: much });
            for (let i = 0; i < 300 * much + 30; i++) { const [x, z] = pools[Math.floor(Math.random() * pools.length)], up = 18 + 34 * Math.random(); fx.spawn({ kind: 2, x: x + rnd(2), y: y0 + 0.5 + 3 * Math.random(), z: z + rnd(2), vx: rnd(3.5), vy: up, vz: rnd(3.5), life: 6 + 4.5 * Math.random(), size: [3, 8 + 9 * Math.random()], colour: Math.random() < 0.72 ? [1.12, 1.13, 1.17] : [0.84, 0.87, 0.93], alpha: 0.88, drag: 0.5 }); }
          }
          const rate = tau < 6.5 ? (230 * Math.exp(-tau * 0.6) + 40) * much * (1 - sstep(4.5, 6.5, tau)) : 0, m = dt * rate;
          for (let q = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); q > 0; q--) {
            const [x, z] = pools[Math.floor(Math.random() * pools.length)], thin = false;
            fx.spawn({ kind: 2, x: x + rnd(1.5), y: y0 + 0.2 + Math.random(), z: z + rnd(1.5), vx: rnd(thin ? 0.8 : 3.5), vy: thin ? 1.5 + 2.5 * Math.random() : 10 + 18 * Math.random(), vz: rnd(thin ? 0.8 : 3.5), life: thin ? 2.5 + 2.5 * Math.random() : 5 + 4 * Math.random(), size: thin ? [0.8, 3 + 3 * Math.random()] : [2.5, 7 + 9 * Math.random()], colour: Math.random() < 0.72 ? [1.12, 1.13, 1.17] : [0.84, 0.87, 0.93], alpha: thin ? 0.4 : 0.82, drag: thin ? 0.5 : 0.45 });
          }
        }
        // ---- Its shock, in stages. First a thin ball of pressed air, far faster than anything else of it: it is on
        // whoever cast it almost at once, a crack and a blink, and is gone. ----
        const Rs = tau > 0 ? 5 + CRACK * tau : 0, sOn = tau > 0 ? Math.min(1, tau / 0.03) * (1 - sstep(140, 330, Rs)) : 0;
        shell.visible = sOn > 0.01;
        if (shell.visible) { shell.position.set(G.x, G.y, G.z); shell.scale.setScalar(Rs); shell.material.uniforms.uOn.value = sOn * 0.75 * strong; shell.material.uniforms.uFloor.value = G.y; shell.material.uniforms.uWide.value = Rs; }
        shockR = Rs; shockP = sOn * 2.4 * strong;
        if (!cracked && tau > 0 && Rs >= near) { cracked = true; bump = 1; white = Math.max(white, 0.55 * strong); say('sunCrack', { near: far }); }
        // ---- Then the wind: a wall of dust that sets out a moment after and comes on at a quarter of the speed,
        // the grass laid flat under its front; and behind the front it blows, howling, for some seconds, with all
        // it has picked up streaming by. ----
        const Rw = tau > LAG ? 3 + GALE * (tau - LAG) : 0;
        dust.on = Rw > 4 && Rw < 300; dust.C.set(G.x, G.y + 2, G.z); dust.R = Rw; dust.T = 16 + 0.3 * Rw; dust.floor = G.y - (pools.length ? 1.6 : 0); dust.tall = 6 + 0.12 * Rw;
        dust.power = 0.38 * strong * Math.min(1, (Rw - 3) / 12) * (1 - sstep(110, 300, Rw));
        U.uShock.value.set(G.x, G.z, Rw, Rw > 0 ? 7 * (1 - sstep(70, 210, Rw)) : 0);
        // (its front over the ground: dust thrown up all round it as it goes, and torn grass)
        if (Rw > 3 && Rw < 150) {
          const nn = Math.round((5 + 8 * strong) * (1 - Rw / 190));
          for (let i = 0; i < nn; i++) {
            const a = Math.random() * 6.283, x = G.x + Math.cos(a) * Rw, z = G.z + Math.sin(a) * Rw;
            if (Math.abs(x) > 125 || Math.abs(z) > 125) continue;
            const y = Math.max(world.ground(x, z), world.water), sp = GALE * (0.5 + 0.3 * Math.random());
            if (Math.random() < 0.6) fx.spawn({ kind: 2, x, y: y + 0.6 + 2.5 * Math.random(), z, vx: Math.cos(a) * sp, vy: 1 + 5 * Math.random(), vz: Math.sin(a) * sp, life: 1.3 + 1.3 * Math.random(), size: [2, 7 + 6 * Math.random()], colour: [0.62, 0.52, 0.38], alpha: 0.42, drag: 1.3 });
            else fx.spawn({ kind: 4, x, y: y + 0.3, z, vx: Math.cos(a) * sp * 0.7 + rnd(3), vy: 4 + 9 * Math.random(), vz: Math.sin(a) * sp * 0.7 + rnd(3), life: 1.5 + 1.5 * Math.random(), size: [0.1 + 0.12 * Math.random(), 0.1], colour: Math.random() < 0.5 ? [0.3, 0.55, 0.14] : [0.34, 0.24, 0.13], grav: -5, drag: 0.5, rot: Math.random() * 6.283, spin: rnd(12) });
          }
        }
        // (it is heard coming; and when its front reaches them it begins to blow over them)
        if (!whooshed && Rw > 0 && Rw >= near - 24) { whooshed = true; say('sunWhoosh', { near: far, lead: Math.max(0, (near - Rw) / GALE) }); }
        if (!galed && Rw > 0 && Rw >= near) { galed = true; gale = 1; bump = Math.max(bump, 0.8); say('sunGale', { near: far, lasts: HOWL }); }
        if (galed) gale = Math.max(0, gale - dt / HOWL);
        if (gale > 0.01) {
          // (what it carries, going by them from where it struck: long streaks of air, dust, grit and torn leaves; most at first)
          tA.set(eye.x - G.x, 0, eye.z - G.z).normalize(); tB.set(-tA.z, 0, tA.x);
          const m = dt * (60 + 260 * gale * gale) * strong;
          for (let q = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); q > 0; q--) {
            const back = 4 + 40 * Math.random(), across = rnd(22), sp = 38 + 46 * Math.random(), x = eye.x - tA.x * back + tB.x * across, z = eye.z - tA.z * back + tB.z * across, y = eye.y - 5 + 11 * Math.random(), p = Math.random();
            if (p < 0.34) fx.spawn({ kind: 2, x, y, z, vx: tA.x * sp, vy: rnd(2), vz: tA.z * sp, life: 0.5 + 0.5 * Math.random(), size: [1.5, 5 + 5 * Math.random()], colour: [0.64, 0.54, 0.4], alpha: 0.3 + 0.2 * gale, drag: 0.4 });
            else if (p < 0.74) fx.spawn({ kind: 5, x, y, z, vx: tA.x * sp * 1.5, vy: rnd(1), vz: tA.z * sp * 1.5, life: 0.25 + 0.3 * Math.random(), size: [0.035, 0.035], colour: [1, 0.95, 0.85], alpha: 0.5, rot: 40 + 60 * Math.random() });
            else fx.spawn({ kind: 4, x, y, z, vx: tA.x * sp + rnd(5), vy: rnd(4), vz: tA.z * sp + rnd(5), life: 0.8 + 0.8 * Math.random(), size: [0.08 + 0.12 * Math.random(), 0.08 + 0.1 * Math.random()], colour: Math.random() < 0.4 ? [0.3, 0.55, 0.14] : [0.3, 0.2, 0.11], grav: -3, drag: 0.3, rot: Math.random() * 6.283, spin: rnd(14) });
          }
        }
        bump = Math.max(0, bump - realDt * 3.2);
        wantShake = framed ? 0.5 : (2.2 * Math.exp(-tau * 1.6) + 3.4 * bump * bump + 1.25 * gale * gale * (0.75 + 0.25 * Math.sin(real * 37))) * strong * far;
        wantFov = framed ? -3 : 7 * bump + 3 * gale;
        // they hang there while it goes over them; then they are let down, gently, and the eye goes back to them
        if (who.aloft != null) {
          const down = 0.6 + (galed ? 0 : 9) + HOWL * 0.55 * (1 - gale > 0.45 || !galed ? 0 : 1);
          const go = galed ? gale < 0.5 : tau > 3.2;
          wantView = go ? Math.max(0, view.k - realDt * 0.9) > 0.02 ? view.k - realDt * 0.9 : 0 : 1;
          if (go) { fell += dt; const g = world.ground(who.feet.x, who.feet.z); high = Math.max(0, high - dt * (5 + 20 * Math.min(1, fell / 1.2))); who.aloft = Math.max(g, base + high); if (who.aloft <= g + 0.02 || base + high <= g + 0.02) { who.aloft = null; who.feet.y = g; who.vel.y = 0; who.grounded = true; } }
        }
        if (t > AFTER) { phase = 'idle'; cloud.hide(); shockP = 0; shell.visible = false; dust.on = false; nova.on = false; U.uShock.value.w = 0; }
      }
      // (the eye, while they are aloft: behind them and a little to one side, far enough back to hold the sun; it looks between the sun and where it is meant for)
      if (wantView > 0 || view.k > 0) {
        view.k += (wantView - view.k) * Math.min(1, realDt * (wantView > view.k ? 5 : 2.2));
        if (view.k < 0.004 && wantView === 0) view.k = 0;
        const back = 6.4 + R * 1.25, h = who.aloft != null ? who.aloft : who.feet.y;
        // (looking steeply down, it climbs a little over their shoulder, so that what is under them is not hidden by them; not far, or the sun would fill it)
        const steep = sstep(0.3, 1.25, who.pitch);
        view.eye.set(who.feet.x, h + 1.66, who.feet.z).addScaledVector(flat, -back * (1 - 0.12 * steep)).addScaledVector(side, 1.9 + R * 0.22 + 0.8 * steep).addScaledVector(UP, 0.7 + R * 0.12 + (1.6 + R * 0.25) * steep);
        // (what it looks at: while it is held, a place before them between the sun and the mark; thrown, the sun itself)
        if (phase === 'flight' || phase === 'after') tA.copy(phase === 'flight' ? C : G);
        else {
          // (half way, by angle, between the top of the sun and the mark: never looking steeper down than the mark can be kept in at)
          const e = view.eye, top = Math.atan2(C.y + R * 1.25 - e.y, Math.hypot(C.x - e.x, C.z - e.z)), low = Math.max(-1.45, Math.atan2(aim.y - e.y, Math.hypot(aim.x - e.x, aim.z - e.z)));
          // (the mark is never let out of the bottom of the view: where keeping both would lose it, the sun is what goes)
          const mid = Math.min((top + low) / 2, low + 0.36);
          tA.copy(e).addScaledVector(flat, 60 * Math.cos(mid)).addScaledVector(UP, 60 * Math.sin(mid));
        }
        view.target.lerp(tA, view.k < 0.05 ? 1 : Math.min(1, realDt * (phase === 'flight' ? 9 : 5)));
      }
      fov += (wantFov - fov) * Math.min(1, realDt * (phase === 'after' ? 9 : 3.5));
      shake += (wantShake - shake) * Math.min(1, realDt * (wantShake > shake ? 14 : 3));
      sear.power += (wantSear - sear.power) * Math.min(1, realDt * 3); sear.noon += (wantNoon - sear.noon) * Math.min(1, realDt * (wantNoon > sear.noon ? 2.2 : 3.5));
      sear.on = sear.power > 0.003 || sear.noon > 0.003; sear.C.copy(phase === 'after' ? tA.set(G.x, G.y + 3, G.z) : C); sear.R = phase === 'after' ? 3 + R : R;
      show(camera);
    },
  };
}
