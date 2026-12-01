import * as THREE from 'three';
import { arcaneLight, arcaneRibbon, ease, seedOf, TAU, unit } from './arcane-vfx.js';

const CHARGE_TIME = 1.55;
const FUSION_TIME = 0.24;
const FOCUS_DISTANCE = 4.6;
const RANGE = 126;
const SHEAR_STEP = 5.5;
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const BLUE = [0.05, 0.64, 2.9], RED = [2.8, 0.05, 0.14], VIOLET = [1.6, 0.29, 3.3], WHITE = [2.7, 2.15, 3.4];

const coreGeometry = new THREE.IcosahedronGeometry(1, 4);
const haloGeometry = new THREE.PlaneGeometry(2, 2);
const orbitGeometry = new THREE.RingGeometry(0.58, 1.1, 88);
const modelVertex = /* glsl */ `
  varying vec3 vLocal; varying vec3 vNormal; varying vec3 vEye;
  void main() {
    vLocal = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vEye = -p.xyz; gl_Position = projectionMatrix * p;
  }`;

function makeCore(scene, colour) {
  const uniforms = { uTint: { value: new THREE.Vector3(...colour) }, uTime: { value: 0 }, uPower: { value: 0 } };
  const body = new THREE.Mesh(coreGeometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: modelVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint; uniform float uTime, uPower;
      varying vec3 vLocal, vNormal, vEye;
      void main() {
        vec3 p = normalize(vLocal);
        float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vEye))), 2.0);
        float a = atan(p.x, p.z);
        float folds = sin(a * 4.0 + p.y * 12.0 + sin(a * 3.0 - uTime * 8.0) * 1.3);
        float split = abs(sin(p.y * 21.0 - uTime * 11.0 + folds * 2.2));
        float filament = 1.0 - smoothstep(0.075, 0.19, split);
        float veins = filament * (0.35 + 0.65 * pow(abs(folds), 2.0));
        vec3 colour = vec3(0.011, 0.003, 0.026) + uTint * (0.17 + veins + edge * 0.85);
        colour += mix(uTint, vec3(1.05, 0.93, 1.25), 0.7) * pow(veins * edge, 2.0) * 1.8;
        gl_FragColor = vec4(colour * (0.48 + uPower * 0.52), 1.0);
      }`,
  }));
  const halo = new THREE.Mesh(haloGeometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        p.xy += position.xy * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint; uniform float uTime, uPower; varying vec2 vP;
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x);
        float ripple = 0.31 + 0.026 * sin(a * 9.0 + uTime * 15.0) + 0.012 * sin(a * 17.0 - uTime * 12.0);
        float rim = exp(-pow((r - ripple) / 0.024, 2.0));
        float haze = exp(-r * 6.5) * 1.2 + exp(-pow((r - 0.38) / 0.17, 2.0)) * 0.17;
        float streak = pow(abs(cos(a * 2.0 + 0.73)), 22.0) * exp(-r * 4.5);
        float alpha = (haze + rim * 0.46 + streak) * (1.0 - smoothstep(0.68, 1.0, r));
        gl_FragColor = vec4(uTint + 0.54 * rim, min(alpha, 1.0) * uPower);
      }`,
  }));
  halo.renderOrder = 14;
  scene.add(body, halo);
  return {
    draw(p, r, time, strength) {
      body.visible = halo.visible = strength > 0.003 && r > 0.02;
      if (!body.visible) return;
      body.position.copy(p);
      halo.position.copy(p);
      body.rotation.set(time * 2.8, time * -3.2, time * 0.7);
      body.scale.setScalar(r);
      halo.scale.setScalar(r * 3.15);
      uniforms.uTime.value = time;
      uniforms.uPower.value = strength;
    },
  };
}

function makeOrbit(scene, colour) {
  const uniforms = {
    uTint: { value: new THREE.Vector3(...colour) }, uAngle: { value: 0 },
    uTime: { value: 0 }, uPower: { value: 0 },
  };
  const ring = new THREE.Mesh(orbitGeometry, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: modelVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint; uniform float uAngle, uTime, uPower; varying vec3 vLocal;
      void main() {
        float theta = atan(vLocal.y, vLocal.x), r = length(vLocal.xy);
        float lag = mod(uAngle - theta + 6.30, 6.2831853);
        float turns = sin(lag * 9.0 - uTime * 11.0);
        float centre = 1.0 - lag * 0.105 + 0.023 * turns;
        float strand = exp(-pow((r - centre) / 0.027, 2.0));
        float fringe = exp(-pow((r - centre + 0.068) / 0.052, 2.0)) * 0.58;
        float strength = (strand + fringe) * exp(-lag * 1.22) * (1.0 - smoothstep(2.0, 2.7, lag));
        gl_FragColor = vec4(uTint + vec3(0.23 * strand), strength * uPower);
      }`,
  }));
  ring.renderOrder = 13;
  scene.add(ring);
  return {
    draw(p, orientation, r, angle, time, strength) {
      ring.visible = strength > 0.003 && r > 0.04;
      if (!ring.visible) return;
      ring.position.copy(p);
      ring.quaternion.copy(orientation);
      ring.scale.setScalar(r);
      uniforms.uAngle.value = angle % TAU;
      uniforms.uTime.value = time;
      uniforms.uPower.value = strength;
    },
  };
}

export function createPurple({ world, ruin, fx, scene, giant, ward, heard }) {
  const blue = makeCore(scene, BLUE), red = makeCore(scene, RED), violet = makeCore(scene, VIOLET);
  const blueOrbit = makeOrbit(scene, BLUE), redOrbit = makeOrbit(scene, RED);
  const arcs = [arcaneRibbon(scene, WHITE, BLUE), arcaneRibbon(scene, WHITE, RED), arcaneRibbon(scene, WHITE, VIOLET)];
  const trails = [arcaneRibbon(scene, WHITE, VIOLET), arcaneRibbon(scene, [1.6, 0.7, 3], BLUE), arcaneRibbon(scene, [1.45, 0.55, 2.2], RED)];
  const shards = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    56,
  );
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shards.frustumCulled = false;
  scene.add(shards);
  const shard = new THREE.Object3D();
  const colour = new THREE.Color();
  const light = arcaneLight(VIOLET);
  const push = { x: 0, y: -999, z: 0, r: 1, power: 0 };
  const centre = new THREE.Vector3(), origin = new THREE.Vector3(), direction = new THREE.Vector3(0, 0, -1);
  const cyan = new THREE.Vector3(), crimson = new THREE.Vector3(), local = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), previous = new THREE.Vector3(), next = new THREE.Vector3();
  const bow = new THREE.Vector3(), side = new THREE.Vector3();
  const turn = new THREE.Quaternion(), tilt = new THREE.Quaternion();
  let phase = 'idle', lastDown = false, held = 0, t = 0, energy = 0, remaining = 1;
  let travelled = 0, sheared = 0, nextLand = 1, nextPull = 0, hadBoss = false, hitBeat = 0;
  let blip = 0, radius = 0, lens = 0, grooveTail = null, buried = 0;

  function note(what, p = centre) {
    heard?.('purple', { what, p: p.clone(), charge: energy });
  }

  function aim(tip, dir) {
    direction.copy(dir).normalize();
    origin.copy(tip).addScaledVector(direction, FOCUS_DISTANCE);
    origin.y = Math.max(origin.y, world.ground(origin.x, origin.z) + 1.1);
  }

  function corePositions() {
    const mix = phase === 'merge' ? ease(t / FUSION_TIME) : 0;
    const orbit = (0.68 + energy * 1.08) * (1 - mix);
    const age = held + (phase === 'merge' ? t : 0);
    const angle = age * (17.5 + energy * 3.5) + Math.sin(age * 2.3) * 0.5;
    turn.setFromUnitVectors(FORWARD, direction);
    tilt.setFromAxisAngle(UP, 0.25 + 0.31 * Math.sin(age * 2.8));
    turn.multiply(tilt);
    cyan.set(Math.cos(angle) * orbit, Math.sin(angle) * orbit, 0).applyQuaternion(turn).add(origin);
    crimson.set(-Math.cos(angle) * orbit, -Math.sin(angle) * orbit, 0).applyQuaternion(turn).add(origin);
    return { orbit, age, angle, mix };
  }

  function burst(p, count, speed, shade) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU, lift = Math.random() * 2 - 1;
      const sp = speed * (0.34 + 0.66 * Math.random());
      fx?.spawn?.({
        kind: i % 7 === 0 ? 6 : 1, x: p.x, y: p.y, z: p.z,
        vx: Math.cos(angle) * sp, vy: lift * sp, vz: Math.sin(angle) * sp,
        life: 0.22 + Math.random() * 0.48, size: i % 7 === 0 ? [0.68, 1.3] : [0.055, 0.032],
        colour: shade, alpha: 0.7, drag: 1.2,
      });
    }
  }

  function cutTo(end) {
    let count = 0;
    while (sheared + 0.01 < end) {
      const stop = Math.min(end, sheared + SHEAR_STEP);
      a.copy(origin).addScaledVector(direction, sheared);
      b.copy(origin).addScaledVector(direction, stop);
      count += ruin?.shear?.(a, b, shotRadius(), { power: (1.3 + 2.9 * energy) * remaining, limit: 21 }) ?? 0;
      sheared = stop;
    }
    return count;
  }

  function scarTo(end) {
    if (nextLand > end) return;
    let line = grooveTail ? [grooveTail] : [];
    const width = shotRadius() * 0.49;
    function carve() {
      const length = line.length > 1 ? Math.hypot(line.at(-1)[0] - line[0][0], line.at(-1)[1] - line[0][1]) : 0;
      if (length > 0.4 && world.digs) {
        world.gash(line, width, (0.24 + 0.55 * energy) * remaining, { later: true, lip: width * 0.1 });
        world.tellDug?.(1, 3, true);
        const src = line[Math.floor(line.length * 0.5)];
        ruin?.heave?.(src[0], src[1], width * 0.8, { sods: 1, clods: 2, power: 0.75 + energy * 0.65 });
      }
      line = [];
    }
    for (; nextLand <= end; nextLand += 2.25) {
      const p = a.copy(origin).addScaledVector(direction, nextLand);
      const y = world.ground(p.x, p.z);
      if (y < (world.water ?? -Infinity) || Math.abs(p.y - y) > shotRadius() + 0.25) {
        if (line.length > (grooveTail ? 1 : 0)) carve();
        line.length = 0;
        grooveTail = null;
        continue;
      }
      line.push([p.x, p.z]);
      world.mark?.(p.x, p.z, width * 1.65, 0, 0.85);
      if (world.grassAt?.(p.x, p.z) > 0.2) fx?.spawn?.({
        kind: 4, x: p.x, y: y + 0.18, z: p.z,
        vx: direction.x * 11 + (Math.random() - 0.5) * 9, vy: 3 + 6 * Math.random(),
        vz: direction.z * 11 + (Math.random() - 0.5) * 9, life: 0.7 + Math.random() * 0.3,
        size: [0.075, 0.07], colour: [0.44, 0.23, 0.35], grav: -5,
      });
    }
    if (line.length) {
      grooveTail = line.at(-1);
      carve();
    }
  }

  function shotRadius() { return (0.72 + 1.64 * energy) * Math.sqrt(remaining); }

  function stop() {
    phase = 'after';
    t = 0;
    burst(centre, 18, 12, VIOLET);
    note('end');
  }

  function fly(dt) {
    const speed = 51 + energy * 37;
    let end = Math.min(RANGE, travelled + speed * dt);
    const start = travelled === 0 ? 0.8 - FOCUS_DISTANCE : travelled;
    previous.copy(origin).addScaledVector(direction, start);
    next.copy(origin).addScaledVector(direction, end);
    const shield = ward?.impact?.(previous, next, (2.1 + 6.2 * energy) * remaining, shotRadius() * 0.62);
    const stopped = Boolean(shield?.point && !shield.broken);
    let cutEnd = end;
    if (shield?.point) {
      hitBeat = 0.32;
      if (stopped) {
        end = start + THREE.MathUtils.clamp(a.copy(shield.point).sub(previous).dot(direction), 0, end - start);
        cutEnd = end - shotRadius();
        next.copy(origin).addScaledVector(direction, cutEnd);
      }
      burst(shield.point, 26, 18, WHITE);
      note('impact', shield.point);
    }
    const boss = giant?.centre ?? giant?.position;
    const pastShield = stopped && boss?.isVector3 && a.copy(boss).sub(shield.point).dot(direction) > 0;
    if (!hadBoss && !pastShield && cutEnd > start) {
      const damage = (26 + 53 * energy) * remaining * (shield?.broken ? 0.68 : 1);
      if (giant?.hitSegment) hadBoss = Boolean(giant.hitSegment(previous, next, shotRadius(), damage));
      else {
        if (boss?.isVector3 && giant.damage) {
          const u = THREE.MathUtils.clamp(a.copy(boss).sub(previous).dot(direction), 0, cutEnd - start);
          a.copy(previous).addScaledVector(direction, u);
          if (a.distanceToSquared(boss) <= (shotRadius() + (giant.radius ?? 1.5)) ** 2) {
            giant.damage(damage, a);
            hadBoss = true;
          }
        }
      }
      if (hadBoss && !shield?.point) { hitBeat = 0.32; note('impact', next); }
    }
    travelled = end;
    centre.copy(origin).addScaledVector(direction, travelled);
    const deep = world.ground(centre.x, centre.z) - centre.y;
    buried = deep > shotRadius() * 0.75 ? buried + speed * dt : 0;
    const finished = stopped || travelled >= RANGE || buried > 7.5;
    if (travelled - sheared >= SHEAR_STEP || finished || shield?.point) {
      if (cutTo(cutEnd) && hitBeat < 0.045) {
        hitBeat = 0.18;
        note('impact');
        burst(centre, 7, 10, VIOLET);
      }
      scarTo(cutEnd);
    }
    if (shield?.point && !stopped) remaining *= 0.68;
    if (finished || remaining < 0.18) stop();
  }

  function show() {
    const winding = phase === 'charge' || phase === 'merge', fired = phase === 'flight' || phase === 'after';
    const fading = phase === 'after' ? unit(1 - t / 0.63) : 1;
    const { orbit, age, angle, mix } = corePositions();
    const body = (0.34 + energy * 0.29) * (1 - 0.84 * mix);
    const coilPower = winding ? (0.52 + 0.48 * energy) * (1 - mix) : 0;
    const mass = shotRadius();
    const hot = phase === 'merge' ? mix : phase === 'flight' ? 1 : 0;
    radius = winding ? orbit + body : fired ? mass * fading : 0;
    lens = winding ? (0.14 + 0.56 * mix) * (0.35 + 0.65 * energy) : fired ? (0.66 + energy * 0.24) * fading : 0;
    if (!fired) centre.copy(origin);
    blue.draw(cyan, body, age, coilPower);
    red.draw(crimson, body, -age + 1.1, coilPower);
    violet.draw(centre, mass * (phase === 'merge' ? 0.53 * mix : 0.67), t, hot);
    blueOrbit.draw(centre, turn, orbit, angle, age, coilPower);
    redOrbit.draw(centre, turn, orbit, angle + Math.PI, age, coilPower);
    for (let i = 0; i < arcs.length; i++) {
      const flicker = 0.24 + 0.76 * unit(Math.sin(age * (17 + i * 4) + i * 2));
      bow.set(0.08, (i - 1) * (0.24 + energy * 0.35), i === 1 ? -0.36 : 0.24).applyQuaternion(turn);
      arcs[i].draw(cyan, crimson, bow, 0.052 + energy * 0.075, age, i * 5.3, 0.17 + energy * 0.33, coilPower * flicker);
    }
    for (let i = 0; i < trails.length; i++) {
      const length = THREE.MathUtils.clamp(travelled, 0, (12 + 12 * energy) * (1 - i * 0.14));
      a.copy(centre).addScaledVector(direction, -length * (0.19 + 0.81 * fading));
      const tailTime = travelled / (51 + energy * 37) + t;
      const twist = tailTime * 23 + i * TAU / trails.length;
      side.set(Math.cos(twist), Math.sin(twist), 0).applyQuaternion(turn);
      bow.copy(side).multiplyScalar(i === 0 ? 0.15 : mass * (0.65 + 0.35 * fading));
      b.copy(centre).addScaledVector(side, i === 0 ? 0 : mass * 0.48 * fading);
      if (phase === 'after') b.addScaledVector(direction, -(1 - fading) * length * 0.19);
      trails[i].draw(a, b, bow, mass * (i === 0 ? 0.95 : 0.44) * (0.21 + 0.79 * fading),
        tailTime, 12 + 9 * i, mass * 0.2, fired ? fading * (i === 0 ? 0.85 : 0.55) : 0);
    }
    shards.visible = winding || (fired && fading > 0.04);
    if (shards.visible) {
      for (let i = 0; i < shards.count; i++) {
        const f = seedOf(i), g = seedOf(i + 97), h = seedOf(i + 193), cool = i % 3 !== 0;
        const time = fired ? travelled * 0.024 + t * 0.8 : age * 1.4;
        const outward = fired || !cool ? 1 : -1;
        const tick = (f + time * outward * (0.29 + g * 0.45)) % 1;
        const u = (tick + 1) % 1, theta = h * TAU + time * (cool ? 4 : -3);
        const r = fired ? (0.38 + u) * mass * (0.8 + g) : (0.24 + u * u * (2.1 + 3.8 * energy)) * (1 - mix * 0.72);
        local.set(Math.cos(theta) * r, Math.sin(theta) * r, fired ? -u * THREE.MathUtils.clamp(travelled, 0, 18 + energy * 15) : (g - 0.5) * r);
        shard.position.copy(local).applyQuaternion(turn).add(fired ? centre : cool ? cyan : crimson);
        shard.rotation.set(theta, theta * 0.63, h * TAU + time * 2);
        const s = (0.036 + h * 0.082) * (0.2 + 0.8 * Math.sin(u * Math.PI)) * fading;
        shard.scale.set(s * 0.6, s, s * (fired ? 4.1 : 1.38));
        shard.updateMatrix();
        shards.setMatrixAt(i, shard.matrix);
        colour.setRGB(...(fired || mix > 0.5 ? VIOLET : cool ? BLUE : RED)).multiplyScalar(0.37 + f * 0.58);
        shards.setColorAt(i, colour);
      }
      shards.instanceMatrix.needsUpdate = shards.instanceColor.needsUpdate = true;
    }
    light.x = push.x = centre.x; light.y = push.y = centre.y; light.z = push.z = centre.z;
    light.r = winding ? 13 + 15 * energy : 16 + 21 * energy;
    light.power = winding ? 0.28 + 0.55 * energy + mix * 0.45 : fired ? (0.85 + energy * 0.7) * fading : 0;
    push.r = winding ? 5 + 8 * energy : mass * 3.5;
    push.power = winding ? -0.48 - 0.92 * energy + 1.8 * mix : fired ? fading * (0.85 + energy) : 0;
  }

  function idle() {
    phase = 'idle'; held = t = energy = travelled = sheared = nextPull = buried = 0;
    remaining = nextLand = 1; hadBoss = false; grooveTail = null;
  }

  const api = {
    light, push, centre,
    get phase() { return phase; },
    get charge() { return phase === 'charge' || phase === 'merge' ? energy : 0; },
    get radius() { return radius; },
    get lens() { return lens; },
    get pace() { return blip > 0 ? 0.25 : phase === 'merge' ? 0.56 : 1; },
    get shake() { return hitBeat * 1.6 + blip * 8 + (phase === 'charge' ? energy * 0.045 : 0); },
    get fov() { return phase === 'charge' ? -2.7 * energy : phase === 'merge' ? -4 * energy : blip * 70 + hitBeat * 5; },
    get dark() { return phase === 'charge' ? energy * 0.16 : phase === 'merge' ? 0.19 + energy * 0.12 : hitBeat * 0.22; },
    get white() { return blip * 4.6 + hitBeat * 0.31; },
    hold(down, feet, dir, tip) {
      const pressed = down && !lastDown, released = !down && lastDown;
      lastDown = down;
      if (pressed && phase === 'idle') {
        phase = 'charge'; held = 0; energy = 0.16;
        aim(tip, dir);
        note('begin', origin);
      }
      if (phase !== 'charge') return;
      aim(tip, dir);
      if (released) {
        phase = 'merge'; t = 0;
        note('merge', origin);
      }
    },
    cancel() {
      lastDown = false;
      if (phase !== 'charge') return;
      note('end', origin);
      idle();
      show();
    },
    clear() { idle(); lastDown = false; blip = hitBeat = 0; show(); },
    update(dt, realDt = dt) {
      blip = Math.max(0, blip - realDt);
      if (dt > 0 && phase !== 'idle') {
        t += dt;
        hitBeat = Math.max(0, hitBeat - dt);
        if (phase === 'charge') {
          held += dt;
          energy = 0.16 + 0.84 * ease(held / CHARGE_TIME);
          if (held >= nextPull) {
            nextPull = held + 0.1;
            corePositions();
            const pullRadius = 5 + 9 * energy;
            ruin?.drawLoose?.(cyan, pullRadius, 8 + 26 * energy, 0.1);
            ruin?.drawLoose?.(crimson, 4 + 6 * energy, -5 - 22 * energy, 0.1);
            for (const tree of world.trees ?? []) {
              if (!tree || tree.gone || !tree.clumps?.length) continue;
              const near = 1 - Math.hypot(tree.x - cyan.x, tree.z - cyan.z) / pullRadius;
              if (near <= 0) continue;
              tree.shake = Math.max(tree.shake ?? 0, 0.65 * energy * near);
              world.treeChanged?.(tree);
            }
          }
        } else if (phase === 'merge' && t >= FUSION_TIME) {
          phase = 'flight'; t = 0; blip = 0.082;
          centre.copy(origin);
          burst(centre, 44, 22, VIOLET);
          note('fire');
        } else if (phase === 'flight') fly(dt);
        else if (phase === 'after' && t >= 0.63) idle();
      }
      show();
    },
    memory() {
      return { phase, lastDown, held, t, energy, remaining, travelled, sheared, nextLand, nextPull, hadBoss, hitBeat,
        blip, buried, grooveTail: grooveTail?.slice() ?? null, origin: origin.toArray(), direction: direction.toArray() };
    },
    restore(o) {
      ({ phase, lastDown, held, t, energy, remaining, travelled, sheared, nextLand, nextPull, hadBoss, hitBeat, blip, buried } = o);
      grooveTail = o.grooveTail?.slice() ?? null;
      origin.fromArray(o.origin); direction.fromArray(o.direction);
      centre.copy(origin).addScaledVector(direction, travelled);
      show();
    },
  };
  api.clear();
  return api;
}
