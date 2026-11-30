// Gather: the meadow made into a moon.
//
// A black bead leaves the staff, climbs, and stops exactly between the eye and the sun: a dark dot in the middle of
// the glare, with a thin white rim. While the spell is held everything under it goes up to it. Dust and torn grass
// first; then the stones of what is built, off the top of the nearest wall; then the land itself, in slabs with the
// grass still on them, small ones and then great ones, each leaving the hole it came out of. They are seen from
// below and against the sun, so they are dark shapes with bright edges. Each finds its own place on the ball and
// stays there, turf outward, and the ball grows by what it is given: it is made of nothing else.
//
// The longer it is held the harder it pulls: the staff shakes in the hand, the view trembles, the day goes to a deep
// gold, the clouds draw back from the sun. Let go, and everything stops: what was on its way arrives, the ball
// settles in on itself, and for a moment nothing moves at all. Then it falls, and breaks the meadow where it lands.
//
// What it costs is kept flat: slabs are one mesh drawn many times, a few hundred at most (one that has been buried
// deep in the ball is taken out and used again), and the stones are the buildings' own, lifted out of the physics
// while they are held (ruin.js, `moon`).
import * as THREE from 'three';
import { AIR, CELLS, GROUND, SUN } from './air.js';
import { createBeam } from './beam.js';
import { createBillows } from './billows.js';

/** How far off along the way to the sun it stands (m); how long it takes to get there (s); how long it can be held;
 *  the bead's radius, and the biggest the ball gets; how many slabs there can be; the stillness before it falls (s). */
const FAR = 54, RISE = 2.4, LAST = 40, ORB = 1.25, RMAX = 11.5, POOL = 400, HUSH = 1.15;
/** The beam: how long after the bead has come before the sun it is let down, and how long it takes to reach the ground (s). */
const BEAM = 0.7, DOWN = 0.16;
/** The two crushes: how big the ball is when each comes (m); how loosely it is packed before them, between them and
 *  after (the ball's size for what is in it); and how long it strains before each (s). */
const CRUSH = [3.45, 5.4, 7.5, 9.66], PACK = [2.1, 1.7, 1.38, 1.16, 1], STRAIN = 0.7;
/** The landing's impact frames: how long each is (s), and how many; and how big its ball of glass begins (it swells by seven and a half times this a second). */
const FR = 1 / 30, BEATS = 10, DOME = 10.4;
/** (so its shock goes out at 78 m a second: fast, and slow enough to be seen coming) */
/** The landing: how far its wall of air goes (m), and how fast it throws what it meets (m/s). */
const WIDE = 112, THROW = 50;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createGather({ air, world, fx, ruin, scene, fire = null, heard = null, quality = null }) {
  const U = air.uniforms, rnd = fx.rnd;

  // ---- How much of it this machine can carry. It is all there (1) on a machine that keeps up, which is asked
  // nothing. On one that falls behind while it is cast (under about forty frames a second, for a second or
  // more), there is less of whatever costs most, down to about a third: fewer marks in the air, fewer slabs
  // drawn at once (the ball is as big: buried ones are used again sooner), fewer stones carried, the ground dug and
  // stripped less often, less of what is built torn down by the landing, fewer of its stones given back by it, and
  // plainer cracks. It comes back within
  // a few seconds when there is room, so that a machine that was only busy for a moment is not left with less. Patch's own setting, where
  // the game is played on Patch and it has one, is the most it will go to; `quality` fixes it (for looking into it).
  let q = quality ?? 1, frame = 16.7;
  const most = () => { const v = globalThis.patch?.quality; return quality ?? (v === 'low' ? 0.45 : v === 'medium' ? 0.7 : 1); };
  function govern(realDt) {
    frame += (Math.min(50, realDt * 1000) - frame) * Math.min(1, realDt / 1.2);
    if (quality !== null) return;
    // (and one whose card cannot keep up with the physics, which is then held back for it: ruin.js `stepPhysics`)
    const late = ruin?.behind ?? 0;
    if (frame > 25 || late > 0.3) { if (phase !== 'idle') q = Math.max(0.35, q - realDt * 0.3 * Math.max(Math.min(2, (frame - 23) / 6), late > 0.3 ? 1 : 0)); }
    // (not while it is still, falling or landed: nothing is moving then, and the landing is the heaviest of it)
    else if (frame < 20 && late < 0.1 && (phase === 'idle' || phase === 'rise' || phase === 'gather')) q = Math.min(most(), q + realDt * 0.22);
  }
  const spawn = (o) => { if (q >= 1 || o.kind === 6 || Math.random() < q) fx.spawn(o); };

  // ---- the bead, and its rim of light ----
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uOn: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vC; void main() { vC = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vC; uniform float uOn;
      void main() {
        // (in radii of the bead: a hard bright rim just outside it, and a soft light dying away to six radii)
        float r = length(vC) * 6.0, out_ = max(r - 1.0, 0.0);
        float a = (exp(-out_ * 9.0) * 1.5 + exp(-out_ * 1.5) * 0.5) * smoothstep(0.92, 1.0, r) * (1.0 - smoothstep(4.4, 6.0, r));
        if (a < 0.003) discard;
        gl_FragColor = vec4(vec3(1.0, 0.985, 0.95) * a * uOn, 1.0);
      }`,
  }));
  // ---- what is inside the ball, seen between its slabs: dark packed earth ----
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), new THREE.ShaderMaterial({
    uniforms: { uCrack: { value: 0 }, uHot: { value: 0 }, uBack: { value: 0 }, uFine: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vO; varying vec3 vN; void main() { vO = position; vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR + GROUND + CELLS + /* glsl */ `
      uniform float uCrack; uniform float uHot; uniform float uBack; uniform float uFine; varying vec3 vW; varying vec3 vO; varying vec3 vN;
      void main() {
        vec3 n = normalize(vN);
        float k = 0.7 + 0.6 * aNoise3(vO * 6.0) * aNoise3(vO * 17.0 + 3.0);
        // (crushed, light stands in the cracks of it for a moment)
        // (no two pieces of it the same size or shape: the lie of them is pulled about, and each is broken again into smaller)
        vec3 qo = vO * 2.5 + (vec3(aNoise3(vO * 2.1), aNoise3(vO * 2.1 + 7.0), aNoise3(vO * 2.1 + 13.0)) - 0.5) * 1.3;
        float edge, e2; vec3 id, cen, id2, c2; cells3(qo, edge, id, cen);
        if (uFine > 0.5) cells3(qo * 2.9 + 3.0, e2, id2, c2); else { e2 = 1.0; id2 = vec3(0.5); }
        // (it is what has been crushed into it: broken rock and earth pressed together, each piece its own shade and lying its own way, dark in the seams between)
        vec3 nf = normalize(n + (id - 0.5) * 0.9 + (id2 - 0.5) * 0.45), vv = normalize(vW - cameraPosition);
        vec3 alb = mix(uEarth * vec3(0.3, 0.25, 0.2), vec3(0.4, 0.385, 0.36), step(0.45, id.x)) * (0.65 + 0.5 * id.y) * (0.8 + 0.4 * id2.x) * k * (0.25 + 0.75 * smoothstep(0.0, 0.07, edge)) * (0.6 + 0.4 * smoothstep(0.0, 0.06, e2));
        vec3 body = lit(alb, max(dot(nf, uSun), 0.0), 0.45 + 0.55 * nf.y) + vec3(1.15, 1.05, 0.88) * pow(1.0 - abs(dot(nf, vv)), 2.2) * pow(max(dot(vv, uSun), 0.0), 3.0) * 0.6 * uBack;
        gl_FragColor = vec4(air(body, vW) + vec3(1.0, 0.94, 0.8) * (1.0 - smoothstep(0.0, 0.09, edge)) * uCrack * 3.0 + vec3(1.0, 0.3, 0.05) * uHot * smoothstep(0.1, -1.0, n.y) * 1.2, 1.0);
      }`,
  }));
  air.share(core.material);
  for (const m of [orb, aura, core]) { m.visible = false; m.frustumCulled = false; scene.add(m); }
  aura.renderOrder = 8;
  // ---- the beam it lets down on the ground under it, and the light of that on the place ----
  const ray = createBeam(air);
  scene.add(ray.mesh);
  const light = { x: 0, y: -999, z: 0, r: 36, c: [2.3, 2.25, 2.1], power: 0 };
  // ---- the fire it makes where it lands: a great ball of it that rolls up and over and stands as smoke (blast.js has the same, a third the size) ----
  const cloud = createBillows(air, scene);
  // ---- and its shock: a ball of pressed air that swells from the place, white where it is seen edge on and along
  // the ground it goes over, clear enough to be seen coming and to be seen going. It is the same ball the page bends
  // the view through (`post`, below): this is its skin. ----
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 40), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOn: { value: 0 }, uFloor: { value: 0 }, uWide: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vN; void main() { vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR + /* glsl */ `
      uniform float uOn; uniform float uFloor; uniform float uWide; varying vec3 vW; varying vec3 vN;
      void main() {
        vec3 n = normalize(vN); float nv = abs(dot(n, normalize(cameraPosition - vW)));
        // (thin as glass where it is looked straight through, white where it is seen along its skin; and not even: it is torn air)
        float torn = 0.7 + 0.6 * aNoise(vec2(atan(n.z, n.x) * 5.0 + uNow * 0.7, n.y * 8.0 - uNow * 1.3));
        float a = (0.1 + 1.1 * pow(1.0 - nv, 2.2)) * torn + 1.2 * pow(1.0 - nv, 9.0);
        // (thickest where it runs over the ground: the air and the dust pressed white ahead of it)
        a += 0.75 * exp(-max(vW.y - uFloor, 0.0) / (1.5 + uWide * 0.05)) * torn;
        a *= uOn;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(1.0, 0.985, 0.95) * 1.2, min(a, 0.9));
      }`,
  }));
  air.share(shell.material);
  shell.visible = false; shell.frustumCulled = false; shell.renderOrder = 6; scene.add(shell);
  // ---- the fire it falls in: a cap of it under the ball, white where it meets the air, and a tail of it streaming up behind ----
  const burn = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uHot: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vW; varying vec3 vNw;
      void main() {
        vec3 p = position; vP = position;
        // (above its middle it is drawn out into the tail, narrowing as it goes)
        if (p.y > 0.0) { p.xz *= 1.0 - 0.5 * p.y * p.y; p.y *= 3.6; }
        vNw = normalize(position * vec3(1.0, position.y > 0.0 ? 0.3 : 1.0, 1.0));
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: AIR + /* glsl */ `
      uniform float uHot; varying vec3 vP; varying vec3 vW; varying vec3 vNw;
      void main() {
        float h = vP.y, a = atan(vP.z, vP.x), rim = 1.0 - abs(dot(normalize(vNw), normalize(cameraPosition - vW)));
        // (tongues of it, running up from under the ball)
        float lick = aNoise(vec2(a * 4.0, h * 2.6 - uNow * 7.0)) * 0.6 + aNoise(vec2(a * 11.0 + 3.0, h * 6.0 - uNow * 13.0)) * 0.4;
        float front = smoothstep(0.25, -1.0, h), tail = step(0.0, h) * (1.0 - h) * (1.0 - h);
        float I = (front * (0.12 + 1.9 * pow(rim, 2.0)) * (0.6 + 0.6 * lick) + tail * pow(rim, 2.2) * smoothstep(0.25, 0.75, lick + 0.35 * (1.0 - h)) * 1.1) * uHot;
        vec3 col = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.7, 0.26), smoothstep(0.5, -0.5, h));
        col = mix(col, vec3(1.0, 0.96, 0.86), smoothstep(-0.45, -1.0, h) * 0.85);
        if (I < 0.004) discard;
        gl_FragColor = vec4(col * I * 1.7, 1.0);
      }`,
  }));
  air.share(burn.material);
  burn.visible = false; burn.frustumCulled = false; burn.renderOrder = 7; scene.add(burn);

  // ---- the slabs: one rough stone, flat underneath, drawn as many times as there are slabs ----
  const stone = (() => {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, h = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
    const noise = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx_ = x - ix, fy = y - iy, fz = z - iz, w = (t) => t * t * (3 - 2 * t), a = w(fx_), b = w(fy), c = w(fz); const L = (u, v, t) => u + (v - u) * t; return L(L(L(h(ix, iy, iz), h(ix + 1, iy, iz), a), L(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), a), b), L(L(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), a), L(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), a), b), c); };
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.5 * noise(x * 1.3 + 5, y * 1.3, z * 1.3) + 0.22 * noise(x * 3.1, y * 3.1 + 9, z * 3.1);
      // (its top is nearly level, where the turf is; underneath it tapers, as earth does that has been pulled out of the ground)
      const top = y > 0 ? 0.42 * Math.pow(y, 0.6) : y * 0.9 * (0.75 + 0.5 * noise(x * 2 + 1, 4, z * 2));
      const wide = y > 0 ? 1 : 1 - 0.45 * y * y;
      p.setXYZ(i, x * k * wide, top, z * k * wide);
    }
    return g;
  })();
  const look = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 2), 2);
  stone.setAttribute('aLook', look);
  // (and when each last struck the ball, by the world's clock: light stands in it for a moment after)
  const hitAt = new THREE.InstancedBufferAttribute(new Float32Array(POOL).fill(-99), 1);
  stone.setAttribute('aHit', hitAt);
  const slabMat = new THREE.ShaderMaterial({
    uniforms: { uBack: { value: 0 }, uCrack: { value: 0 }, uDeep: { value: 0 }, uHot: { value: 0 }, uFine: { value: 1 }, uBall: { value: new THREE.Vector4(0, -999, 0, 1) } },
    vertexShader: /* glsl */ `
      attribute vec2 aLook; attribute float aHit; varying vec3 vW; varying vec3 vL; varying vec2 vLook; varying float vHit;
      void main() { vL = position; vLook = aLook; vHit = aHit; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR + GROUND + CELLS + /* glsl */ `
      uniform float uBack; uniform float uCrack; uniform float uDeep; uniform float uHot; uniform float uFine; uniform vec4 uBall; varying vec3 vW; varying vec3 vL; varying vec2 vLook; varying float vHit;
      void main() {
        // (facets, as the stones of the walls have: the way each small face lies is taken from the face itself)
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(vW - cameraPosition);
        // what it is made of: turf on top of a slab that had grass, earth below it; or bare earth; or rock
        float turf = step(vLook.x, 0.5) * smoothstep(0.2, 0.36, vL.y + 0.1 * aNoise3(vL * 5.0 + vLook.y * 9.0));
        vec3 green = mix(mix(uG1, uG2, vLook.y), uG4, 0.35 * aNoise3(vL * 2.3 + vLook.y * 31.0)) * (0.62 + 0.38 * aNoise3(vL * 9.0));
        float band = aNoise3(vec3(vL.x * 1.5, vL.y * 7.0, vL.z * 1.5) + vLook.y * 17.0);
        vec3 earth = mix(uEarth * vec3(0.34, 0.27, 0.2), uEarth * vec3(0.62, 0.5, 0.36), band);
        vec3 rock = mix(vec3(0.3, 0.29, 0.28), vec3(0.52, 0.5, 0.46), band);
        vec3 body = vLook.x > 1.5 ? rock : earth;
        vec3 albedo = mix(body, green, turf);
        // (crushed, it is cracked through: in great pieces the first time, and finely by the third, the cracks wider
        // each time; and at the instant of each, light stands in them)
        float fis = 0.0, lightIn = 0.0, fresh = exp(-max(uNow - vHit, 0.0) * 4.0) * step(vHit - 0.01, uNow), struckIn = 0.0;
        if (uDeep > 0.0 || fresh > 0.02) {
          float e1; vec3 i1, c1, q = vL + vLook.y * 23.0; float wd = 0.016 + 0.006 * uDeep;
          cells3(q * 1.5, e1, i1, c1); fis = (1.0 - smoothstep(0.0, wd, e1)) * min(uDeep, 1.0); lightIn = 1.0 - smoothstep(0.0, 0.075, e1); struckIn = (1.0 - smoothstep(0.0, 0.12, e1)) * fresh;
          if (uDeep > 2.0 && uFine > 0.5) { cells3(q * 3.6 + 7.0, e1, i1, c1); float k2 = min(uDeep - 2.0, 1.0); fis = max(fis, 0.85 * (1.0 - smoothstep(0.0, wd * 0.8, e1)) * k2); lightIn = max(lightIn, (1.0 - smoothstep(0.0, 0.055, e1)) * k2); }
          // (the light is in what is on the ball: what is still on its way to it has not been crushed)
          lightIn *= 1.0 - smoothstep(uBall.w * 1.1, uBall.w * 1.45, distance(vW, uBall.xyz));
        }
        albedo *= 1.0 - 0.72 * fis;
        float sun = max(dot(n, uSun), 0.0);
        vec3 col = lit(albedo, sun, 0.45 + 0.55 * n.y);
        // against the sun it is a dark shape, and the sun finds its edges
        // (the light that comes round the thing before the sun, not the sun's own: that is covered)
        col += vec3(1.15, 1.05, 0.88) * pow(1.0 - abs(dot(n, v)), 2.2) * pow(max(dot(v, uSun), 0.0), 3.0) * 0.9 * uBack;
        // (falling, it is hot underneath: red at its sides, white where it meets the air)
        vec3 heatIn = vec3(0.0);
        if (uHot > 0.0) { float low = (uBall.y - vW.y) / uBall.w; heatIn = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.82, 0.5), smoothstep(0.35, 1.0, low)) * smoothstep(-0.3, 0.9, low) * (0.3 + 0.7 * max(-n.y, 0.0)) * uHot * 1.5 * (1.0 - smoothstep(uBall.w * 1.1, uBall.w * 1.45, distance(vW, uBall.xyz))); }
        gl_FragColor = vec4(air(col, vW) + vec3(1.0, 0.95, 0.82) * (lightIn * uCrack * 2.2 + struckIn * 2.6) + heatIn, 1.0);
      }`,
  });
  air.share(slabMat);
  const slabs = new THREE.InstancedMesh(stone, slabMat, POOL);
  slabs.frustumCulled = false; slabs.count = 0; slabs.castShadow = false; slabs.receiveShadow = false;
  scene.add(slabs);

  // ---- what it is, from moment to moment ----
  const C = V(), G = V(), goal = V(), from = V(), axis = V(0.22, 1, 0.16).normalize(), Qm = new THREE.Quaternion(), Qi = new THREE.Quaternion();
  const pull = { x: 0, y: 0, z: 0, pull: 0, swirl: 0.25, kill: 1, range: 90 };
  let phase = 'idle', held = 0, age = 0, since = 0, real = 0, turn = 0, R = 0, vol = 0, asked = 0, debt = 0, heat = 0, vy = 0, stones = 0;
  let dark = 0, shake = 0, tremble = 0, fov = 0, white = 0, pace = 1, shockR = 0, shockP = 0, clear = 0, quiet = 0, thud = 0;
  // (since it came before the sun; whether its beam has struck, and how long ago; how much of the sun it covers, and how gold the day is)
  let got = 0, struck = false, hit = 0, cover = 0, gold = 0;
  // (the ball as it would be packed tight; how loosely it is packed now; which crush is next, how far into it, and whether it has snapped; what each leaves behind it)
  let Rs = 0, pack = PACK[0], packNow = PACK[0], crushN = 0, crushT = -1, snapped = false, snapReal = 9, flare = 0, surge = 0, punch = 0, ringT = 9;
  // (the landing's wall of air: how far out it was last frame, whether it has passed the eye, how many pits its pieces have dug)
  let waveWas = 0, scoured = 0, passed = false, pits = 0, bump = 0;
  // (the cracks in it: how much light stands in them, and how deep they have got; the ink of the instant it is crushed; how hard it bends what is seen round it)
  let crack = 0, deep = 0, ink = 0, lens = 0, lensPull = 0;
  // (the landing: whether its ball of glass has reached the eye; the cracks it has yet to open in the ground; the ring it blows in the clouds)
  let domed = false, blowR = 0, blowK = 0;
  // (falling: how hot it has got, and how high it fell from)
  let hot = 0, fellFrom = 0, burnA = 0, flashed = false, whooshed = false;
  // (the hollow it will leave, begun as it starts to fall and worked out a little each frame of the fall: world.js `digPlan`)
  let hollow = null;
  // (the dust of its shock, for the page: a ball of it, so far out, so thick)
  const dust = { on: false, C: V(), R: 0, T: 10, power: 0, floor: 0, tall: 8 };
  const fissures = [], blowDir = V(0, 1, 0);
  // (what the page draws the landing's instant with: the Cleave's own, cleave.js `post`)
  const post = { on: false, a: new THREE.Vector2(), b: new THREE.Vector2(), mode: 0, k: 0, lens: 0, fringe: 0, ring: 0, ringPower: 0, focus: 0, pulse: 0, written: 1, split: 0, atlas: world.atlas ?? null, C: V(), N: V(0, 1, 0), M: V(0, 0, 1), age: 0, haze: 0, frame: 0, circle: 0, camera: null, up: 1, D: DOME };
  const shockAt = V(), foot = V(), under = V();
  const pool = [], free = [], Y = V(0, 1, 0), tA = V(), tB = V(), tC = V(), tD = V(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), M = new THREE.Matrix4(), S = V();
  for (let i = POOL - 1; i >= 0; i--) free.push(i);
  let used = 0;
  const radiusOf = () => Math.cbrt(ORB ** 3 + (3 * vol) / (4 * Math.PI));
  /** How far out a thing is drawn that is so far out in the ball packed tight. */
  const out = (r) => ORB + (r - ORB) * packNow;
  const say = (what, o) => heard?.(what, o);
  let sounding = false;

  /** A place on the ball for the next slab: of a dozen tried, the one furthest from the slabs that lie on its face now. */
  function seat(toward) {
    let best = null, bestD = -2;
    for (let n = 0; n < 12; n++) {
      // (mostly on the side it comes from, which is underneath; the ball's turning brings the rest round)
      tA.set(toward.x + rnd(1.5), toward.y + rnd(1.5) + 0.25, toward.z + rnd(1.5)).normalize();
      let near = 2;
      for (const s of pool) if (s.on && s.mode === 'dock' && s.rad > Rs - s.size * 0.55) { const d = 1 - tA.dot(s.u); if (d < near) near = d; }
      for (const s of pool) if (s.on && (s.mode === 'fly' || s.mode === 'wrench')) { const d = 1 - tA.dot(s.u); if (d < near) near = d; }
      if (near > bestD) { bestD = near; best = tA.clone(); }
    }
    return best;
  }

  /** A slab is torn out of the ground at (x, z): so big, of turf, earth or rock. */
  function tear(x, z, size, dug) {
    // (no more at once than the machine can carry: past that, as when there are none left, a buried one is used again)
    let i = POOL - free.length >= Math.round(150 + 250 * q) ? undefined : free.pop();
    if (i === undefined) {
      // (none left: the one buried deepest in the ball is used again, if it is out of sight)
      let deep = null;
      for (const s of pool) if (s.on && s.mode === 'dock' && s.rad < Rs - s.size * 0.9 && (!deep || s.rad < deep.rad)) deep = s;
      if (!deep) return false;
      i = deep.i; deep.on = false;
    }
    const y = world.ground(x, z), turf = world.grassAt(x, z) > 0.3 && !dug, kind = turf ? 0 : Math.random() < 0.3 ? 2 : 1;
    const s = pool[i] ?? (pool[i] = { i, u: V(), p: V(), v: V(), q: new THREE.Quaternion(), q0: new THREE.Quaternion(), ql: new THREE.Quaternion(), from: V(), side: V(), ax: V() });
    tA.set(x - C.x, y - C.y, z - C.z).normalize(); tA.applyQuaternion(Qi);
    Object.assign(s, { on: true, mode: 'wrench', e: 0, t: 0, T: 1.25 + 0.8 * Math.random() + size * 0.05, sc: Math.pow(packNow, 0.85), sq: 1, hit: 9, size, wide: size * (0.85 + 0.3 * Math.random()), long: size * (0.85 + 0.3 * Math.random()), thick: size * (0.5 + 0.2 * Math.random()), spin: 0.5 + 1.4 * Math.random(), yaw: Math.random() * 6.283, rad: 0, bounced: 0 });
    s.u.copy(seat(tA)); s.from.set(x, y - s.thick * 0.2, z); s.p.copy(s.from); s.v.set(0, 0, 0);
    s.side.set(rnd(0.35), 0, rnd(0.35)); s.ax.set(rnd(1), rnd(0.4), rnd(1)).normalize();
    s.q0.setFromAxisAngle(Y, s.yaw); s.q.copy(s.q0);
    look.setXY(i, kind, Math.random()); look.needsUpdate = true; hitAt.setX(i, -99); hitAt.needsUpdate = true;
    used = Math.max(used, i + 1); slabs.count = used;
    say('gatherTear', { x, y, z, size });
    // (earth breaks round it as it comes loose)
    for (let k = 0; k < 5 + size * 2; k++) spawn({ kind: 2, x: x + rnd(size * 0.6), y: y + 0.3, z: z + rnd(size * 0.6), vx: rnd(1.4), vy: 0.6 + 1.4 * Math.random(), vz: rnd(1.4), life: 1.4 + 1.2 * Math.random(), size: [0.5 + size * 0.2, 1.8 + size * 0.7], colour: [0.44, 0.34, 0.24], alpha: 0.34, drag: 0.9 });
    return true;
  }

  /** Where the next piece of land comes from: somewhere under the ball, further out the bigger it is, never under their feet nor out of the lake. */
  function site(eye, reach, out) {
    for (let n = 0; n < 8; n++) {
      const a = Math.random() * 6.283, d = reach * Math.sqrt(0.04 + 0.96 * Math.random()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d;
      if (Math.hypot(x - eye.x, z - eye.z) < 11 || Math.abs(x) > 122 || Math.abs(z) > 122) continue;
      if (world.ground(x, z) < world.water + 0.25) continue;
      return out.set(x, 0, z);
    }
    return null;
  }

  function show(camera) {
    const on = phase === 'rise' || phase === 'gather' || phase === 'hush' || phase === 'fall';
    orb.visible = on && R < ORB * 1.9; aura.visible = on && aura.material.uniforms.uOn.value > 0.004; core.visible = on && R > ORB * 1.02;
    const r = phase === 'rise' ? ORB * (0.12 + 0.88 * sstep(0, 1, age / RISE)) : ORB;
    orb.position.copy(C); orb.scale.setScalar(r);
    aura.position.copy(C); aura.quaternion.copy(camera.quaternion); aura.scale.setScalar(Math.max(r, R * 0.96) * 6);
    core.position.copy(C); core.quaternion.copy(Qm); // (well under the slabs that lie outermost, most of which lie a metre or three in: it is they that are its face, and this is only the dark between them)
    core.scale.setScalar(Math.max(0.01, out(Rs - Math.max(0.55, 0.13 * Rs)) * (0.84 + 0.16 / packNow)));
    burn.visible = phase === 'fall' && hot > 0.01; burn.position.copy(C); burn.scale.setScalar(R * 1.16); burn.material.uniforms.uHot.value = hot;
  }

  /** Every slab where it is this frame. */
  function draw(dt, hurry) {
    let moved = false;
    for (let i = 0; i < used; i++) {
      const s = pool[i];
      if (!s || !s.on) { if (s && !s.gone) { s.gone = true; slabs.setMatrixAt(i, M.makeScale(0, 0, 0)); moved = true; } continue; }
      s.gone = false;
      if (s.mode === 'rest') continue;
      if (s.mode === 'wrench' || s.mode === 'fly') {
        s.t += dt; s.e = Math.min(1, s.e + (dt / s.T) * hurry);
        // where it is going: its place on the ball as the ball is now
        tA.copy(s.u).applyQuaternion(Qm); const rad = Math.max(ORB * 0.9, Rs - s.thick * 0.3);
        tB.copy(C).addScaledVector(tA, out(rad));
        // (slowly out of the ground, shaking; then it falls to the ball as a thing falls: faster and faster, and at the last it is whipped in)
        const k = Math.pow(s.e, 4.2), a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k, lift = Math.max(3, (C.y - s.from.y) * 0.42);
        const jig = s.e < 0.2 ? (1 - s.e / 0.2) * 0.05 * s.size : 0;
        s.p.set(a * s.from.x + b * (s.from.x + s.side.x * lift) + c * tB.x + Math.sin(s.t * 47 + i) * jig, a * s.from.y + b * (s.from.y + lift) + c * tB.y, a * s.from.z + b * (s.from.z + s.side.z * lift) + c * tB.z + Math.cos(s.t * 41 + i) * jig);
        // turning over as it goes, and coming round to lie turf outward as it arrives
        qA.setFromAxisAngle(s.ax, s.spin * s.t * sstep(0.08, 0.5, s.e)).multiply(s.q0);
        qB.setFromUnitVectors(Y, tA); s.q.copy(qA).slerp(qB.multiply(s.q0), sstep(0.55, 1, s.e));
        if (s.mode === 'wrench' && s.e > 0.2) s.mode = 'fly';
        if (s.e >= 1) {
          s.mode = 'dock'; s.rad = rad; s.hit = 0; s.ql.copy(Qi).multiply(s.q); hitAt.setX(i, U.uNow.value); hitAt.needsUpdate = true;
          vol += 0.4 * s.wide * s.long * s.thick; thud = Math.max(thud, Math.min(1, s.size / 5));
          say('gatherDock', { size: s.size, R });
          // (it strikes: a blink of light where it goes in, and dust and splinters of it thrown off the ball, which the ball takes back)
          spawn({ kind: 6, x: s.p.x, y: s.p.y, z: s.p.z, life: 0.16, size: [s.size * 0.9, s.size * 2.6], colour: [1, 0.97, 0.9], alpha: 0.55 });
          for (let n = 0; n < 5 + s.size; n++) spawn({ kind: 2, x: s.p.x + rnd(s.size * 0.4), y: s.p.y + rnd(s.size * 0.4), z: s.p.z + rnd(s.size * 0.4), vx: tA.x * 5 + rnd(4), vy: tA.y * 5 + rnd(4), vz: tA.z * 5 + rnd(4), life: 0.8 + 0.8 * Math.random(), size: [0.8, 2.6 + s.size * 0.5], colour: [0.4, 0.31, 0.22], alpha: 0.34, drag: 2 });
          for (let n = 0; n < 8 + s.size * 3; n++) { const sp = 8 + 14 * Math.random(); spawn({ kind: 4, x: s.p.x + rnd(s.size * 0.4), y: s.p.y + rnd(s.size * 0.4), z: s.p.z + rnd(s.size * 0.4), vx: tA.x * sp + rnd(8), vy: tA.y * sp + rnd(8), vz: tA.z * sp + rnd(8), life: 0.7 + 0.7 * Math.random(), size: [0.1 + 0.18 * Math.random(), 0.1 + 0.14 * Math.random()], colour: Math.random() < 0.5 ? [0.3, 0.22, 0.14] : [0.16, 0.12, 0.09], grav: -3, drag: 1.2, rot: Math.random() * 6.283, spin: rnd(14) }); }
        } else if (Math.random() < dt * 5 && s.e > 0.06 && s.e < 0.8) spawn({ kind: 4, x: s.p.x + rnd(s.size * 0.4), y: s.p.y - s.thick * 0.3, z: s.p.z + rnd(s.size * 0.4), vx: rnd(0.6), vy: -1 - 2 * Math.random(), vz: rnd(0.6), life: 1.2 + Math.random(), size: [0.07 + 0.08 * Math.random(), 0.07 + 0.08 * Math.random()], colour: Math.random() < 0.3 ? [0.3, 0.55, 0.14] : [0.3, 0.2, 0.11], grav: -9, drag: 0.4, rot: Math.random() * 6.283, spin: rnd(9) });
      } else if (s.mode === 'dock') {
        // (struck home: it is flattened as it lands, driven in, and left smaller than it came; and it is as small as the ball is packed tight)
        let embed = 0.34 * s.thick; s.sq = 1;
        if (s.hit < 0.3) { s.hit += dt; const b = Math.min(1, s.hit / 0.3); embed *= 1 - (1 - b) ** 3; s.sq = 1 - 0.5 * Math.sin(Math.PI * b); }
        s.sc += (Math.pow(packNow, 0.85) * 0.92 - s.sc) * Math.min(1, dt * 24);
        tA.copy(s.u).applyQuaternion(Qm); s.p.copy(C).addScaledVector(tA, out(s.rad - embed)); s.q.copy(Qm).multiply(s.ql);
      } else if (s.mode === 'debris') {
        s.t += dt; s.v.y -= 24 * dt; s.p.addScaledVector(s.v, dt);
        qA.setFromAxisAngle(s.ax, s.spin * dt); s.q.premultiply(qA);
        const floor = world.ground(s.p.x, s.p.z) + s.thick * 0.18;
        if (s.p.y < floor) {
          s.p.y = floor;
          const hard = Math.hypot(s.v.x, s.v.y, s.v.z);
          for (let n = 0; n < 3 + s.size; n++) spawn({ kind: 2, x: s.p.x + rnd(s.size * 0.5), y: floor + 0.3, z: s.p.z + rnd(s.size * 0.5), vx: rnd(2.5), vy: 0.8 + 1.6 * Math.random(), vz: rnd(2.5), life: 1.6 + 1.4 * Math.random(), size: [0.8, 2.6 + s.size * 0.6], colour: [0.44, 0.34, 0.24], alpha: 0.36, drag: 0.9 });
          if (hard > 9 && s.bounced < 1) {
            s.bounced++; s.v.set(s.v.x * 0.45, -s.v.y * 0.22, s.v.z * 0.45); s.spin *= 0.5; say('gatherLand', { x: s.p.x, y: s.p.y, z: s.p.z, size: s.size, hard });
            // (a big one that comes down hard leaves a pit where it struck: a dozen or so of them, over the meadow)
            if (world.digs && s.size > 2.4 && hard > 15 && pits < 14 && s.p.y > world.water + 0.3 && (world.dugAt?.(s.p.x, s.p.z) ?? 0) > -1) { pits++; world.dig(s.p.x, s.p.z, s.size * 0.6, Math.min(1.7, s.size * 0.3), { rays: 0, spread: 1.9, later: true }); }
          }
          else { s.mode = 'rest'; s.p.y = floor - s.thick * 0.12; }
        }
      }
      { const wd = s.sc * (1 + 0.4 * (1 - s.sq)); slabs.setMatrixAt(i, M.compose(s.p, s.q, S.set(s.wide * 0.5 * wd, s.thick * s.sc * s.sq, s.long * 0.5 * wd))); }
      moved = true;
    }
    if (moved) slabs.instanceMatrix.needsUpdate = true;
  }

  /** The beam reaches the ground: light, a ring of dust going out along it, and from now the place comes apart. */
  function strike(far) {
    struck = true; hit = 0; flare = 1;
    const g = G.y;
    say('gatherBeam', { x: G.x, y: g, z: G.z });
    spawn({ kind: 6, x: G.x, y: g + 1.5, z: G.z, life: 0.45, size: [9, 52], colour: [1, 1, 0.96], alpha: 1.3 });
    spawn({ kind: 6, x: G.x, y: g + 2.5, z: G.z, life: 1.8, size: [12, 30], colour: [1, 0.97, 0.9], alpha: 0.45 });
    for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, sp = 5 + 22 * Math.random(); spawn({ kind: 1, x: G.x, y: g + 0.5, z: G.z, vx: Math.cos(a) * sp, vy: 4 + 22 * Math.random(), vz: Math.sin(a) * sp, life: 0.7 + 1.1 * Math.random(), size: [0.1, 0.03], colour: [1, 0.98, 0.9], grav: -12, drag: 0.5 }); }
    for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.283 + rnd(0.1), sp = 9 + 8 * Math.random(); spawn({ kind: 2, x: G.x + Math.cos(a) * 1.5, y: g + 0.5, z: G.z + Math.sin(a) * 1.5, vx: Math.cos(a) * sp, vy: 0.6 + 1.2 * Math.random(), vz: Math.sin(a) * sp, life: 1.5 + Math.random(), size: [1, 4.5 + 2 * Math.random()], colour: [0.8, 0.76, 0.68], alpha: 0.36, drag: 1.3 }); }
    for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t]; if (Math.hypot(tree.x - G.x, tree.z - G.z) < 45) { tree.shake = 1; world.treeChanged(tree); } }
    shake = Math.max(shake, 0.6 * Math.max(0.4, far)); punch = 0.6;
    // (and the first of it comes up at once, from where the light stands)
    debt += 26;
  }

  /** The ball is crushed in on itself: what was loose in it is pressed home and cracks through, and everything round it feels it. */
  function crush(far) {
    snapped = true; snapReal = 0; flare = 1; surge = 1; punch = 1; ringT = 0; crack = 1.6;
    say('gatherCrush', { n: crushN, R, x: C.x, y: C.y, z: C.z });
    shake = Math.max(shake, (0.85 + 0.2 * crushN) * Math.max(0.5, far));
    // (every slab on it is pressed a little smaller)
    for (const s of pool) if (s?.on && s.mode === 'dock') { s.wide *= 0.96; s.long *= 0.96; }
    // (what is squeezed out of it: dust in jets, chips and splinters of stone, out all round, and at once drawn back)
    for (let i = 0; i < 70; i++) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const sp = 9 + 14 * Math.random(); spawn({ kind: 2, x: C.x + tA.x * R * 0.9, y: C.y + tA.y * R * 0.9, z: C.z + tA.z * R * 0.9, vx: tA.x * sp, vy: tA.y * sp, vz: tA.z * sp, life: 1 + 0.9 * Math.random(), size: [0.8, 3 + R * 0.6], colour: [0.46, 0.37, 0.28], alpha: 0.46, drag: 2.4 }); }
    for (let i = 0; i < 150; i++) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const sp = 14 + 26 * Math.random(), big = Math.random() < 0.25 ? 2.4 : 1; spawn({ kind: 4, x: C.x + tA.x * R * 0.85, y: C.y + tA.y * R * 0.85, z: C.z + tA.z * R * 0.85, vx: tA.x * sp, vy: tA.y * sp, vz: tA.z * sp, life: 1.2 + Math.random(), size: [(0.09 + 0.14 * Math.random()) * big, (0.09 + 0.12 * Math.random()) * big], colour: Math.random() < 0.5 ? [0.3, 0.22, 0.14] : [0.16, 0.12, 0.09], grav: -4, drag: 1.1, rot: Math.random() * 6.283, spin: rnd(14) }); }
    for (let i = 0; i < 40; i++) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const sp = 20 + 30 * Math.random(); spawn({ kind: 1, x: C.x + tA.x * R * 0.8, y: C.y + tA.y * R * 0.8, z: C.z + tA.z * R * 0.8, vx: tA.x * sp, vy: tA.y * sp, vz: tA.z * sp, life: 0.35 + 0.4 * Math.random(), size: [0.12, 0.03], colour: [1, 0.97, 0.88], drag: 1.5 }); }
    spawn({ kind: 6, x: C.x, y: C.y, z: C.z, life: 0.3, size: [R * 3, R * 8], colour: [1, 0.98, 0.92], alpha: 0.85 });
    for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t]; if (Math.hypot(tree.x - G.x, tree.z - G.z) < 90) { tree.shake = 1; world.treeChanged(tree); } }
  }

  function land(eye) {
    phase = 'after'; since = 0; real = 0; shockR = 0; shockP = 0; white = 0; waveWas = scoured = R * 0.5; passed = false; pits = 0; bump = 0; domed = false; crack = 0; ink = 0; lens = 0;
    // (the cracks that will open in the ground behind its wall of air: eight or so, out from the hollow, never straight)
    fissures.length = 0;
    for (let n = 0; n < Math.round(4 + 5 * q); n++) {
      let a = (n / 9) * 6.283 + rnd(0.3), r = R * 1.5; const end = 42 + 34 * Math.random(), pts = [];
      while (r < end) { const x = G.x + Math.cos(a) * r, z = G.z + Math.sin(a) * r; if (Math.abs(x) > 116 || Math.abs(z) > 116) break; pts.push([x, z]); r += 4 + 1.5 * Math.random(); a += rnd(0.13); }
      if (pts.length > 2) fissures.push({ pts, w: 0.9 + 0.9 * Math.random(), depth: 1.3 + 1.5 * Math.random(), far: r });
    }
    fissures.sort((p, q) => q.far - p.far);
    const g = world.ground(G.x, G.z), wet = g < world.water, far = Math.max(0, 1 - Math.hypot(G.x - eye.x, G.z - eye.z) / 160);
    say('gatherImpact', { x: G.x, y: g, z: G.z, R });
    fx.attract = null; ray.set(C, C, 0, 0.1, 0.1, [1, 1, 1], [1, 1, 1], 0); light.power = 0; hot = 0; burn.visible = false; shell.visible = false;
    // (the ground: a hollow near twice as wide as the ball, its floor broken, and smaller ones round it where pieces of it struck)
    if (world.digs && !wet) {
      // (whoever keeps the physics' ground is told of it over the frames that follow, while the world stands all but still: told at once, it was most of a frame a tenth of a second long)
      world.dig(G.x, G.z, R * 2.1, Math.min(9.5, R * 0.8), { rays: 1, later: true, plan: hollow });
      for (let n = 0; n < 7; n++) { const a = (n / 7) * 6.283 + rnd(0.5), d = R * (2.1 + 1.1 * Math.random()); world.dig(G.x + Math.cos(a) * d, G.z + Math.sin(a) * d, 2 + R * 0.28 * Math.random(), 1 + 1.4 * Math.random(), { later: true }); }
    }
    hollow = null;
    // (the physics is told of all of it a little a frame, from now: ruin.js `onDigSoon`)
    world.tellDug?.(Infinity, 3, true);
    C.y = g + R * 0.5;
    ruin?.blast(tA.set(G.x, g + 1, G.z), R * 4, 5);
    // (and the place is left burnt, and alight at its edge)
    if (!wet) fire?.scorch(G.x, G.z, R * 2.4);
    flashed = false; burnA = 0; whooshed = false; dust.on = false;
    // (a machine that is behind is given back a part of them)
    ruin?.moonBurst(C, 24, q >= 0.99 ? 1 : 0.25 + 0.75 * Math.max(0, (q - 0.35) / 0.65));
    if (world.digs && !wet) ruin?.heave?.(G.x, G.z, R * 1.5, { sods: 40, clods: 96, power: 1.6 });
    // what the ball was made of goes out from where it struck: most of it thrown, some of it broken to nothing
    for (let i = 0; i < used; i++) {
      const s = pool[i];
      if (!s || !s.on || s.mode === 'rest') continue;
      const deep = s.mode === 'dock' && s.rad < Rs - s.thick * 2.2;
      if (deep && Math.random() < 0.55) { s.on = false; free.push(i); continue; }
      tA.set(s.p.x - G.x, 0, s.p.z - G.z); const d = tA.length() || 1; tA.multiplyScalar(1 / d);
      if (d < 0.5) tA.set(Math.cos(i * 2.4), 0, Math.sin(i * 2.4));
      // (thrown far: they come down all over the meadow)
      const out = (10 + 34 * Math.random()) * (0.55 + 0.45 * Math.min(1, d / R)), up = 6 + 21 * Math.random() * (0.4 + 0.6 * sstep(g, g + R, s.p.y));
      s.mode = 'debris'; s.t = 0; s.bounced = 0; s.v.set(tA.x * out + rnd(2), up, tA.z * out + rnd(2)); s.spin = rnd(3); s.ax.set(rnd(1), rnd(1), rnd(1)).normalize();
      // (none comes down on whoever cast it: one that would is thrown short)
      { const h = Math.max(0, s.p.y - g), tt = (up + Math.sqrt(up * up + 48 * h)) / 24; if (Math.hypot(s.p.x + s.v.x * tt - eye.x, s.p.z + s.v.z * tt - eye.z) < 10 + s.size) { s.v.x *= 0.5; s.v.z *= 0.5; } }
      // (it is drawn from inside the ball to where a thing lying on the ground could be)
      s.p.y = Math.max(s.p.y, g + s.thick * 0.4);
    }
    // dust: a wall of it going out along the ground, a column over the middle, and earth thrown high
    for (let i = 0; i < 170; i++) { const a = Math.random() * 6.283, sp = 12 + 34 * Math.random(), r0 = R * (0.4 + 1.1 * Math.random()); spawn({ kind: 2, x: G.x + Math.cos(a) * r0, y: g + 0.6 + 1.5 * Math.random(), z: G.z + Math.sin(a) * r0, vx: Math.cos(a) * sp, vy: 1 + 6 * Math.random(), vz: Math.sin(a) * sp, life: 3.5 + 3.5 * Math.random(), size: [3, 11 + 8 * Math.random()], colour: wet ? [0.9, 0.94, 1] : [0.5, 0.4, 0.29], alpha: 0.5, drag: 0.7 }); }
    for (let i = 0; i < 80; i++) spawn({ kind: 2, x: G.x + rnd(R * 0.9), y: g + 1 + R * 1.4 * Math.random(), z: G.z + rnd(R * 0.9), vx: rnd(4), vy: 7 + 18 * Math.random(), vz: rnd(4), life: 5 + 4 * Math.random(), size: [5, 16 + 9 * Math.random()], colour: wet ? [0.92, 0.95, 1] : [0.42, 0.33, 0.24], alpha: 0.5, drag: 0.5 });
    for (let i = 0; i < 340; i++) { const a = Math.random() * 6.283, sp = 8 + 44 * Math.random(), r0 = R * 1.4 * Math.random(); spawn({ kind: 4, x: G.x + Math.cos(a) * r0, y: g + 0.4, z: G.z + Math.sin(a) * r0, vx: Math.cos(a) * sp, vy: 12 + 40 * Math.random(), vz: Math.sin(a) * sp, life: 2.8 + 2.4 * Math.random(), size: [0.12 + 0.2 * Math.random(), 0.12 + 0.16 * Math.random()], colour: Math.random() < 0.25 ? [0.3, 0.55, 0.14] : Math.random() < 0.5 ? [0.32, 0.2, 0.1] : [0.16, 0.1, 0.06], grav: -17, drag: 0.3, rot: Math.random() * 6.283, spin: rnd(12) }); }
    spawn({ kind: 6, x: G.x, y: g + 4, z: G.z, life: 0.5, size: [20, 110], colour: [1, 0.95, 0.85], alpha: 1.1 });
    if (!wet) { world.mark(G.x, G.z, R * 3, 1, -1); world.mark(G.x, G.z, R * 3, 3, -1); }
    shake = 3.2 * Math.max(0.4, far);
  }

  /** The wall of air the landing sends out, as far as `to` this frame: what its front has just passed is stripped, broken and thrown. */
  function wave(to, dt, eye) {
    const was = waveWas, gone = to / WIDE;
    waveWas = to;
    if (q > 0.75 || (tick % 3) === 0 || to > WIDE - 1.5) { world.scour?.(G.x, G.z, Math.max(0, scoured - 4), to - 4, WIDE); scoured = to; }
    ruin?.wave?.(G, was, to, WIDE, THROW, 0.32 + 0.45 * (1 - q));
    // (what trees it leaves standing it leaves burning; and the ground it passes over is set alight in patches, and blackened)
    for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t], d = Math.hypot(tree.x - G.x, tree.z - G.z); if (d >= was && d < to) { tree.shake = 1; if (!tree.gone && d < 95) { tree.frost = 0; if (d < 60) { tree.burnt = Math.max(tree.burnt, 0.6); tree.burning = 1; } else fire?.kindle(tree); } world.treeChanged(tree); } }
    if (to < 88) {
      const ni = 34 * dt * (0.5 + to / 50) * q;
      for (let q = Math.floor(ni) + (Math.random() < ni % 1 ? 1 : 0); q > 0; q--) {
        const a = Math.random() * 6.283, d = to + 1 + 3 * Math.random(), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d;
        if (Math.abs(x) > 120 || Math.abs(z) > 120 || world.ground(x, z) < world.water + 0.1) continue;
        fire?.ignite(x, z, 3 + 3.5 * Math.random(), 1); world.mark(x, z, 5 + 5 * Math.random(), 0, 0.75);
      }
    }
    // its front: a wall of dust, and what it tears off the ground thrown ahead of it
    const sp = (to - was) / Math.max(dt, 1e-3), n = 200 * dt * (0.4 + to / 60) * (1 - 0.5 * gone);
    for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) {
      const a = Math.random() * 6.283, x = G.x + Math.cos(a) * to, z = G.z + Math.sin(a) * to;
      if (Math.abs(x) > 126 || Math.abs(z) > 126) continue;
      const y = Math.max(world.ground(x, z), world.water), p = Math.random();
      if (p < 0.45) spawn({ kind: 2, x, y: y + 1 + 3 * Math.random(), z, vx: Math.cos(a) * sp * 0.35, vy: 1 + 4 * Math.random(), vz: Math.sin(a) * sp * 0.35, life: 2.6 + 2.4 * Math.random(), size: [3, 10 + 8 * Math.random()], colour: [0.56, 0.47, 0.36], alpha: 0.42 * (1 - 0.6 * gone), drag: 1 });
      else if (p < 0.8) spawn({ kind: 4, x, y: y + 0.3, z, vx: Math.cos(a) * sp * (0.3 + 0.4 * Math.random()), vy: 3 + 10 * Math.random(), vz: Math.sin(a) * sp * (0.3 + 0.4 * Math.random()), life: 1.6 + 1.4 * Math.random(), size: [0.09, 0.09], colour: world.grassAt(x, z) > 0.3 ? [0.3 + 0.2 * Math.random(), 0.6, 0.14] : [0.3, 0.2, 0.11], grav: -6, drag: 0.8, rot: Math.random() * 6.283, spin: rnd(10) });
      else spawn({ kind: 4, x, y: y + 0.3, z, vx: Math.cos(a) * sp * 0.4, vy: 5 + 12 * Math.random(), vz: Math.sin(a) * sp * 0.4, life: 2 + 1.5 * Math.random(), size: [0.1 + 0.16 * Math.random(), 0.1 + 0.12 * Math.random()], colour: Math.random() < 0.5 ? [0.32, 0.2, 0.1] : [0.16, 0.1, 0.06], grav: -14, drag: 0.4, rot: Math.random() * 6.283, spin: rnd(12) });
    }
    // (and when it reaches whoever cast it, they feel it go by)
    const d = Math.hypot(eye.x - G.x, eye.z - G.z);
    if (!passed && to >= d) { passed = true; bump = Math.max(bump, 0.6); }
  }

  const api = {
    /** Whether one is in the sky or coming down (another cannot be begun). */
    get busy() { return phase !== 'idle' && !(phase === 'after' && since > 2.5); },
    /** Which part of it this is: idle, rise, gather, hush, fall, after. */
    get phase() { return phase; },
    /** How far it has got, 0 to 1: how hard it pulls, how big the ball is. */
    get heat() { return phase === 'gather' || phase === 'hush' ? heat : phase === 'rise' ? 0.04 : 0; },
    get centre() { return C; }, get ground() { return G; }, get radius() { return R; },
    /** For the page and the eye: how dark the day is, how shaken the view, how much the staff shakes in the hand, how much wider the eye opens, a blink of white. */
    get dark() { return dark; }, get shake() { return shake; }, get tremble() { return tremble; }, get fov() { return fov - 7 * punch; }, get white() { return white; }, get pace() { return pace; },
    /** The ring in the air: round the place it landed, or round the ball when it is crushed. */
    get shockR() { return shockR; }, get shockP() { return phase === 'after' || phase === 'fall' || ringT < 0.6 ? shockP : 0; }, get shockAt() { return shockAt; },
    /** How much of the sun it covers (0 to 1), and the light of its beam on the place under it. */
    get cover() { return cover; }, light,
    /** How much of it this machine is being given (1: all), and how long its frames have been of late (ms). */
    get quality() { return q; }, get frame() { return frame; },
    /** Falling: how much of its fire's light is on everything in sight (0 to 1). */
    get blaze() { return phase === 'fall' ? 0.14 * hot : phase === 'after' ? burnA : 0; },
    /** Crushed: the ink of the instant (1, -1 or 0); and how hard it bends what is seen round it, and draws it in (0 none). */
    get ink() { return ink; }, get lens() { return phase === 'gather' || phase === 'hush' ? lens : 0; }, get lensPull() { return lensPull; },
    /** The landing's instant and what follows it, for the page (`on`: there is one); and the dust of its shock. */
    post, dust,
    /** How long since it landed (s); -1 if it has not. */
    get landed() { return phase === 'after' ? since : -1; },
    /** How still it has gone (0 to 1): the moment before it falls. */
    get quiet() { return quiet; },
    /** A slab struck the ball this frame: how big (0 to 1). */
    get thud() { return thud; },
    /** For looking into it. */
    get counts() { return { slabs: pool.filter((s) => s?.on).length, flying: pool.filter((s) => s?.on && (s.mode === 'fly' || s.mode === 'wrench')).length, lying: pool.filter((s) => s?.on && s.mode === 'rest').length, stones, used, Rs: +Rs.toFixed(2), crushed: crushN, pack: +packNow.toFixed(3), struck, cover: +cover.toFixed(2) }; },

    /** Begun: the bead leaves the staff's head. */
    begin(tip, eye) {
      sounding = true;
      // (a machine that is behind before it is even cast begins with less)
      if (quality === null) q = Math.min(most(), q, frame > 25 ? Math.max(0.35, 1 - (frame - 21) / 16) : 1, (ruin?.behind ?? 0) > 0.3 ? 0.5 : 1);
      // (what the last one left lying stays where it lies; only what was still in the air is cleared)
      for (const s of pool) if (s?.on && s.mode !== 'rest' && s.mode !== 'debris') { s.on = false; free.push(s.i); }
      phase = 'rise'; held = 0; age = 0; turn = 0; R = ORB; vol = 0; asked = 0; debt = 0; heat = 0; stones = 0; quiet = 0;
      hot = 0; burn.visible = false; light.r = 36; light.c = [2.3, 2.25, 2.1]; cloud.hide(); burnA = 0; shell.visible = false; dust.on = false;
      got = 0; struck = false; hit = 0; Rs = ORB; pack = packNow = PACK[0]; crushN = 0; crushT = -1; snapped = false; snapReal = 9; flare = surge = punch = 0; ringT = 9; crack = deep = ink = lens = lensPull = 0; post.on = false; fissures.length = 0;
      from.copy(tip); C.copy(tip); goal.copy(eye).addScaledVector(SUN, FAR);
      G.set(goal.x, world.ground(goal.x, goal.z), goal.z);
      say('gatherRise', { x: C.x, y: C.y, z: C.z });
    },
    /** Held a little longer. Says when it can be held no more. */
    hold(dt) { if (phase !== 'rise' && phase !== 'gather') return true; held += dt; return held >= LAST; },
    /** Let go: it stills, and then it falls. */
    release() {
      if (phase === 'rise') { phase = 'fade'; since = 0; return; }
      if (phase === 'gather') { phase = 'hush'; since = 0; say('gatherHush', { R }); }
    },
    /** Everything it made is taken away (the meadow is being put back). */
    clear() {
      // (and whatever of it is still sounding is stopped)
      if (phase !== 'idle' || sounding) { sounding = false; say('gatherClear', {}); }
      // (what it holds is let go where it is; if it holds nothing, nothing is disturbed)
      if ((phase === 'gather' || phase === 'hush' || phase === 'fall') && stones > 0) ruin?.moonBurst(C, 0);
      phase = 'idle'; for (const s of pool) if (s?.on) s.on = false;
      free.length = 0; for (let i = POOL - 1; i >= 0; i--) free.push(i);
      for (let i = 0; i < used; i++) slabs.setMatrixAt(i, M.makeScale(0, 0, 0));
      slabs.instanceMatrix.needsUpdate = true; used = 0; slabs.count = 0;
      orb.visible = aura.visible = core.visible = false; dark = shake = tremble = fov = white = shockP = clear = quiet = cover = gold = flare = surge = punch = bump = 0; pace = 1; ringT = 9; crushT = -1;
      hot = 0; burn.visible = false; cloud.hide(); burnA = 0; shell.visible = false; dust.on = false; hollow = null;
      ray.set(C, C, 0, 0.1, 0.1, [1, 1, 1], [1, 1, 1], 0); light.power = 0; crack = deep = ink = lens = lensPull = 0; post.on = false; fissures.length = 0; blowK = 0; world.blow?.(blowDir, 0, 0);
      if (fx.attract === pull) fx.attract = null;
      U.uHole.value.w = 0; U.uPush.value[3].w = 0; world.eclipse?.(0, 0, 0); if (world.dugLater) world.dugLater.length = 0;
    },
    /** The programs it draws with are built before it is first cast (a frame of them, out of sight). */
    warm(p) { C.copy(p); R = 2; orb.visible = aura.visible = core.visible = true; aura.material.uniforms.uOn.value = 0.01; orb.position.copy(p); aura.position.copy(p); core.position.copy(p); orb.scale.setScalar(0.01); aura.scale.setScalar(0.01); core.scale.setScalar(0.01); slabs.count = 1; slabs.setMatrixAt(0, M.makeScale(0.001, 0.001, 0.001).setPosition(p)); slabs.instanceMatrix.needsUpdate = true; warming = 3; },

    update(dt, realDt, camera) {
      const eye = camera.position;
      if (warming > 0) { if (--warming === 0) { orb.visible = aura.visible = core.visible = false; slabs.count = used; if (!used) slabs.setMatrixAt(0, M.makeScale(0, 0, 0)); R = 0; } return; }
      pace = 1; thud = 0; light.power = 0; govern(realDt);
      let wantDark = 0, wantFov = 0, wantShake = 0, wantClear = 0, wantCover = 0, wantGold = 0, on = 0, haste = 1, rayP = 0, rayW = 0.5;
      const far = Math.max(0, 1 - Math.hypot(G.x - eye.x, G.z - eye.z) / 160);
      crack = Math.max(0, crack - realDt * 1.5); ink = 0;
      flare = Math.max(0, flare - realDt * 2.2); surge = Math.max(0, surge - dt * 0.9); punch = Math.max(0, punch - realDt * 3.5); bump = Math.max(0, bump - dt * 1.3); snapReal += realDt; ringT += dt;
      if (phase === 'rise' || phase === 'fade') {
        age += dt;
        // it goes up from the staff to its place before the sun, slowly and then fast and then slowly
        goal.copy(eye).addScaledVector(SUN, FAR);
        const u = sstep(0, 1, age / RISE);
        C.lerpVectors(from, goal, u); C.y += Math.sin(u * Math.PI) * 5;
        G.set(goal.x, world.ground(goal.x, goal.z), goal.z);
        on = phase === 'fade' ? Math.max(0, 1 - (since += dt) / 0.5) : Math.min(1, age / 0.4);
        // (the clouds draw back as it goes; and as it comes before the sun, the day goes out)
        wantClear = u; wantCover = phase === 'fade' ? 0 : sstep(0.84, 1, u); wantDark = 0.05 * u; tremble = 0.05 * u;
        if (phase === 'fade' && since > 0.5) { api.clear(); return; }
        if (phase === 'rise' && age >= RISE) { phase = 'gather'; C.copy(goal); got = 0; }
      } else if (phase === 'gather' || phase === 'hush') {
        age += dt; got += dt;
        const hush = phase === 'hush', hk = hush ? Math.min(1, (since += dt) / HUSH) : 0;
        // (it keeps its place before the sun as they move, unhurriedly)
        if (!hush) { goal.copy(eye).addScaledVector(SUN, FAR); C.lerp(goal, 1 - Math.exp(-dt * 1.6)); G.set(C.x, world.ground(C.x, C.z), C.z); }
        // the ball packed tight is as big as what has reached it; packed loose, as it is until it has been crushed, it is bigger
        Rs += (radiusOf() - Rs) * Math.min(1, dt * 4);
        heat = Math.min(1, (Rs - ORB) / (RMAX - ORB) * 0.75 + Math.min(1, held / 18) * 0.25);
        // ---- its beam: light gathers on it, and is let down on the ground under it; and where that strikes, the place begins to come apart ----
        under.set(C.x, C.y - R * 0.8, C.z); foot.set(G.x, G.y - 1.5, G.z);
        if (!struck && !hush) {
          flare = Math.max(flare, 0.9 * sstep(0, BEAM, got));
          if (got >= BEAM) { foot.lerpVectors(under, foot, Math.min(1, (got - BEAM) / DOWN)); rayP = 3.2; rayW = 0.9; }
          if (got >= BEAM + DOWN) strike(far);
        } else if (struck) {
          // (wide and white as it strikes; then a thin standing light, which what is taken goes up beside)
          hit += dt;
          const k = Math.exp(-hit * 2.6);
          rayP = (0.45 + 2.8 * k + 0.5 * heat + 1.4 * flare) * (1 - hk); rayW = 0.7 + 2.4 * k + 0.8 * heat + 1.3 * flare;
          Object.assign(light, { x: G.x, y: G.y + 6, z: G.z, power: (0.1 + 0.8 * k + 0.08 * heat + 0.5 * flare) * (1 - hk) });
          const m = hush ? 0 : (10 + 30 * heat) * dt;
          for (let q = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); q > 0; q--) spawn({ kind: 3, x: G.x + rnd(rayW * 1.4), y: G.y + 0.5 + 6 * Math.random(), z: G.z + rnd(rayW * 1.4), vy: 6 + 9 * Math.random(), life: 1 + 0.8 * Math.random(), size: [0.16, 0.04], colour: [1, 0.98, 0.92] });
        }
        // ---- the crushes: twice, early, it is forced in on itself. It strains, swelling a little; then all at once it is smaller ----
        if (!hush && struck && crushN < CRUSH.length && crushT < 0 && ORB + (Rs - ORB) * pack >= CRUSH[crushN]) { crushT = 0; say('gatherStrain', { n: crushN, R }); }
        let strain = 0;
        if (crushT >= 0) {
          crushT += dt;
          const to = PACK[crushN + 1], e = crushT - STRAIN;
          // (straining: light comes into the cracks it is about to have, and it swells a little against what holds it)
          if (e < 0) { strain = crushT / STRAIN; packNow = pack * (1 + 0.05 * sstep(0, 1, strain)); deep = crushN + strain; crack = Math.max(crack, 0.55 * strain * strain); }
          else {
            if (!snapped) crush(far);
            // (in, past where it will rest, and back out to it)
            packNow = e < 0.085 ? pack * 1.05 + (to * 0.92 - pack * 1.05) * (e / 0.085) ** 2 : to * (1 - 0.08 * Math.exp(-(e - 0.085) * 8) * Math.cos((e - 0.085) * 24));
            deep = crushN + 1;
            if (e > 0.75) { pack = packNow = to; crushT = -1; crushN++; snapped = false; }
          }
        }
        R = ORB + (Rs - ORB) * packNow;
        // (let go before it has been crushed home, it is pressed home in the stillness)
        if (hush && crushT < 0 && packNow > 1) { packNow = Math.max(1, packNow - dt * 1.4 * packNow); pack = packNow; R = ORB + (Rs - ORB) * packNow; }
        // (the instant of it is held, as a blow is, in ink: black and white and nothing between, and then the same turned about)
        if (snapReal < 0.11) pace = 0.06;
        ink = snapReal < 0.04 ? -1 : snapReal < 0.075 ? 1 : 0;
        // (and what is seen round the ball is bent toward it: a little always, more as it strains, hard as it is crushed)
        lens = (0.05 + 0.1 * heat + 0.3 * strain * strain + 0.55 * surge * surge) * (1 - hk); lensPull = 0.08 * strain + 0.32 * Math.max(0, 1 - snapReal / 0.22);
        // what is asked for is a little more each second, the more the longer it is held
        // (asked for by what has been torn up, not by what has arrived: or the ball would always be three seconds behind)
        const Ra = Math.cbrt(ORB ** 3 + (3 * asked) / (4 * Math.PI));
        if (!hush && struck && Ra < RMAX) debt += 4 * Math.PI * Ra * Ra * (0.3 + 0.62 * sstep(0, 4.5, hit)) * dt;
        // (it reaches a little way at first, from where the light struck, and then further and further)
        const reach = (14 + 40 * Math.min(1, Rs / RMAX)) * (0.5 + 0.5 * sstep(0, 2.5, hit));
        // the land: a slab is as big as suits the ball it is going to; the first ones are small
        let tries = 0, dugNow = false;
        while (!hush && struck && debt > 0 && tries++ < 4) {
          const size = (0.48 * Ra + 1.1) * (0.8 + 0.4 * Math.random()), p = site(eye, reach, tB);
          if (!p) break;
          let dug = false;
          // (the hole it leaves: one a frame at most, and none where the ground is already taken deep. Each cost 7 ms when they reached as far as a crater's rim does)
          if (world.digs) { const was = world.dugAt?.(p.x, p.z) ?? 0; dug = was < -0.3; if (!dugNow && was > -1.6 && (size > 2.2 || Math.random() < 0.5) && (q > 0.75 || Math.random() < q)) { dugNow = true; world.dig(p.x, p.z, size * 0.62, Math.min(2.6, size * 0.34), { lip: 0.03, rays: 0, spread: 1.65, later: true }); } }
          if (!tear(p.x, p.z, size, dug)) { debt = 0; break; }
          debt -= 0.4 * size * size * size * 0.62; asked += 0.4 * size * size * size * 0.62;
        }
        // (the physics is told of the holes one at a time, every other frame, and of all that are left in the stillness, a little a frame)
        if (hush && since < 0.1) world.tellDug?.(Infinity, 2, true); else if ((tick++ % (q > 0.75 ? 2 : 4)) === 0) world.tellDug?.(1);
        // the stones of what is built, and the trees: a share of what is in reach each second, more as it grows; and when it is crushed, what is on its way is snatched in
        haste = hush ? 6 : 1 + 5 * surge;
        if (ruin) stones = ruin.moon(C, Rs, [axis.x, axis.y, axis.z, turn], G, reach + 8, hush || !struck || hit < 0.5 ? 0 : (0.5 + 2.6 * heat + 2 * surge) * (0.4 + 0.6 * q), dt, haste, packNow, ORB, Math.round(220 + 780 * q));
        // dust and torn grass, going up to it from all the ground under it
        // (and the air itself is seen going in to it: thin streaks, from all round, faster as it strains and all at once as it is crushed)
        const ns = hush || !struck ? 0 : (16 + 50 * heat + 70 * strain + 220 * surge) * dt;
        for (let q = Math.floor(ns) + (Math.random() < ns % 1 ? 1 : 0); q > 0; q--) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const d0 = R * (2 + 3.5 * Math.random()) + 4, sp = 30 + 40 * Math.random() + 70 * surge; spawn({ kind: 5, x: C.x + tA.x * d0, y: C.y + tA.y * d0, z: C.z + tA.z * d0, vx: -tA.x * sp, vy: -tA.y * sp, vz: -tA.z * sp, life: Math.min(0.5, (d0 - R) / sp), size: [0.05, 0.05], colour: [1, 0.97, 0.9], alpha: 0.4, rot: 40 + 40 * Math.random() }); }
        const n = hush || !struck ? 0 : (26 + 150 * heat) * dt;
        for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) {
          const a = Math.random() * 6.283, d = reach * Math.sqrt(Math.random()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d, gy = Math.max(world.ground(x, z), world.water), p = Math.random();
          if (p < 0.5) { if (world.grassAt(x, z) > 0.3) spawn({ kind: 4, x, y: gy + 0.3, z, vx: rnd(1), vy: 1.5 + 3 * Math.random(), vz: rnd(1), life: 3.5 + 1.5 * Math.random(), size: [0.09, 0.09], colour: Math.random() < 0.8 ? [0.3 + 0.2 * Math.random(), 0.6, 0.14] : [1, 0.95, 0.85], rot: Math.random() * 6.283, spin: rnd(9) }); }
          else if (p < 0.8) spawn({ kind: 4, x, y: gy + 0.2, z, vx: rnd(1), vy: 2 + 3 * Math.random(), vz: rnd(1), life: 3.5 + 1.5 * Math.random(), size: [0.07 + 0.1 * Math.random(), 0.07 + 0.08 * Math.random()], colour: Math.random() < 0.5 ? [0.32, 0.22, 0.12] : [0.2, 0.14, 0.08], rot: Math.random() * 6.283, spin: rnd(11) });
          else spawn({ kind: 2, x, y: gy + 0.4, z, vx: rnd(0.8), vy: 1 + 2 * Math.random(), vz: rnd(0.8), life: 3 + 2 * Math.random(), size: [0.6, 2.8], colour: [0.5, 0.4, 0.28], alpha: 0.16, drag: 0.3 });
        }
        Object.assign(pull, { x: C.x, y: C.y, z: C.z, pull: hush ? 0 : 16 + 36 * heat + 44 * surge, kill: R + 0.6 });
        fx.attract = pull;
        const strength = (struck ? 0.35 + 0.9 * heat + 0.6 * surge : 0.12) * (1 - hk);
        U.uHole.value.set(C.x, C.y, C.z, Math.min(1.4, strength));
        // (the grass leans toward the place under it: no more than leans, or it lies flat and pale for fifty metres round)
        U.uPush.value[3].set(G.x, G.z, reach, -0.55 * Math.min(1, strength) - 0.3 * surge * (1 - hk));
        for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t], d = Math.hypot(tree.x - G.x, tree.z - G.z); if (d < reach + 12 && tree.clumps.length) { tree.shake = Math.max(tree.shake ?? 0, 0.7 * strength * (1 - d / (reach + 12))); world.treeChanged(tree); } }
        turn += dt * (0.1 + 0.16 * heat + 1.1 * surge * surge) * (1 - hk);
        // (the rings that go out: along the grass from where the light struck, and from under the ball when it is crushed, with one in the air round it)
        if (struck && hit < 0.8) { U.uShock.value.set(G.x, G.z, 3 + 55 * hit, 2.2 * (1 - hit / 0.8)); ringOn = true; }
        else if (ringT < 0.6) { shockAt.copy(C); shockR = R * (1.15 + 5 * ringT); shockP = 0.55 * (1 - ringT / 0.6); U.uShock.value.set(G.x, G.z, 6 + 85 * ringT, 2.4 * (1 - ringT / 0.6)); ringOn = true; }
        else if (ringOn) { U.uShock.value.w = 0; ringOn = false; }
        on = 1;
        // the day is gone, and what light there is goes to gold; the eye opens, and everything shakes: a little, and then more; and at the last, not at all
        wantClear = 1; wantCover = 1; wantGold = struck ? 0.2 + 0.8 * heat : 0; wantDark = (0.1 + 0.2 * heat) * (1 - 0.25 * hk); wantFov = 2 + 6 * heat;
        wantShake = (0.035 + 0.2 * heat * heat + 0.22 * strain * strain) * (1 - hk) * Math.max(0.35, far);
        tremble = (0.1 + 0.55 * heat + 0.5 * strain + 0.6 * surge) * (1 - hk);
        quiet = hk;
        if (hush) {
          // (in on itself, by a hand's breadth: everything on it is pressed home)
          if (since >= HUSH) {
            phase = 'fall'; since = 0; vy = 0; fellFrom = C.y; hot = 0; say('gatherFall', { R });
            hollow = world.digs && world.digPlan && world.ground(G.x, G.z) >= world.water ? world.digPlan(G.x, G.z, R * 2.1, Math.min(9.5, R * 0.8), { rays: 1 }) : null;
          }
        }
      } else if (phase === 'fall') {
        since += dt; vy += 27 * dt * Math.min(1, since / 0.35); C.y -= vy * dt;
        if (hollow && !hollow.done) hollow.work(1.2);
        if (ruin) stones = ruin.moon(C, Rs, [axis.x, axis.y, axis.z, turn], G, 0, 0, dt, true, packNow, ORB);
        // It burns the air it comes down through, as a thing does that falls out of the sky: fire under it, a wake of
        // it behind, embers and smoke left where it has been, its own underside red and then white, a ring of bent
        // air round it, and its light on the ground it is coming to.
        hot = sstep(0.05, 0.6, since);
        const nb = 240 * dt * hot;
        for (let q = Math.floor(nb) + (Math.random() < nb % 1 ? 1 : 0); q > 0; q--) {
          const a = Math.random() * 6.283, p = Math.random(), rr = R * (0.85 + 0.3 * Math.random()), x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr;
          if (p < 0.5) spawn({ kind: 1, x, y: C.y - R * 0.3 * Math.random(), z, vx: Math.cos(a) * (3 + 8 * Math.random()), vy: 2 + 7 * Math.random(), vz: Math.sin(a) * (3 + 8 * Math.random()), life: 0.7 + 0.9 * Math.random(), size: [0.14, 0.04], colour: Math.random() < 0.3 ? [1, 0.92, 0.7] : [1, 0.5, 0.12], grav: -4, drag: 0.6 });
          else if (p < 0.8) spawn({ kind: 0, x, y: C.y + R * (0.55 + 0.5 * Math.random()), z, vx: Math.cos(a) * 2, vy: 3 + 5 * Math.random(), vz: Math.sin(a) * 2, life: 0.35 + 0.4 * Math.random(), size: [R * 0.16, R * 0.4], colour: [1, 1, 1], drag: 1.2 });
          else spawn({ kind: 2, x: C.x + rnd(R * 0.6), y: C.y + R * (1 + Math.random()), z: C.z + rnd(R * 0.6), vx: rnd(1.5), vy: 2 + 3 * Math.random(), vz: rnd(1.5), life: 2 + 1.5 * Math.random(), size: [2, 5 + R * 0.5], colour: [0.13, 0.11, 0.1], alpha: 0.38, drag: 0.6 });
        }
        shockAt.copy(C); shockR = R * 1.4; shockP = 0.5 * hot;
        light.r = 70; light.c = [2.6, 1.0, 0.3];
        Object.assign(light, { x: G.x, y: G.y + 3 + (C.y - G.y) * 0.35, z: G.z, power: hot * (0.5 + 0.8 * (1 - Math.min(1, (C.y - G.y) / 40))) });
        turn += dt * 0.05;
        on = Math.max(0, 1 - since / 0.4); quiet = Math.max(0, 1 - since / 0.5);
        // (it drops from before the sun, and the day comes back all at once)
        wantClear = 1; wantCover = 0; wantGold = 0.6; wantDark = 0.2; wantFov = 6 + 3 * hot; wantShake = 0.1 + 0.5 * Math.min(1, since / 1.2); tremble = 0.3;
        U.uHole.value.w = 0; U.uPush.value[3].w = 0;
        if (ringOn) { U.uShock.value.w = 0; ringOn = false; }
        if (fx.attract === pull) fx.attract = null;
        if (C.y - R * 0.8 <= world.ground(G.x, G.z)) land(eye);
      } else if (phase === 'after') {
        real += realDt;
        // The instant it lands, in the Cleave's own beats (cleave.js; drawn by the page): two frames of the day in two
        // colours with light along the ground where it struck; a blink; four frames of the dark, the world its edges
        // in gold and the picture knocked about; a blink; and the day coming back through gold. The world all but
        // stands still for them. Then a ball of glass swells from the place, with the game's circles going out along
        // the ground under it, and passes over whoever cast it.
        const f = Math.floor(real / FR), dome = Math.max(0, real - BEATS * FR), near = eye.distanceTo(G);
        post.on = real < BEATS * FR + 1.7; post.frame = f; post.mode = 0; post.k = 0; post.circle = 0; post.camera = camera;
        if (f < 2) { post.mode = 1; post.k = f; post.circle = 2; }
        else if (f < 3) { post.mode = 2; post.k = 0.1; post.circle = 3; }
        else if (f < 7) { post.mode = 3; post.k = (f - 3) / 4; post.circle = 2; }
        else if (f < 8) { post.mode = 2; post.k = 1.1; post.circle = 3; }
        else if (f < BEATS) { post.mode = 4; post.k = f === 8 ? 0.35 : 0.72; }
        pace = f < BEATS ? 0.02 : 1;
        since += dt;
        // (the line of light it is struck along: level, through the place, as the eye sees it)
        tA.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
        tB.copy(G).addScaledVector(tA, -R * 3.2).setY(G.y + 1).project(camera); tC.copy(G).addScaledVector(tA, R * 3.2).setY(G.y + 1).project(camera);
        if (tB.z < 1 && tC.z < 1) { post.a.set(tB.x * 0.5 + 0.5, tB.y * 0.5 + 0.5); post.b.set(tC.x * 0.5 + 0.5, tC.y * 0.5 + 0.5); } else { post.a.set(-2, -2); post.b.set(-2.1, -2); }
        post.C.set(G.x, G.y + 2.5, G.z); post.M.set(G.x - eye.x, 0, G.z - eye.z).normalize(); post.D = DOME;
        post.age = dome > 0 && dome < 1.5 ? dome : 0; post.fringe = dome > 0 ? Math.max(0, 1 - dome / 0.9) * 0.9 : 0;
        post.haze = dome > 0 ? Math.max(0, 1 - dome * 0.6) ** 2 : 0;
        // (the ball of glass reaches them: they are struck by it)
        // (as the frames let go: a blink of white, a ball of fire that rolls up out of the place and stands over it as smoke, and its light on everything)
        if (f >= BEATS && !flashed) { flashed = true; white = 0.9; }
        burnA = f < BEATS ? 0 : 0.85 * Math.exp(-since * 0.75);
        { const rb = 5 + 27 * (1 - Math.exp(-since * 2.2)) + 1.6 * since; if (f >= BEATS && since < 13.5) cloud.set(tD.set(G.x, G.y, G.z), rb, rb * 0.5 + 8.5 * Math.max(since - 0.4, 0) ** 1.15, since); else cloud.hide(); }
        light.r = 140; light.c = [2.8, 1.1, 0.35]; Object.assign(light, { x: G.x, y: G.y + 12, z: G.z, power: f < BEATS ? 0 : 1.7 * Math.exp(-since * 0.45) });
        // The shock: it stands a tenth of a second where it was made, and then goes out at 78 m a second, over
        // whoever cast it and on, out of sight. As it passes them: a blink of white, and the eye is thrown about.
        const Rw = DOME * (0.3 + 7.5 * Math.max(dome - 0.1, 0)), wOn = dome > 0 ? Math.min(1, dome / 0.05) * (1 - sstep(70, 260, Rw)) : 0;
        shell.visible = wOn > 0.01; shell.position.copy(post.C); shell.scale.setScalar(Math.max(0.1, Rw));
        shell.material.uniforms.uOn.value = wOn * 0.6; shell.material.uniforms.uFloor.value = G.y; shell.material.uniforms.uWide.value = Rw;
        // (and behind its front, the dust it raises: thick for some metres and thinning for many more, thicker the further it has come over the ground, until it is spent)
        dust.on = dome > 0.1 && Rw < 300; dust.C.copy(post.C); dust.R = Rw; dust.T = 14 + 0.26 * Rw; dust.floor = G.y; dust.tall = 7 + 0.14 * Rw;
        dust.power = 0.42 * Math.min(1, (Rw - 3) / 12) * (1 - sstep(120, 300, Rw));
        // (it is heard coming, a third of a second before it is there)
        if (!whooshed && dome > 0 && Rw >= near - 26) { whooshed = true; say('gatherWhoosh', { near: 1 - Math.min(1, near / WIDE), lead: Math.max(0, (near - Rw) / 78) }); }
        if (!domed && dome > 0 && Rw >= near) {
          domed = true; bump = 1; white = Math.max(white, 0.45); say('gatherWave', { near: 1 - Math.min(1, near / WIDE) });
          // (and as it goes over them, what it carries goes by them: dust, grit and streaks of air, from where it came, fast)
          tA.set(eye.x - G.x, 0, eye.z - G.z).normalize(); tB.set(-tA.z, 0, tA.x);
          for (let i = 0; i < 240; i++) {
            const back = 2 + 34 * Math.random(), side = rnd(18), sp = 45 + 40 * Math.random(), x = eye.x - tA.x * back + tB.x * side, z = eye.z - tA.z * back + tB.z * side, y = eye.y - 1.4 + 6 * Math.random() * Math.random(), p = Math.random();
            if (p < 0.4) spawn({ kind: 2, x, y, z, vx: tA.x * sp, vy: rnd(2), vz: tA.z * sp, life: 0.5 + 0.5 * Math.random(), size: [1.5, 5 + 4 * Math.random()], colour: [0.6, 0.5, 0.38], alpha: 0.4, drag: 0.5 });
            else if (p < 0.7) spawn({ kind: 5, x, y, z, vx: tA.x * sp * 1.3, vy: rnd(1), vz: tA.z * sp * 1.3, life: 0.3 + 0.3 * Math.random(), size: [0.035, 0.035], colour: [1, 0.96, 0.88], alpha: 0.5, rot: 40 + 50 * Math.random() });
            else spawn({ kind: 4, x, y, z, vx: tA.x * sp + rnd(5), vy: 1 + 5 * Math.random(), vz: tA.z * sp + rnd(5), life: 0.8 + 0.8 * Math.random(), size: [0.08 + 0.12 * Math.random(), 0.08 + 0.1 * Math.random()], colour: Math.random() < 0.4 ? [0.3, 0.55, 0.14] : [0.3, 0.2, 0.11], grav: -4, drag: 0.4, rot: Math.random() * 6.283, spin: rnd(14) });
          }
        }
        // then its wall of air goes out over the whole meadow, fast and then slower, and the ground cracks open behind it
        const to = R * 0.5 + (WIDE - R * 0.5) * (1 - Math.exp(-since * 0.85));
        if (since < 6.5) wave(to, dt, eye);
        if (world.gash && fissures.length && (tick % 5) === 0 && to > fissures[fissures.length - 1].far * 0.7) { const c = fissures.pop(); world.gash(c.pts, c.w, c.depth, { later: true }); }
        if (world.dugLater?.length) world.tellDug(Infinity, f < BEATS ? 3 : 2, true);
        tick++;
        // (the view bends along its skin, and the grass goes flat under it)
        shockAt.copy(post.C); shockR = Rw; shockP = dome > 0 ? 2.6 * (Rw < near ? 1 : Math.max(0, 1 - (Rw - near) / 70)) : 0;
        U.uShock.value.set(G.x, G.z, dome > 0 ? Rw : 0, dome > 0 ? 7 * (1 - sstep(60, 200, Rw)) : 0);
        // (the clouds over the place are blown away in a ring that goes out across the sky)
        blowR = 1.6 * (1 - Math.exp(-since * 1.1)); blowK = 1;
        blowDir.set(G.x - eye.x, 240, G.z - eye.z).normalize();
        wantShake = (3.6 * Math.exp(-since * 0.9) + 4.2 * bump * bump) * Math.max(0.5, far); shake = Math.max(shake, wantShake);
        wantDark = 0.3 * Math.exp(-since * 1.2); wantFov = -6 * Math.exp(-since * 4) + 9 * bump; tremble = 0;
        white = Math.max(0, white - realDt * 1.9);
        wantClear = Math.max(0, 1 - since / 4); wantGold = 0.5 * Math.exp(-since * 0.7);
        if (since > 13.5 && !pool.some((s) => s?.on && s.mode === 'debris')) { phase = 'idle'; post.on = false; cloud.hide(); shell.visible = false; dust.on = false; light.power = 0; U.uShock.value.w = 0; }
      // (what is left to tell the physics of the dug ground is told a piece at a time: all at once it was a tenth of a second)
      } else { tremble = 0; quiet = 0; white = Math.max(0, white - realDt * 3); post.on = false; if (world.dugLater?.length && (tick++ & 1) === 0) world.tellDug(1); }
      // (the clouds come back over half a minute)
      if (phase !== 'after' && blowK > 0) blowK = Math.max(0, blowK - dt / 28);
      world.blow?.(blowDir, blowR, blowK);
      Qm.setFromAxisAngle(axis, turn); Qi.copy(Qm).invert();
      draw(dt, haste);
      if (phase !== 'idle') show(camera);
      // (its beam while it gathers; and falling, the same ribbon is its wake of fire, from the ball up to where it fell from)
      if (phase === 'fall') ray.set(tA.set(C.x, C.y + R * 1.05, C.z), tB.set(C.x, fellFrom + R * 2.2, C.z), 0, R * 0.7, R * 0.1, [1.5, 0.36, 0.06], [2.4, 1.2, 0.4], 1.1 * hot);
      else ray.set(under, foot, 0, 0.3 + R * 0.1, rayW, [1.5, 1.5, 1.42], [2.6, 2.6, 2.5], phase === 'gather' || phase === 'hush' ? rayP : 0);
      aura.material.uniforms.uOn.value = on * (R < ORB * 3 ? 1 : Math.max(0.35, 1 - (R - ORB * 3) / 8)) * (1 + 1.8 * flare);
      slabMat.uniforms.uBack.value = clear; core.material.uniforms.uBack.value = clear; slabMat.uniforms.uFine.value = core.material.uniforms.uFine.value = q > 0.6 ? 1 : 0; slabMat.uniforms.uCrack.value = crack; slabMat.uniforms.uDeep.value = deep; slabMat.uniforms.uHot.value = phase === 'fall' ? hot : 0; core.material.uniforms.uHot.value = phase === 'fall' ? hot : 0; slabMat.uniforms.uBall.value.set(C.x, C.y, C.z, Math.max(R, ORB)); core.material.uniforms.uCrack.value = crack;
      dark += (wantDark - dark) * Math.min(1, realDt * 1.6);
      fov += (wantFov - fov) * Math.min(1, realDt * 3);
      shake += (wantShake - shake) * Math.min(1, realDt * (wantShake > shake ? 4 : 2.2));
      clear += (wantClear - clear) * Math.min(1, realDt * 1.5);
      cover += (wantCover - cover) * Math.min(1, realDt * (wantCover > cover ? 7 : 3.5)); if (cover < 0.004 && wantCover === 0) cover = 0;
      gold += (wantGold - gold) * Math.min(1, realDt * 1.5); if (gold < 0.004 && wantGold === 0) gold = 0;
      world.eclipse?.(clear, cover, gold, Math.asin(Math.min(0.9, Math.max(ORB, R * 0.92) / Math.max(4, eye.distanceTo(C)))));
    },
  };
  let warming = 0, tick = 0, ringOn = false;
  return api;
}
