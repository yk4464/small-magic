// The wizard, as a player is seen from outside: a figure with recorded moves, lit as everything in the meadow is
// lit, with the staff in his right hand and his fingers closed round it.
//
// He is not played a move at a time. He is told each frame how whoever he stands for is moving and what they are
// doing with a spell, and makes of it the mix of moves that fits: his legs by how fast and which way he goes over
// the ground, his arms by the spell when there is one. So the same few numbers move him whether they come from the
// keys, from another player far away, or from a list of things to do.
//
// The figure and his moves are not in a copy of this repository (MISSING_ASSETS.md): without public/people/wizard.glb
// there is no wizard, and the game says so in the console and goes on.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneFigure } from 'three/addons/utils/SkeletonUtils.js';
import { AIR, GROUND } from './air.js';
import { createHeld, GRIP } from './staff.js';

const V = () => new THREE.Vector3();
const RAD = Math.PI / 180;
const ramp = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
// the staff where his hand closes on it: how thick its wrapped grip is (m, to its middle), and how thick his palm is
// under the line of his hand's bones
const SHAFT = 0.0285, PALM = 0.016;

// The moves he is made of, out of all that were recorded.
const WAYS = ['forward', 'back', 'left', 'right'];
const MOVES = {
  idle: 'standing idle',
  ...Object.fromEntries(WAYS.map((w) => [`walk ${w}`, `standing walk ${w}`])),
  ...Object.fromEntries(WAYS.map((w) => [`run ${w}`, `standing run ${w}`])),
  sprint: 'standing sprint forward',
  jump: 'standing jump running',
  // a spell thrown at once: the hand with the staff is drawn back and thrust out
  quick: 'standing 1h magic attack 01',
  // a spell gathered and let go: both arms go up and wide as it gathers, and are thrown forward
  big: 'standing 2h magic attack 01',
  // a ward held up before him; a blow taken; and the last of him
  block: 'standing block idle',
  react: 'standing react small from front',
  death: 'standing react death backward',
};
// where in those recordings each part of a spell is (seconds)
const QUICK = { from: 0.62, to: 1.5, rate: 1.7 };
const BIG = { low: 0.25, high: 1.05, to: 2.25, rate: 1.5 };
// A spell poured has no recorded move: his arms are stilled, his other arm stays at his side, and the hand with the
// staff is brought before him, the staff tipped forward at what it is poured on. Where that hand is held, as he
// faces (m forward, to his right, and above his hips), and how far the staff's head is raised from level (degrees).
const POUR = { forward: 0.42, right: 0.28, up: 0.22, raised: 40 };
// which joints are the arms' and which the legs': a spell takes his arms and leaves him his legs
const UPPER = /Spine[12]|Neck|Head|Shoulder|Arm|Hand/;

/** The meadow's paint on a figure that has a picture for its colours. */
function painted(air, map) {
  const m = new THREE.MeshLambertMaterial();
  const own = { tFigure: { value: map }, uStruck: { value: 0 } };
  m.onBeforeCompile = (s) => {
    air.share(s);
    Object.assign(s.uniforms, own);
    s.vertexShader = 'varying vec3 vWorld; varying vec3 vNw; varying vec2 vAt;\n' + s.vertexShader
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vNw = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz); vAt = uv;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = AIR + GROUND + 'uniform sampler2D tFigure; uniform float uStruck; varying vec3 vWorld; varying vec3 vNw; varying vec2 vAt;\n' + s.fragmentShader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = directionalLights[0].direction;')
      .replace('#include <opaque_fragment>', /* glsl */ `
  vec3 fN = normalize(vNw), fA = texture2D(tFigure, vAt).rgb, fV = normalize(cameraPosition - vWorld);
  float fL = smoothstep(-0.1, 0.55, dot(fN, uSun)) * outgoingLight.g;
  vec3 fC = lit(fA, fL, 0.35 + 0.65 * (fN.y * 0.5 + 0.5));
  // (a light along his edges, as a painter puts on a round thing to turn it)
  fC += fA * uSunCol * pow(1.0 - abs(dot(fN, fV)), 3.0) * 0.4 * outgoingLight.g;
  fC += fA * lamps(vWorld) * (0.4 + 0.6 * max(dot(fN, normalize(uLamp[0].xyz - vWorld)), 0.0));
  fC = mix(fC, vec3(1.0, 0.95, 0.9), uStruck);
  gl_FragColor = vec4(air(fC, vWorld), 1.0);`);
  };
  m.customProgramCacheKey = () => 'figure';
  m.own = own;
  return m;
}

/** Loads the figure once; `make()` then stands a wizard in the world, as many times as there are players. */
export async function loadWizard({ air, world, scene, url = './people/wizard.glb' }) {
  const gltf = await new GLTFLoader().loadAsync(url);
  let map = null;
  gltf.scene.traverse((o) => { if (o.isMesh && o.material.map) map = o.material.map; });
  if (map) map.anisotropy = 4;
  const material = painted(air, map);
  // His moves, made ready once. Those that cover ground as recorded are made on the spot, and how far one round of
  // them went is kept: that is what says how fast to play them so that his feet do not slide.
  const recorded = Object.fromEntries(gltf.animations.map((c) => [c.name, c]));
  const fingers = /RightHand(Thumb|Index|Middle|Ring|Pinky)/;
  let hipsName = null, hipsParent = null;
  gltf.scene.traverse((o) => { if (o.isBone && /Hips$/.test(o.name)) { hipsName = o.name; hipsParent = o.parent; } });
  gltf.scene.updateMatrixWorld(true);
  const armScale = hipsParent.getWorldScale(V()).x, armTurn = hipsParent.getWorldQuaternion(new THREE.Quaternion()), armBack = armTurn.clone().invert(), went = V();
  // How thick each finger of his right hand is (m, to its middle): from his skin, about the line of each finger's
  // middle bone. The staff is closed on by that much.
  const thick = {};
  gltf.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.update();
    const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, v = V(), a = V(), b = V(), ab = V();
    for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      const from = o.skeleton.bones.findIndex((x) => new RegExp(`RightHand${finger}2$`).test(x.name)), to = o.skeleton.bones.find((x) => new RegExp(`RightHand${finger}3$`).test(x.name));
      if (from < 0 || !to) continue;
      o.skeleton.bones[from].getWorldPosition(a); to.getWorldPosition(b); ab.copy(b).sub(a);
      const far = [];
      for (let i = 0; i < pos.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === from) w += sw.getComponent(i, k);
        if (w < 0.6) continue;
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).sub(a);
        const along = THREE.MathUtils.clamp(v.dot(ab) / ab.lengthSq(), 0, 1);
        far.push(v.addScaledVector(ab, -along).length());
      }
      far.sort((x, y) => x - y);
      if (far.length > 8) thick[finger] = far[Math.floor(far.length * 0.8)];
    }
  });
  const moves = {};
  for (const [key, name] of Object.entries(MOVES)) {
    const clip = recorded[name];
    if (!clip) { console.warn('the wizard has no move called', name); continue; }
    clip.tracks = clip.tracks.filter((t) => !fingers.test(t.name));
    let stride = 0;
    if (/walk|run|sprint|jump/.test(key)) {
      const v = clip.tracks.find((t) => t.name === `${hipsName}.position`).values, n = v.length / 3;
      for (let i = n - 1; i >= 1; i--) {
        went.set(v[i * 3] - v[0], v[i * 3 + 1] - v[1], v[i * 3 + 2] - v[2]).applyQuaternion(armTurn);
        if (i === n - 1) stride = Math.hypot(went.x, went.z) * armScale;
        went.x = 0; went.z = 0; went.applyQuaternion(armBack);
        v[i * 3] = v[0] + went.x; v[i * 3 + 1] = v[1] + went.y; v[i * 3 + 2] = v[2] + went.z;
      }
    }
    const part = (up) => new THREE.AnimationClip(`${key}|${up ? 'up' : 'lo'}`, clip.duration, clip.tracks.filter((t) => UPPER.test(t.name.split('.')[0]) === up));
    moves[key] = { lo: part(false), up: part(true), seconds: clip.duration, stride };
  }

  function make() {
    const figure = cloneFigure(gltf.scene), body = new THREE.Group();
    body.add(figure);
    scene.add(body);
    const bones = {};
    figure.traverse((o) => {
      if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o;
      if (o.isMesh) { o.material = material; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
    });

    // --- the staff, in his right hand ---
    // As he stands with his arms out: which way his fingers run, which way his thumb is, and which way his palm faces.
    // The staff lies across the palm at the root of the fingers, its head to the thumb's side.
    figure.updateMatrixWorld(true);
    const hand = bones.RightHand, at = (b) => b.getWorldPosition(V());
    const wrist = at(hand), knuckle = at(bones.RightHandMiddle1), reach = knuckle.distanceTo(wrist);
    const fingersWay = knuckle.clone().sub(wrist).normalize();
    const thumb = at(bones.RightHandThumb2).sub(wrist); thumb.addScaledVector(fingersWay, -thumb.dot(fingersWay)).normalize();
    const palm = V().crossVectors(fingersWay, thumb); if (palm.y > 0) palm.negate();
    const held = createHeld({ air, atlas: world.atlas }), holder = new THREE.Group(), turn = new THREE.Matrix4(), grip = V();
    // (how his hand is turned, for the staff to lie a given way: asked of how it was as he stood)
    let gripTurn = null;
    {
      const x = fingersWay.clone(), y = thumb.clone(), z = V().crossVectors(x, y);
      turn.makeBasis(x, y, z);
      gripTurn = new THREE.Quaternion().setFromRotationMatrix(turn).invert().multiply(hand.getWorldQuaternion(new THREE.Quaternion()));
      // (it lies in the fold of the hand: against the palm, and just short of the roots of the fingers)
      const where = wrist.clone().addScaledVector(fingersWay, reach * 0.74).addScaledVector(palm, SHAFT + PALM);
      grip.copy(where);
      // (so that the staff's grip, not its head, is what sits in the hand)
      where.sub(GRIP.clone().applyMatrix4(turn));
      turn.setPosition(where);
      holder.matrix.copy(hand.matrixWorld).invert().multiply(turn);
      holder.matrix.decompose(holder.position, holder.quaternion, holder.scale);
      holder.add(held.group);
      hand.add(holder);
    }
    // His fingers close round it, and stay closed whatever the rest of him does. Each joint in turn is bent round the
    // staff until the next joint along comes to rest on it: no nearer its middle than the staff and that finger are thick.
    {
      const q = new THREE.Quaternion(), axis = V(), p = V(), rest = new THREE.Quaternion();
      // (how far a point is from the line down the staff's middle)
      const off = (b) => { b.getWorldPosition(p).sub(grip); return p.addScaledVector(thumb, -p.dot(thumb)).length(); };
      const bend = (b, by) => { b.quaternion.copy(rest).premultiply(q.setFromAxisAngle(axis, by * RAD)); b.updateWorldMatrix(false, true); };
      const close = (b, next, about, room, most = 105) => {
        rest.copy(b.quaternion);
        b.parent.getWorldQuaternion(q).invert(); axis.copy(about).applyQuaternion(q).normalize();
        // (already within it as he stands: opened until it is out; else closed until it touches, or as near as it gets)
        let best = 0, least = Infinity;
        if (off(next) < room) { for (let d = 0; d >= -40; d--) { bend(b, d); best = d; if (off(next) >= room) break; } }
        else for (let d = 0; d <= most; d++) { bend(b, d); const o = off(next); if (o <= room) { best = d; break; } if (o < least) { least = o; best = d; } }
        bend(b, best);
        return best;
      };
      const curl = V().crossVectors(fingersWay, palm), told = [];
      for (const finger of ['Index', 'Middle', 'Ring', 'Pinky']) {
        const j = [1, 2, 3, 4].map((i) => bones[`RightHand${finger}${i}`]);
        if (j.some((b) => !b)) continue;
        const room = SHAFT + (thick[finger] ?? 0.011);
        told.push(`${finger} ${[0, 1, 2].map((i) => close(j[i], j[i + 1], curl, room)).join('/')}`);
      }
      // His thumb goes round the other way, beside his first finger: it is first laid across the staff, toward the far
      // side of it from his palm, and then bent round like the others.
      const t = [1, 2, 3, 4].map((i) => bones[`RightHandThumb${i}`]);
      if (t.every(Boolean)) {
        const room = SHAFT + (thick.Thumb ?? 0.012), from = at(t[0]), long = at(t[1]).distanceTo(from), way = V(), best = V();
        let score = -Infinity;
        for (let a = 0; a < 360; a += 2) {
          way.copy(fingersWay).multiplyScalar(Math.cos(a * RAD)).addScaledVector(palm, Math.sin(a * RAD)).multiplyScalar(0.94).addScaledVector(thumb, 0.34);
          p.copy(from).addScaledVector(way, long).sub(grip); p.addScaledVector(thumb, -p.dot(thumb));
          const sc = -Math.abs(p.length() - room) * 60 + way.dot(palm);
          if (sc > score) { score = sc; best.copy(way); }
        }
        rest.copy(t[0].quaternion);
        t[0].parent.getWorldQuaternion(q);
        const turnTo = new THREE.Quaternion().setFromUnitVectors(at(t[1]).sub(from).normalize(), best.normalize());
        t[0].quaternion.premultiply(q.clone().invert().multiply(turnTo).multiply(q)); t[0].updateWorldMatrix(false, true);
        const round = curl.clone().negate();
        told.push(`Thumb ${[1, 2].map((i) => close(t[i], t[i + 1], round, room, 80)).join('/')}`);
      }
      if (!loadWizard.told) { loadWizard.told = true; console.log(`the wizard's grip (degrees a joint): ${told.join(', ')}; fingers ${Object.entries(thick).map(([k, v]) => `${k} ${(v * 1000).toFixed(0)} mm`).join(' ')}`); }
    }

    // --- how he carries it ---
    // A hand closed round a staff holds it across the forearm, and the forearm can be rolled: whatever his arm is
    // doing, it is rolled so that the staff stands as near upright as that allows, leaning a little the way he faces.
    // Half the roll is his forearm's and half his wrist's, so that neither is wrung.
    const fore = bones.RightForeArm, carry = { roll: 0, lean: 0.3 };
    const a = V(), b = V(), along = V(), stands = V(), wanted = V(), cross = V(), pq = new THREE.Quaternion(), rq = new THREE.Quaternion();
    const rollBone = (bone, angle) => {
      bone.parent.getWorldQuaternion(pq);
      bone.quaternion.premultiply(rq.setFromAxisAngle(a.copy(along).applyQuaternion(pq.invert()), angle));
      bone.updateWorldMatrix(false, true);
    };
    function carryStaff(dt) {
      fore.getWorldPosition(a); hand.getWorldPosition(b);
      along.copy(b).sub(a).normalize();
      // (a fallen wizard does not hold his staff up: his arm is left rolled as it was when he was felled, and the staff
      // goes down with his hand. Stood up for all the way down and on the ground, it was thrown about by his wrist.)
      if (is.dead) { rollBone(fore, carry.roll * 0.5); rollBone(hand, carry.roll * 0.5); return; }
      stands.setFromMatrixColumn(held.group.matrixWorld, 1).normalize();
      wanted.set(Math.sin(body.rotation.y) * carry.lean, 1, Math.cos(body.rotation.y) * carry.lean).normalize();
      stands.addScaledVector(along, -stands.dot(along)); wanted.addScaledVector(along, -wanted.dot(along));
      // (an arm held straight up or down cannot stand a staff up at all: then it is left as the move has it)
      // (nor is it rolled while it is pointed: then his hand is turned to where the staff must lie)
      const can = ramp(wanted.length(), 0.12, 0.45) * (1 - got.aim);
      const want = Math.atan2(along.dot(cross.crossVectors(stands, wanted)), stands.dot(wanted)) * can;
      let d = want - carry.roll; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
      carry.roll += d * (dt > 0 ? 1 - Math.exp(-dt * 14) : 1);
      rollBone(fore, carry.roll * 0.5); rollBone(hand, carry.roll * 0.5);
    }

    // --- how he points it ---
    // To pour a spell, the hand with the staff is brought before him and the staff tipped forward: his arm is bent to
    // put his wrist there, elbow down and out, and his hand turned so the staff lies as it must. (So much of it, 0 to 1.)
    const upper = bones.RightArm, upperLong = at(fore).distanceTo(at(upper)), foreLong = at(hand).distanceTo(at(fore));
    const T = V(), S = V(), E = V(), D = V(), dir = V(), pole = V(), cur = V(), bx = V(), bz = V(), dq = new THREE.Quaternion(), part = new THREE.Quaternion(), basis = new THREE.Matrix4();
    const turnBone = (bone, by, w) => {
      part.identity().slerp(by, w);
      bone.parent.getWorldQuaternion(pq);
      bone.quaternion.premultiply(rq.copy(pq).invert().multiply(part).multiply(pq));
      bone.updateWorldMatrix(false, true);
    };
    const swing = (bone, child, way, w) => { bone.getWorldPosition(a); child.getWorldPosition(b); turnBone(bone, dq.setFromUnitVectors(cur.copy(b).sub(a).normalize(), way), w); };
    function pointStaff(w) {
      const sy = Math.sin(body.rotation.y), cy = Math.cos(body.rotation.y), up = POUR.raised * RAD;
      bones.Hips.getWorldPosition(T);
      T.x += sy * POUR.forward - cy * POUR.right; T.z += cy * POUR.forward + sy * POUR.right; T.y += POUR.up;
      D.set(sy * Math.cos(up), Math.sin(up), cy * Math.cos(up));
      upper.getWorldPosition(S);
      dir.copy(T).sub(S);
      const d = Math.min(dir.length(), (upperLong + foreLong) * 0.98), cosA = THREE.MathUtils.clamp((upperLong * upperLong + d * d - foreLong * foreLong) / (2 * upperLong * d), -1, 1);
      dir.normalize(); T.copy(S).addScaledVector(dir, d);
      pole.set(-cy * 0.7 - sy * 0.5, -1, sy * 0.7 - cy * 0.5); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      E.copy(S).addScaledVector(dir, upperLong * cosA).addScaledVector(pole, upperLong * Math.sqrt(1 - cosA * cosA));
      swing(upper, fore, E.sub(S).normalize(), w);
      fore.getWorldPosition(E);
      swing(fore, hand, E.subVectors(T, E).normalize(), w);
      // (his fingers go on the way his forearm does, as near as the staff's lie allows)
      fore.getWorldPosition(a); hand.getWorldPosition(b);
      bx.copy(b).sub(a).normalize(); bx.addScaledVector(D, -bx.dot(D)).normalize(); bz.crossVectors(bx, D);
      dq.setFromRotationMatrix(basis.makeBasis(bx, D, bz)).multiply(gripTurn).multiply(hand.getWorldQuaternion(part).invert());
      turnBone(hand, dq.clone(), w);
    }

    // --- his moves ---
    // Every move is held at a moment of our choosing and given a share; nothing runs by itself.
    const mixer = new THREE.AnimationMixer(figure), acts = {};
    for (const [key, m] of Object.entries(moves)) {
      const on = (clip) => { const act = mixer.clipAction(clip); act.play(); act.paused = true; act.setEffectiveWeight(0); return act; };
      acts[key] = { ...m, lo: on(m.lo), up: on(m.up) };
    }
    const giveAll = (key, lo, up, t) => { const k = acts[key]; if (!k) return; k.lo.setEffectiveWeight(lo); k.up.setEffectiveWeight(up); if (t !== undefined) k.lo.time = k.up.time = THREE.MathUtils.clamp(t, 0, k.seconds - 1e-3); };
    const round = (key, phase) => (((phase % 1) + 1) % 1) * acts[key].seconds;
    // (his standing move does not end quite as it begins, and looped his arm ticked each time round: it is played
    // forward and back again instead, at the same pace)
    const sway = (key, phase) => { const f = (((phase / 2) % 1) + 1) % 1; return (1 - Math.abs(2 * f - 1)) * acts[key].seconds; };

    // how he is: what is asked of him (set by `drive`), and what he has made of it so far
    const is = { vx: 0, vz: 0, grounded: true, circle: 0, kick: 0, pour: false, ward: false, struck: 0, dead: false, colour: new THREE.Color('#58d8ff'), power: 1 };
    const got = { f: 0, l: 0, step: 0, breath: 0, air: 0, off: 0, spell: null, last: 'quick', t: 0, share: 0, aim: 0, kicked: 0, gathered: 0, ward: 0, hurt: 9, seen: 0, dead: 0, fell: 0 };
    let shown = null;
    // (His joints as the moves left them, before his staff was stood up, pointed or closed on. three's mixer writes a joint
    // only when the moves give it another value than last frame, and two frames of a move can be the same: then what
    // was done to the joint last frame would be done again on top, and the staff flicked over for a frame. So each frame
    // begins from the joints as the moves left them.)
    const joints = []; figure.traverse((o) => { if (o.isBone) joints.push({ o, q: o.quaternion.clone() }); });
    function move(dt) {
      // which way he goes, as he faces: forward and to his left (m/s), eased so that a change of mind is a change of step
      const sy = Math.sin(body.rotation.y), cy = Math.cos(body.rotation.y), k = dt > 0 ? 1 - Math.exp(-dt * 12) : 1;
      got.f += (is.vx * sy + is.vz * cy - got.f) * k; got.l += (is.vx * cy - is.vz * sy - got.l) * k;
      const speed = Math.hypot(got.f, got.l), going = ramp(speed, 0.2, 1.4), runs = ramp(speed, 1.7, 3.3), sum = Math.abs(got.f) + Math.abs(got.l) || 1;
      const way = { forward: Math.max(got.f, 0) / sum, back: Math.max(-got.f, 0) / sum, left: Math.max(got.l, 0) / sum, right: Math.max(-got.l, 0) / sum };
      const sprints = ramp(speed, 4.9, 6.0);
      const share = { idle: 1 - going, sprint: going * runs * way.forward * sprints };
      for (const w of WAYS) { share[`walk ${w}`] = going * (1 - runs) * way[w]; share[`run ${w}`] = going * runs * way[w] * (w === 'forward' ? 1 - sprints : 1); }
      // (one round of his step covers so much ground: he is stepped on by how far he has gone)
      let stride = 0, moving = 0;
      for (const [key, s] of Object.entries(share)) if (key !== 'idle' && acts[key]) { stride += s * acts[key].stride; moving += s; }
      got.step += dt * speed / Math.max(moving > 0.01 ? stride / moving : 2.6, 0.5);
      got.breath += dt / acts.idle.seconds;

      // off the ground
      if (is.grounded) got.off = Math.max(0, got.off - dt * 7); else { got.off = Math.min(1, got.off + dt * 10); got.air += dt; }
      if (is.grounded && got.off === 0) got.air = 0;

      // the spell: thrown at once, gathered and let go, or poured
      const thrown = is.kick > got.kicked + 0.25 && !is.pour;
      got.kicked = is.kick;
      if (thrown) { got.spell = got.gathered > 0.35 ? 'let go' : 'quick'; got.t = got.spell === 'quick' ? QUICK.from : Math.max(got.t, BIG.high - 0.1); }
      else if (is.circle > 0.04 && !is.pour && got.spell === null) { got.spell = 'gather'; got.t = BIG.low; }
      else if (got.spell === 'gather' && is.circle <= 0.04) got.spell = null;
      got.gathered = got.spell === 'gather' ? Math.max(got.gathered, is.circle) : Math.max(0, got.gathered - dt * 2);
      let key = null, want = 0;
      if (got.spell === 'quick') { key = 'quick'; got.t += dt * QUICK.rate; want = got.t < QUICK.to - 0.25 ? 1 : 0; if (got.t >= QUICK.to) got.spell = null; }
      else if (got.spell === 'gather') { key = 'big'; got.t += (THREE.MathUtils.lerp(BIG.low, BIG.high, ramp(is.circle, 0, 1)) - got.t) * Math.min(1, dt * 10); want = 1; }
      else if (got.spell === 'let go') { key = 'big'; got.t += dt * BIG.rate; want = got.t < BIG.to - 0.3 ? 1 : 0; if (got.t >= BIG.to) got.spell = null; }
      if (key) got.last = key;
      got.share += (want - got.share) * (dt > 0 ? 1 - Math.exp(-dt * (want ? 22 : 9)) : 1);
      // (a spell poured: his arms are stilled as they are when he stands, and the staff is tipped forward)
      got.aim += ((is.pour ? 1 : 0) - got.aim) * (dt > 0 ? 1 - Math.exp(-dt * 10) : 1);
      // (a spell takes his arms; it takes his legs too only when he is standing still for it)
      got.ward += ((is.ward ? 1 : 0) - got.ward) * (dt > 0 ? 1 - Math.exp(-dt * 18) : 1);
      const still = got.aim * (1 - got.share), wards = got.ward * (1 - got.share) * (1 - got.aim), arms = got.share + still + wards, legs = got.share * (1 - going) * (1 - got.off);
      // (a blow taken goes through all of him for a moment; and when he falls, nothing else is left of what he was doing)
      if (is.struck !== got.seen) { got.seen = is.struck; got.hurt = 0; }
      got.hurt += dt;
      got.dead += ((is.dead ? 1 : 0) - got.dead) * (dt > 0 ? 1 - Math.exp(-dt * 14) : 1);
      got.fell = is.dead ? got.fell + dt : 0;
      const blow = got.hurt < 0.42 ? Math.sin(Math.PI * got.hurt / 0.42) * 0.75 * (1 - got.dead) : 0, rest = (1 - blow) * (1 - got.dead);
      const give = (key, lo, up, t) => giveAll(key, lo * rest, up * rest, t);

      for (const [k2, s] of Object.entries(share)) give(k2, s * (1 - got.off) * (1 - legs), s * (1 - got.off) * (1 - arms) + (k2 === 'idle' ? still : 0), k2 === 'idle' ? sway(k2, got.breath) : round(k2, got.step));
      give('jump', got.off * (1 - legs), got.off * (1 - arms), 0.22 + got.air * 0.9);
      for (const k2 of ['quick', 'big']) give(k2, k2 === got.last ? legs : 0, k2 === got.last ? got.share : 0, k2 === got.last ? got.t : undefined);
      give('block', 0, wards, 0.6 + 0.4 * Math.sin(got.breath * 3));
      giveAll('react', blow, blow, 0.05 + got.hurt * 1.3);
      giveAll('death', got.dead, got.dead, got.fell);
    }

    const wizard = {
      body, figure, bones, held, mixer, carry, acts, got, is,
      /** Puts him at (x, z) on the ground, facing along (sin yaw, cos yaw). */
      place(x, z, yaw) { body.position.set(x, world.ground(x, z), z); body.rotation.y = yaw; },
      /** How whoever he stands for is, this frame: where (x, y, z) and facing (yaw), how fast over the ground (vx, vz),
       *  whether on it, and the spell: how far gathered (circle, 0 to 1), the kick of one thrown, whether one is poured,
       *  and its colour and strength in the staff. */
      drive(to) {
        if (to.x !== undefined) body.position.set(to.x, to.y ?? world.ground(to.x, to.z), to.z);
        if (to.yaw !== undefined) body.rotation.y = to.yaw;
        // (how far he is tipped, forward and to his left, as by a gust that carries him)
        if (to.lean) { body.rotation.order = 'YXZ'; body.rotation.x = to.lean[0]; body.rotation.z = -to.lean[1]; }
        for (const k of ['vx', 'vz', 'grounded', 'circle', 'kick', 'pour', 'power', 'ward', 'struck', 'dead']) if (to[k] !== undefined) is[k] = to[k];
        if (to.colour) is.colour.set(to.colour);
      },
      /** For looking at one recorded move by itself, at a moment (seconds) into it; with no name, he is driven again. */
      show(name, t = 0) {
        if (shown) { shown.stop(); shown = null; }
        const clip = name && recorded[name];
        if (!clip) return;
        for (const k of Object.keys(acts)) giveAll(k, 0, 0);
        shown = mixer.clipAction(clip); shown.play(); shown.paused = true; shown.setEffectiveWeight(1); shown.time = Math.min(t, clip.duration - 1e-3);
      },
      names: Object.keys(recorded).sort(), seconds: (name) => recorded[name]?.duration ?? 0,
      update(dt, eye) {
        if (!shown) move(dt);
        for (const j of joints) j.o.quaternion.copy(j.q);
        mixer.update(0);
        for (const j of joints) j.q.copy(j.o.quaternion);
        body.updateMatrixWorld(true);
        if (got.aim > 0.003) pointStaff(ramp(got.aim, 0, 1));
        carryStaff(dt);
        held.cast(is.colour, is.power + 0.8 * is.circle, dt);
        held.update(dt, eye, world.sunAt?.(body.position) ?? 1);
      },
    };
    return wizard;
  }
  /**
   * The same figure many times his size, and not painted: written, in light. Only his edges are bright, as a thing
   * drawn in line is; runes are written over him in rows that climb, and rings of light go up him. He is written from
   * the ground up (`rise`: how far up him the writing has got, m), and goes the same way (`gone`). He stands in the
   * move of a great spell gathered and let go, at a moment of our choosing (`t`, seconds into it).
   */
  function giant(scale = 14) {
    const figure = cloneFigure(gltf.scene), body = new THREE.Group(), bones = {};
    body.add(figure); body.scale.setScalar(scale); body.visible = false;
    scene.add(body);
    const own = { uGiant: { value: new THREE.Vector4(0, 0, 0, 0) }, uGiantGo: { value: new THREE.Vector4(-1e3, 0, 0, 0) } };
    const light = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
    light.onBeforeCompile = (s) => {
      air.share(s);
      Object.assign(s.uniforms, own);
      s.vertexShader = 'varying vec3 vWorld; varying vec3 vNw;\n' + s.vertexShader
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vNw = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);')
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = AIR + GROUND + 'uniform vec4 uGiant; uniform vec4 uGiantGo; varying vec3 vWorld; varying vec3 vNw;\n' + s.fragmentShader
        .replace('#include <opaque_fragment>', /* glsl */ `
  vec3 gN = normalize(vNw), gV = normalize(cameraPosition - vWorld);
  float gUp = vWorld.y - uGiant.y;
  if (gUp > uGiant.z || gUp < uGiantGo.x) discard;
  // He is drawn, not lit: a line of gold round every edge of him, darkest ink at the very edge so that the gold is
  // read against a bright sky as well as a dark wood; a wash of gold within, thin enough to see the meadow through.
  float gF = 1.0 - abs(dot(gN, gV)), gRim = smoothstep(0.42, 0.72, gF), gInk = smoothstep(0.8, 0.93, gF);
  // (runes: on whichever upright side of him this faces, in rows that climb)
  vec3 gp = vWorld / 1.25; vec2 gq = abs(gN.x) > abs(gN.z) ? vec2(gp.z, gp.y) : vec2(gp.x, gp.y); gq.y -= uNow * 0.45;
  vec2 gc = floor(gq), gf = fract(gq); float gid = floor(aHash(gc) * 31.99);
  float gRune = texture2D(tRunes, (vec2(mod(gid, 8.0), 3.0 - floor(gid / 8.0)) + gf) / vec2(8.0, 4.0)).r * step(0.3, aHash(gc + 7.0)) * step(abs(gN.y), 0.8) * step(mod(gc.y, 2.0), 0.5);
  float gRing = pow(0.5 + 0.5 * sin(gUp * 0.9 - uNow * 2.6), 30.0);
  // (and he is hatched, as a figure in an old print is: fine level lines up the whole of him)
  float gHatch = (1.0 - smoothstep(0.02, 0.06, abs(fract(gUp / 0.62) - 0.5))) * 0.4;
  // (the line it is being written at, and the line it is going out at)
  float gEdge = exp(-(uGiant.z - gUp) * 0.9) + exp(-(gUp - uGiantGo.x) * 0.9) * step(-900.0, uGiantGo.x);
  vec3 gGold = vec3(0.95, 0.5, 0.08), gPale = vec3(1.0, 0.84, 0.46), gDark = vec3(0.1, 0.05, 0.13);
  float gHot = 1.0 + uGiantGo.y * 1.2;
  // (the wash within him is deeper toward his feet, as a thing seen through more of itself)
  vec3 gC = mix(gGold * (0.8 + 0.25 * smoothstep(0.0, 22.0, gUp)), gPale * 1.12, max(gRim, gHatch)) * gHot;
  gC = mix(gC, vec3(1.0, 0.93, 0.68) * 1.35, gRune);
  gC = mix(gC, gDark, gInk * 0.9);
  gC = mix(gC, vec3(1.0, 0.95, 0.75) * 1.7, clamp(gEdge + gRing * 0.5, 0.0, 1.0));
  float gA = clamp(0.42 + 0.1 * uGiantGo.y + gRim * 0.7 + gRune * 0.7 + gHatch * 0.4 + gRing * 0.3 + gEdge, 0.0, 1.0) * clamp(uGiant.w, 0.0, 1.0);
  gl_FragColor = vec4(air(gC, vWorld) , gA);`);
    };
    light.customProgramCacheKey = () => 'giant';
    // (what of him is nearest the eye is all of him that is drawn: he is laid into the depth of the picture first,
    // and nothing else is, so that an arm before his chest is a line on it and not a glow through it)
    const veil = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    veil.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own);
      s.vertexShader = 'varying vec3 vWorld;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = 'uniform vec4 uGiant; uniform vec4 uGiantGo; varying vec3 vWorld;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  { float gUp = vWorld.y - uGiant.y; if (gUp > uGiant.z || gUp < uGiantGo.x) discard; }');
    };
    veil.customProgramCacheKey = () => 'giant-veil';
    const skins = [];
    figure.traverse((o) => {
      if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o;
      if (o.isMesh) { o.material = light; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 31; if (o.isSkinnedMesh) skins.push(o); }
    });
    for (const o of skins) {
      const pre = new THREE.SkinnedMesh(o.geometry, veil);
      pre.position.copy(o.position); pre.quaternion.copy(o.quaternion); pre.scale.copy(o.scale);
      o.parent.add(pre); pre.bind(o.skeleton, o.bindMatrix);
      pre.frustumCulled = false; pre.renderOrder = 30;
    }
    // (he stands as a man stands, upright: only his arms and his back are the spell's)
    const mixer = new THREE.AnimationMixer(figure), act = mixer.clipAction(moves.big.up), legs = mixer.clipAction(moves.idle.lo), l = V(), r = V();
    act.play(); act.paused = true; act.setEffectiveWeight(1); legs.play(); legs.paused = true; legs.setEffectiveWeight(1); legs.time = 0.4;
    return {
      body, bones, scale, seconds: recorded[MOVES.big].duration, moment: BIG,
      /** Stood at a place, facing a way, at a moment of his move; written up to `rise` m, gone below `gone` m, so bright, and struck so hard. */
      set({ x, y, z, yaw, t, rise, gone = -1e3, power = 1, struck = 0 }) {
        body.position.set(x, y, z); body.rotation.y = yaw;
        act.time = THREE.MathUtils.clamp(t, 0, recorded[MOVES.big].duration - 1e-3);
        mixer.update(0);
        body.updateMatrixWorld(true);
        own.uGiant.value.set(0, y, rise, power); own.uGiantGo.value.set(gone, struck, 0, 0);
      },
      /** Where his two hands are, and half way between them. */
      hands(mid, left = l, right = r) { bones.LeftHand.getWorldPosition(left); bones.RightHand.getWorldPosition(right); return mid.copy(left).add(right).multiplyScalar(0.5); },
      head(out) { return bones.Head.getWorldPosition(out); },
    };
  }

  return { make, moves, giant };
}

/** Someone to look at: a wizard who keeps his face to `eye` and goes through what a player does, by a list, round
 *  and round within a few paces of where he was stood. */
export function rehearse(wizard, world) {
  const home = wizard.body.position.clone(), at = home.clone(), vel = V();
  const LIST = [
    ['stand', 1.6], ['left', 1.6], ['right', 1.6], ['quick', 0.5], ['quick', 0.5], ['quick', 0.9], ['forward', 1.4], ['back', 1.4],
    ['gather', 1.6], ['let go', 1.4], ['left', 1.0, 'quick'], ['right', 1.0, 'quick'], ['pour', 2.4], ['stand', 0.6], ['sprint', 1.1, 'jump'], ['back', 1.6], ['walk', 2.2],
  ];
  const COLOURS = { quick: '#ff7a1c', gather: '#ff4a1c', pour: '#9fe6ff' };
  let i = 0, t = 0, kick = 0, vy = 0, y = 0, did = false;
  return {
    get doing() { return LIST[i][0]; },
    update(dt, eye) {
      const [what, seconds, also] = LIST[i];
      t += dt;
      const yaw = Math.atan2(eye.position.x - at.x, eye.position.z - at.z), sy = Math.sin(yaw), cy = Math.cos(yaw);
      // (forward, left) as he faces, and how fast
      const go = { left: [0, 1, 4.2], right: [0, -1, 4.2], forward: [1, 0, 4.2], back: [-1, 0, 4.2], sprint: [1, 0, 6.6], walk: [0.3, 1, 1.4] }[what] ?? [0, 0, 0];
      const wx = (go[0] * sy + go[1] * cy) * go[2], wz = (go[0] * cy - go[1] * sy) * go[2], k = 1 - Math.exp(-dt * 11);
      vel.x += (wx - vel.x) * k; vel.z += (wz - vel.z) * k;
      at.x += vel.x * dt; at.z += vel.z * dt;
      // (never far from where he was stood, nor too near whoever is looking)
      { const dx = at.x - home.x, dz = at.z - home.z, d = Math.hypot(dx, dz); if (d > 5) { at.x = home.x + dx / d * 5; at.z = home.z + dz / d * 5; } }
      { const dx = at.x - eye.position.x, dz = at.z - eye.position.z, d = Math.hypot(dx, dz); if (d < 2.5 && d > 1e-3) { at.x = eye.position.x + dx / d * 2.5; at.z = eye.position.z + dz / d * 2.5; } }
      const throws = (what === 'quick' || also === 'quick' || what === 'let go') && !did && t > (what === 'quick' || what === 'let go' ? 0.05 : seconds * 0.5);
      if (throws) { kick = what === 'let go' ? 1.6 : 0.9; did = true; }
      if (also === 'jump' && !did && t > seconds * 0.45) { vy = 4.6; did = true; }
      if (vy !== 0 || y > 0) { vy -= 12.5 * dt; y += vy * dt; if (y <= 0) { y = 0; vy = 0; } }
      kick = Math.max(0, kick - dt * 5);
      const key = what === 'let go' ? 'gather' : also === 'quick' ? 'quick' : what;
      wizard.drive({ x: at.x, z: at.z, y: world.ground(at.x, at.z) + y, yaw, vx: vel.x, vz: vel.z, grounded: y === 0, circle: what === 'gather' ? Math.min(1, t / (seconds * 0.8)) : 0, kick, pour: what === 'pour', colour: COLOURS[key] ?? '#58d8ff', power: 1 });
      if (t >= seconds) { t = 0; did = false; i = (i + 1) % LIST.length; }
    },
  };
}
