import * as THREE from 'three';
import { arcaneLight, arcaneRibbon, ease, TAU, unit } from './arcane-vfx.js';
import { createPlasma } from './purple-plasma.js';
import { createPurpleScars } from './purple-scars.js';

const CHARGE_TIME = 1.65, BEAT = 1 / 30, MERGE_BEATS = 10;
const FOCUS = 16, RANGE = 126, CUT_STEP = 4.8, AFTER = 0.38;
const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), FRONT = new THREE.Vector3(0, 0, 1);
const BLUE = [0.32, 1.28, 2.12], RED = [2.22, 0.39, 0.46];
const VIOLET = [0.46, 0.19, 0.82], WHITE = [2.1, 1.79, 2.24];
const rand = (span) => (Math.random() - 0.5) * 2 * span;

export function createPurple({ air, world, ruin, fx, scene, giant, ward, heard }) {
  const blue = createPlasma(scene, [0.028, 0.12, 0.24], BLUE, [1.42, 1.74, 1.95], 0.92, 1.22);
  const red = createPlasma(scene, [0.24, 0.019, 0.063], RED, [1.84, 1.47, 1.37], 0.92, -1.05);
  const purple = createPlasma(scene, [0.075, 0.028, 0.14], VIOLET, [1.16, 0.91, 1.42], 0.51, 1.68);
  const arcs = [arcaneRibbon(scene, WHITE, BLUE), arcaneRibbon(scene, WHITE, RED), arcaneRibbon(scene, WHITE, VIOLET)];
  const scars = createPurpleScars({ air, world, ruin, scene });
  const light = arcaneLight([...VIOLET]);
  const push = { x: 0, y: -999, z: 0, r: 1, power: 0 };
  const centre = V(), origin = V(), direction = V(), source = V();
  const cyan = V(), crimson = V(), tangent = V(), slide = V(), radial = V(), side = V();
  const a = V(), b = V(), previous = V(), next = V(), plane = V(), bow = V(), contact = V();
  const turn = new THREE.Quaternion();

  const trunks = (world.trees ?? []).filter((tree) => tree?.kind && tree.parts?.length).map((tree) => {
    const parts = tree.parts.map((id) => world.parts[id]).filter((p) => p.kind === 'trunk');
    const joints = parts.slice(1).map((high, i) => {
      const low = parts[i];
      return {
        low: low.id, high: high.id,
        at: V().fromArray(high.a),
        axis: V().fromArray(high.b).sub(V().fromArray(low.a)).normalize(),
        radius: (low.r + high.r) * 0.455,
      };
    });
    return { tree, joints };
  });
  const felled = new Set(), released = new Set();
  // 树由断面切割单独处理，避免刚切开的整段树冠被 shear 立即打成散木。
  const sheared = {
    has: (id) => typeof id !== 'number' || released.has(id),
    add: (id) => released.add(id),
  };
  const cutArgs = { eye: plane, n: direction, e1: radial, e2: side, theta: Math.PI, reach: 1, slide };

  let phase = 'idle', lastDown = false, held = 0, age = 0, energy = 0, energyLeft = 1;
  let travelled = 0, swept = 0, nextPull = 0, buried = 0, hitBoss = false, launched = 0;
  let beat = 0, pulse = 0, radius = 0, lens = 0, stopped = false, cast = 0;
  const mass = () => (1.28 + 3.92 * energy) * Math.sqrt(energyLeft);
  const speed = () => 22 + 8 * energy;
  const frame = () => Math.min(MERGE_BEATS, Math.floor(30 * age + 1e-6));
  const note = (what, p = centre) => heard?.('purple', { what, p: p.clone(), charge: energy });

  function aim(feet, dir, tip) {
    direction.copy(dir).normalize();
    source.copy(tip ?? feet);
    origin.copy(feet).addScaledVector(direction, FOCUS);
    origin.y += 3.55;
    origin.y = Math.max(origin.y, world.ground(origin.x, origin.z) + 3.55);
    turn.setFromUnitVectors(FRONT, direction);
  }

  function placeOrbs(collapse) {
    const angle = held * 4.3 + 0.43 + (phase === 'merge' ? 8.2 * collapse ** 1.45 : 0);
    const spread = (1.78 + energy * 1.67) * (1 - collapse);
    tangent.set(Math.cos(angle) * spread, Math.sin(angle) * spread * 0.66, 0.25 * Math.sin(angle)).applyQuaternion(turn);
    cyan.copy(origin).add(tangent);
    crimson.copy(origin).sub(tangent);
  }

  function stir(at, pullRadius, force, warm) {
    ruin?.drawLoose?.(at, pullRadius, force, 0.085);
    for (const tree of world.trees ?? []) {
      if (!tree || tree.gone || !tree.clumps.length) continue;
      const strength = 1 - Math.hypot(tree.x - at.x, tree.z - at.z) / pullRadius;
      if (strength <= 0) continue;
      tree.shake = Math.max(tree.shake ?? 0, strength * (0.4 + 0.6 * energy));
      world.treeChanged?.(tree);
      if (Math.random() > strength * 0.55) continue;
      const [x, y, z, r] = tree.clumps[Math.floor(Math.random() * tree.clumps.length)];
      contact.set(at.x - x, at.y - y, at.z - z).normalize().multiplyScalar((warm ? -1 : 1) * (4 + 8 * energy));
      fx?.spawn?.({
        quick: true, kind: 4, x: x + rand(r), y: y + rand(r * 0.5), z: z + rand(r),
        vx: contact.x, vy: contact.y + 1, vz: contact.z, life: 0.43 + Math.random() * 0.4,
        size: [0.11, 0.12], colour: [0.37, 0.59, 0.19], grav: -3, drag: 1.25, spin: rand(7),
      });
    }
    // 草叶与尘土从地面起飞，「苍」向内卷，「赫」沿地面掀开。
    for (let i = 0; i < 3; i++) {
      const az = Math.random() * TAU, r = pullRadius * (0.27 + Math.random() * 0.56);
      const dx = Math.cos(az), dz = Math.sin(az), x = at.x + dx * r, z = at.z + dz * r;
      const y = world.ground(x, z);
      if (y < world.water || Math.abs(y - at.y) > pullRadius) continue;
      const leaf = i !== 0 && world.grassAt?.(x, z) > 0.24;
      const speed = (warm ? 1 : -1) * (3.2 + 6.2 * energy), lift = warm ? 1.9 : Math.min(6, 1.6 + (at.y - y) * 1.5);
      fx?.spawn?.({
        kind: leaf ? 4 : 2, x, y: y + 0.1, z, vx: dx * speed - dz * 1.1, vy: lift, vz: dz * speed + dx * 1.1,
        life: leaf ? 0.38 + Math.random() * 0.32 : 0.5, size: leaf ? [0.07, 0.13] : [0.35, 1.1],
        colour: leaf ? [0.37, 0.52, 0.17] : [0.55, 0.45, 0.34], alpha: leaf ? 0.9 : 0.19,
        grav: leaf ? -5 : 0, drag: 1.05, rot: rand(Math.PI), spin: rand(9),
      });
    }
  }

  function dust(at, count, force, glass = false) {
    for (let i = 0; i < count; i++) fx?.spawn?.({
      kind: glass ? 1 : 2, x: at.x + rand(0.25), y: at.y + rand(0.19), z: at.z + rand(0.25),
      vx: rand(force), vy: 0.7 + Math.random() * force * 0.5, vz: rand(force),
      life: 0.16 + Math.random() * (glass ? 0.24 : 0.39),
      size: glass ? [0.12, 0.025] : [0.34, 1.25],
      colour: glass ? [1.26, 0.93, 1.51] : [0.54, 0.46, 0.39], alpha: glass ? 0.75 : 0.25, drag: 1.45,
    });
  }

  function cutAt(n, reach, way) {
    radial.crossVectors(Math.abs(n.y) > 0.88 ? FRONT : UP, n).normalize();
    side.crossVectors(n, radial).normalize();
    cutArgs.n = n;
    cutArgs.reach = reach;
    cutArgs.slide = way;
    scars.beginCut();
    const first = ruin.cleave(cutArgs);
    radial.negate(); side.negate();
    const second = ruin.cleave(cutArgs);
    radial.negate(); side.negate();
    scars.endCut();
    const trees = (first?.trees ?? 0) + (second?.trees ?? 0);
    if (trees) scarTreeCuts(n);
    return (first?.welds ?? 0) + (second?.welds ?? 0) + (first?.pieces ?? 0) + (second?.pieces ?? 0) + trees;
  }

  function scarTreeCuts(n) {
    const states = ruin.memory.trees();
    for (let i = 0; i < trunks.length; i++) {
      const state = states[i];
      if (!state?.stump || state.move?.t !== 0 || felled.has(i)) continue;
      const [x, z, y] = state.pivot;
      if (Math.abs(tangent.set(x, y, -z).sub(plane).dot(n)) > 0.03) continue;
      const joint = trunks[i].joints.find(({ low, high }) => state.stump.includes(low) && !state.stump.includes(high));
      if (!joint) continue;
      scars.tree(joint.low, joint.at, joint.axis, joint.radius);
      scars.tree(joint.high, joint.at, tangent.copy(joint.axis).negate(), joint.radius);
      felled.add(i);
    }
  }

  function cutTrees(start, end, r) {
    let cut = 0;
    const r2 = r * r;
    for (let i = 0; i < trunks.length; i++) {
      const { tree, joints } = trunks[i];
      if (tree.gone || felled.has(i)) continue;
      let best = null, score = Infinity;
      for (const joint of joints) {
        contact.subVectors(joint.at, origin);
        const along = contact.dot(direction);
        if (along < start - r * 0.7 || along > end) continue;
        const off = contact.addScaledVector(direction, -Math.max(0, along)).lengthSq();
        if (off > r2 || off >= score) continue;
        best = joint;
        score = off;
      }
      if (!best) continue;
      if (ruin.memory.trees()[i]?.state !== 'stand') continue;
      plane.copy(best.at).addScaledVector(best.axis, 0.015);
      slide.copy(direction).addScaledVector(best.axis, -direction.dot(best.axis)).normalize();
      if (slide.lengthSq() < 0.1) slide.set(1, 0, 0);
      contact.copy(direction).addScaledVector(best.axis, 0.18).normalize();
      cut += cutAt(contact, best.radius + 0.24, slide);
    }
    return cut;
  }

  function cutBuildings(start, end, r) {
    const mesh = ruin.mesh;
    let along = (start + end) * 0.5, closest = Infinity;
    if (mesh) {
      const m = mesh.instanceMatrix.array, clipped = mesh.geometry.attributes.aClip.array;
      for (let k = 0; k < ruin.count; k++) {
        const v = k * 16, x = m[v + 12] - origin.x, y = m[v + 13] - origin.y, z = m[v + 14] - origin.z;
        const t = x * direction.x + y * direction.y + z * direction.z;
        if (t < start || t > end || x * x + y * y + z * z - t * t > r * r) continue;
        const c = k * 4;
        if (clipped[c] ** 2 + clipped[c + 1] ** 2 + clipped[c + 2] ** 2 > 0.5) continue;
        if (Math.abs(m[v]) + Math.abs(m[v + 1]) + Math.abs(m[v + 2]) < 0.001) continue;
        const score = Math.abs(t - (start + end) * 0.5) * 0.9 + Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t));
        if (score < closest) { along = t; closest = score; }
      }
      if (!Number.isFinite(closest)) return 0;
    }
    plane.copy(origin).addScaledVector(direction, along + 0.012);
    slide.copy(UP).addScaledVector(direction, -direction.y).normalize();
    return cutAt(direction, r, slide);
  }

  function carve(r) {
    if (!world.digs || Math.hypot(a.x - b.x, a.z - b.z) < 0.2) return;
    const ay = world.ground(a.x, a.z), by = world.ground(b.x, b.z);
    const y = (ay + by) * 0.5, separation = Math.abs((a.y + b.y) * 0.5 - y);
    if (ay <= world.water || by <= world.water || separation > r - 0.12) return;
    const width = Math.min(2.65, Math.sqrt(r * r - separation * separation) * 0.71);
    if (width < 0.36) return;
    const line = [[a.x, a.z], [b.x, b.z]];
    const depth = (0.18 + 0.62 * energy) * energyLeft;
    if (!world.gash(line, width, depth, { later: true, lip: 0.08 * width })) return;
    world.tellDug?.(1, 3, true);
    scars.ground(line[0], line[1], width * 0.87, cast);
    contact.copy(a).lerp(b, 0.5).setY(y + 0.08);
    world.mark?.(contact.x, contact.z, width * 0.68, 0, 0.59);
    // 不再抛出整块草皮（sod）：一米见方的绿色方块躺在湮灭沟里像积木，改抛小土块。
    ruin?.heave?.(contact.x, contact.z, width * 0.68, { sods: 0, clods: 2, power: 0.55 });
    dust(contact, 2, 3.1);
  }

  function sweep(end, r, finish) {
    while (end - swept >= CUT_STEP || (finish && end - swept > 0.04)) {
      const to = Math.min(swept + CUT_STEP, end);
      a.copy(origin).addScaledVector(direction, swept);
      b.copy(origin).addScaledVector(direction, to);
      let hits = 0;
      if (ruin?.cleave) {
        hits += cutTrees(swept, to, r);
        hits += cutBuildings(swept, to, r);
      }
      hits += ruin?.shear?.(a, b, r * 0.71, { power: (1.1 + 1.38 * energy) * energyLeft, limit: 11, seen: sheared }) ?? 0;
      carve(r);
      if (hits > 0 && beat <= 0) {
        beat = 0.19;
        note('impact', b);
      }
      swept = to;
    }
  }

  function finish(blocked = false) {
    phase = 'after';
    stopped = blocked;
    age = 0;
    note('end');
  }

  function shieldHit(hit) {
    beat = 0.25;
    dust(hit.point, hit.broken ? 13 : 24, hit.broken ? 5.5 : 8, true);
    note('impact', hit.point);
    if (hit.broken) energyLeft *= 0.72;
  }

  function launch() {
    phase = 'flight';
    age = 0;
    pulse = 3 * BEAT;
    centre.copy(origin);
    note('fire');
    const hit = ward?.impact?.(source, origin, 1.2 + 4.2 * energy, 0.26);
    if (!hit?.point) return;
    shieldHit(hit);
    if (!hit.broken) {
      centre.copy(hit.point);
      finish(true);
    }
  }

  function fly(dt) {
    let end = Math.min(RANGE, travelled + speed() * dt);
    const r = mass();
    previous.copy(origin).addScaledVector(direction, travelled);
    next.copy(origin).addScaledVector(direction, end);
    const shield = ward?.impact?.(previous, next, (1.45 + 5.4 * energy) * energyLeft, r * 0.86);
    const blocked = Boolean(shield?.point && !shield.broken);
    if (blocked) {
      const fraction = shield.fraction ?? (contact.copy(shield.point).sub(previous).dot(direction) - r * 0.86) / (end - travelled);
      end = THREE.MathUtils.lerp(travelled, end, unit(fraction));
      next.copy(origin).addScaledVector(direction, end);
    }
    const boss = giant?.centre ?? giant?.position;
    const beyondShield = blocked && boss?.isVector3 && contact.copy(boss).sub(shield.point).dot(direction) > 0;
    if (!hitBoss && !beyondShield && end >= travelled) {
      const damage = (26 + 53 * energy) * energyLeft * (shield?.broken ? 0.72 : 1);
      if (giant?.hitSegment) hitBoss = Boolean(giant.hitSegment(previous, next, r, damage));
      else if (boss?.isVector3 && giant.damage) {
        const along = THREE.MathUtils.clamp(contact.copy(boss).sub(previous).dot(direction), 0, end - travelled);
        contact.copy(previous).addScaledVector(direction, along);
        if (contact.distanceToSquared(boss) <= (r + (giant.radius ?? 1.5)) ** 2) {
          giant.damage(damage, contact);
          hitBoss = true;
        }
      }
      if (hitBoss && !shield?.point) { beat = 0.25; note('impact', next); }
    }
    const floor = world.ground(next.x, next.z);
    buried = floor - next.y > r * 0.74 ? buried + end - travelled : 0;
    travelled = end;
    centre.copy(next);
    if (shield?.point) shieldHit(shield);
    const finished = blocked || end >= RANGE || buried > 6.8 || energyLeft < 0.22;
    sweep(end, r, finished || Boolean(shield?.point));
    if (finished) finish(blocked);
  }

  function show() {
    const charging = phase === 'charge' || phase === 'merge';
    const merging = phase === 'merge', flying = phase === 'flight' || phase === 'after';
    const b = merging ? frame() : 0;
    const collapse = merging ? ease(b / 6.5) : 0;
    const ignition = merging ? ease((b - 3) / 5) : 0;
    const fade = phase === 'after' ? (1 - ease(age / AFTER)) * (stopped ? 0.55 : 1) : 1;
    const power = (0.62 + 0.38 * energy) * (1 - collapse);
    const orbitBody = (0.62 + 1.32 * energy) * (1 - 0.76 * collapse);
    if (charging) {
      centre.copy(origin);
      placeOrbs(collapse);
    }
    blue.draw(cyan, orbitBody, held + b * 0.065, charging ? power : 0);
    red.draw(crimson, orbitBody * 0.93, held + b * 0.065, charging ? power : 0);
    const ball = mass() * (merging ? 0.29 + 0.71 * ignition : 0.68 + 0.32 * fade);
    purple.draw(centre, ball, merging ? held + b * BEAT : held + launched, merging ? ignition : flying ? fade : 0);

    for (let i = 0; i < arcs.length; i++) {
      const flicker = 0.17 + 0.23 * Math.sin(held * (19 + 7 * i) + b * 1.2 + i * 2.2) ** 2;
      const reach = (0.91 + energy * 1.47) * (1 - collapse);
      bow.set((i - 1) * reach * 0.65, (i === 1 ? -1 : 1) * reach, (i - 1) * reach * 0.5).applyQuaternion(turn);
      arcs[i].draw(cyan, crimson, bow, 0.043 + energy * 0.052, held + b * BEAT, 5.9 * i,
        0.045 + energy * 0.17, charging ? power * flicker * (merging ? 1.75 : 0.62) : 0);
    }
    radius = merging && ignition > 0.1 ? ball : flying ? ball : charging ? orbitBody : 0;
    // The page lens cuts a black disc from the image, so keep refraction inside the layered plasma.
    lens = 0;
    const hue = charging && ignition < 0.5 ? 0.5 + 0.28 * Math.sin(held * 4.5) : 0;
    for (let i = 0; i < 3; i++) {
      light.c[i] = charging && ignition < 0.5 ? THREE.MathUtils.lerp(BLUE[i], RED[i], hue) : VIOLET[i];
    }
    light.x = centre.x; light.y = centre.y; light.z = centre.z;
    light.r = charging ? 9 + 11 * energy + 6 * ignition : ball * 3.8;
    light.power = charging ? (0.24 + 0.86 * energy + ignition * 0.7) : flying ? (0.62 + 0.88 * energy) * fade : 0;
    const pulling = charging && collapse < 0.71;
    const forceAt = pulling ? cyan : centre;
    push.x = forceAt.x; push.y = forceAt.y; push.z = forceAt.z;
    push.r = pulling ? 4.2 + 6 * energy : mass() * 2.5;
    push.power = pulling ? (-0.42 - 0.88 * energy) * (1 - collapse) : flying ? fade * (0.56 + energy) : ignition * 1.2;
    // blast.update 在此之前刷新自己的槽位，空闲时才借用它绘制「赫」的草浪。
    const grass = air?.uniforms.uPush.value[2];
    if (pulling && grass?.w === 0) grass.set(crimson.x, crimson.z, 3.8 + 4.7 * energy, (0.34 + 0.85 * energy) * (1 - collapse));
  }

  function idle() {
    phase = 'idle';
    held = age = energy = travelled = swept = nextPull = buried = launched = 0;
    energyLeft = 1;
    hitBoss = stopped = false;
    felled.clear();
    released.clear();
  }

  const api = {
    light, push, centre,
    get phase() { return phase; },
    get charge() { return phase === 'charge' || phase === 'merge' ? energy : 0; },
    get radius() { return radius; },
    get lens() { return lens; },
    get pace() { return phase === 'merge' ? frame() >= 5 ? 0.18 : 0.49 : pulse > BEAT ? 0.43 : 1; },
    get shake() { return beat * 1.15 + pulse * 5.2 + (phase === 'charge' ? energy ** 2 * 0.11 : 0); },
    get fov() { return (phase === 'charge' ? 3.8 * energy : phase === 'merge' ? 5 - frame() * 1.1 : 0) + pulse * 47 + beat * 4; },
    get dark() { return phase === 'charge' ? 0.14 * energy : phase === 'merge' ? (frame() < 5 ? 0.24 : 0.38) : beat * 0.23; },
    get white() { return phase === 'merge' && frame() === 6 ? 0.39 : pulse * 2.65 + beat * 0.2; },
    hold(down, feet, dir, tip) {
      const pressed = down && !lastDown, released = !down && lastDown;
      lastDown = down;
      if (pressed && phase === 'idle') {
        cast++;
        phase = 'charge';
        aim(feet, dir, tip);
        note('begin', origin);
      }
      if (phase !== 'charge') return;
      aim(feet, dir, tip);
      if (released) {
        phase = 'merge';
        age = 0;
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
    clear() {
      idle();
      lastDown = false;
      beat = pulse = 0;
      scars.clear();
      show();
    },
    update(dt, realDt = dt) {
      scars.update(dt);
      if (dt > 0) {
        pulse = Math.max(0, pulse - realDt);
        beat = Math.max(0, beat - realDt);
        if (phase === 'charge') {
          held += dt;
          energy = ease(held / CHARGE_TIME);
          if (held >= nextPull) {
            nextPull = held + 0.12;
            placeOrbs(0);
            stir(cyan, 4.2 + 7.8 * energy, 10 + 29 * energy, false);
            stir(crimson, 3.9 + 6.3 * energy, -8 - 25 * energy, true);
          }
        } else if (phase === 'merge') {
          age += realDt;
          if (age + 1e-6 >= MERGE_BEATS * BEAT) launch();
        } else if (phase === 'flight') {
          launched += dt;
          fly(dt);
        } else if (phase === 'after') {
          launched += dt;
          age += dt;
          if (age >= AFTER) idle();
        }
      }
      show();
    },
    memory() {
      return { phase, lastDown, held, age, energy, energyLeft, travelled, swept, nextPull, buried, hitBoss, launched,
        beat, pulse, stopped, cast, origin: origin.toArray(), direction: direction.toArray(), source: source.toArray(),
        centre: centre.toArray(), felled: [...felled], released: [...released], scars: scars.memory() };
    },
    restore(o) {
      ({ phase, lastDown, held, age, energy, energyLeft, travelled, swept, nextPull, buried, hitBoss, launched,
        beat, pulse, stopped, cast } = o);
      origin.fromArray(o.origin);
      direction.fromArray(o.direction);
      source.fromArray(o.source);
      centre.fromArray(o.centre);
      turn.setFromUnitVectors(FRONT, direction);
      felled.clear();
      for (const tree of o.felled) felled.add(tree);
      released.clear();
      for (const piece of o.released) released.add(piece);
      scars.restore(o.scars);
      show();
    },
  };
  api.clear();
  return api;
}
