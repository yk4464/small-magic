import * as THREE from 'three';
import { createAir } from './air.js';
import { arcaneLight, ease, seedOf, unit } from './arcane-vfx.js';
import { buildShrine } from './shrine-architecture.js';
import { makeBlades, makeBoundary } from './shrine-blades.js';

const BEAT = 1 / 30, WAVE = 3 * BEAT;
const CHARGE_TIME = 1.15, OPEN_TIME = 0.64, CLOSE_TIME = 0.88;
const INK = [1.67, 0.15, 0.12], SPARK = [1.42, 0.62, 0.33];
const V = () => new THREE.Vector3();
const STEPS_BACK = [12, 16, 9, 20], SIDE_STEPS = [0, 5, -5, 9, -9];

function relayFurrow(world, pts, width, box) {
  if (!world.onDigSoon) { world.onDig?.(box, 2); return; }
  // 保留整道沟的回溯记录，只把碰撞回填拆成窄段，避免唤醒斜沟两旁的建筑。
  const far = width * 2.4;
  let [x0, z0] = pts[0], x1 = x0, z1 = z0;
  for (let i = 1; i < pts.length; i++) {
    const [x, z] = pts[i];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    if (i + 1 < pts.length && Math.max(x1 - x0, z1 - z0) < 8) continue;
    world.onDigSoon([x0 - far, z0 - far, x1 + far, z1 + far], 2);
    x0 = x1 = x; z0 = z1 = z;
  }
}

export function createShrine({ air = createAir(), world, ruin, fx, scene, giant, ward, heard }) {
  const shrine = buildShrine(scene, air, world.atlas ?? null);
  const blades = makeBlades(scene), boundary = makeBoundary(scene, world);
  const centre = V(), base = V(), target = V(), eye = V();
  const across = V(), up = V(), n = V(), e1 = V(), e2 = V(), slide = V();
  const a = V(), b = V(), from = V(), to = V(), ray = V(), point = V();
  const drift = V(), centreline = V(), bladeAxis = V(), bladeUp = V();
  const light = arcaneLight(INK), push = { x: 0, y: -999, z: 0, r: 1, power: 0 };
  const stats = { attempts: 0, welds: 0, pieces: 0, trees: 0, furrows: 0, cells: 0, blocked: 0 };
  let phase = 'idle', lastDown = false, power = 0, held = 0, age = 0, t = 0, facing = 0, salt = 0;
  let wave = 0, nextWave = 0, closeFrom = 0, blip = 0, radius = 0, strike = 0;

  const ground = (x, z) => Math.max(world.ground(x, z), world.water ?? -Infinity);
  const roll = (i) => seedOf(salt + wave * 71 + i);
  const note = (what, p = centre) => heard?.('shrine', { what, p: p.clone(), power });

  function locate(feet, dir) {
    const angle = Math.hypot(dir.x, dir.z) > 0.001 ? Math.atan2(dir.x, dir.z) : facing;
    if (held > 0 && (feet.x - centre.x) ** 2 + (feet.z - centre.z) ** 2 < 0.16 && Math.cos(angle - facing) > 0.999) return;
    centre.copy(feet);
    centre.y = ground(feet.x, feet.z);
    facing = angle;
    const dx = Math.sin(angle), dz = Math.cos(angle), water = world.water ?? -Infinity;
    let best = Infinity;
    for (const back of STEPS_BACK) for (const side of SIDE_STEPS) {
      const x = feet.x - dx * back + dz * side, z = feet.z - dz * back - dx * side;
      const h = world.ground(x, z);
      let score = Math.abs(back - 12) * 0.23 + Math.abs(side) * 0.18;
      for (const sx of [-5, 0, 5]) for (const sz of [-4, 0, 4]) {
        const y = world.ground(x + dz * sx + dx * sz, z - dx * sx + dz * sz);
        score += Math.abs(y - h) * 0.31 + (y < water + 0.08 ? 2.65 : 0);
      }
      for (const tree of world.trees ?? []) {
        if (tree && !tree.down && !tree.gone && (x - tree.x) ** 2 + (z - tree.z) ** 2 < 6.2 ** 2) score += 1.9;
      }
      if (score < best) { base.set(x, Math.max(h, water), z); best = score; }
    }
  }

  function currentRadius() {
    const full = 23 + 25 * power;
    if (phase === 'charge') return 0.6 + 5.2 * ease(power);
    if (phase === 'open') return full * (0.11 + 0.89 * (1 - (1 - unit(t / OPEN_TIME)) ** 2));
    if (phase === 'closing') return closeFrom * (1 - ease(t / CLOSE_TIME));
    return 0;
  }

  function chooseTarget(physical) {
    const max = Math.max(0, Math.min(radius * 0.73, radius - 7));
    const within = (x, z) => (x - centre.x) ** 2 + (z - centre.z) ** 2 < max * max;
    const boss = giant?.centre;
    if ((wave % 9 === 1 || !physical && wave % 5 === 3) && boss?.isVector3 && giant.health > 0 && within(boss.x, boss.z)) {
      target.copy(boss);
      return 'giant';
    }
    let score = -Infinity;
    const treeBeat = wave % 12 === 4;
    let kind = null;
    if (physical) for (const tree of world.trees ?? []) {
      if (!tree || tree.down || tree.gone || !tree.parts?.length || !within(tree.x, tree.z)) continue;
      const rank = roll(tree.id + 123) + (treeBeat ? 1.25 : -0.45);
      if (rank <= score) continue;
      const tr = world.parts?.[tree.parts[0]];
      if (!tr || tr.kind !== 'trunk') continue;
      const q = 0.25 + 0.55 * roll(tree.id + 411);
      target.set(THREE.MathUtils.lerp(tr.a[0], tr.b[0], q), THREE.MathUtils.lerp(tr.a[1], tr.b[1], q),
        THREE.MathUtils.lerp(tr.a[2], tr.b[2], q));
      score = rank;
      kind = 'tree';
    }
    const positions = ruin?.memory?.pos;
    if (physical && positions && score < 1.2) {
      const count = positions.length / 3, stride = Math.max(1, Math.floor(count / 720));
      for (let i = (wave * 13) % stride; i < count; i += stride) {
        // 快照坐标按物理引擎的 (x, -z, y) 排列。
        const k = i * 3, x = positions[k], z = -positions[k + 1], y = positions[k + 2];
        if (!within(x, z) || y < centre.y - 8 || y > centre.y + 25) continue;
        const rank = roll(i) + 0.16 * Math.min(1, (y - centre.y) / 6);
        if (rank <= score || y < ground(x, z) + 0.32) continue;
        score = rank;
        kind = 'masonry';
        target.set(x, y, z);
      }
    }
    if (kind) return kind;
    const angle = facing + wave * 2.3999632, distance = max * (0.22 + 0.71 * roll(16));
    const x = centre.x + Math.cos(angle) * distance, z = centre.z + Math.sin(angle) * distance;
    target.set(x, ground(x, z) + 1.2 + 2.6 * roll(11), z);
    return null;
  }

  function direction(angle, out) {
    return out.copy(up).multiplyScalar(-Math.cos(angle)).addScaledVector(across, Math.sin(angle));
  }

  function dustAt(p, quantity, scatter) {
    for (let i = 0; i < quantity; i++) {
      const speed = (roll(299 + i) - 0.35) * 19;
      const drift = (roll(378 + i) - 0.5) * 7 * scatter;
      fx?.spawn({
        kind: 1, x: p.x, y: p.y, z: p.z,
        vx: across.x * speed + n.x * drift, vy: 2.4 + 5.4 * roll(103 + i) + n.y * drift,
        vz: across.z * speed + n.z * drift, life: 0.29 + 0.46 * roll(491 + i),
        size: [0.075 + 0.095 * roll(815 + i), 0.03], colour: SPARK, grav: -10, drag: 1,
      });
    }
  }

  function groundHit(angle, reach) {
    direction(angle, ray);
    if (ray.y >= -0.08) return false;
    const gap = (d) => eye.y + ray.y * d - ground(eye.x + ray.x * d, eye.z + ray.z * d);
    if (gap(0) <= 0) return false;
    let prev = 0;
    for (let d = Math.min(2, reach); d <= reach; d = Math.min(d + 2, reach)) {
      if (gap(d) <= 0) {
        let low = prev, high = d;
        for (let i = 0; i < 8; i++) {
          const mid = (low + high) * 0.5;
          if (gap(mid) > 0) low = mid;
          else high = mid;
        }
        point.copy(eye).addScaledVector(ray, high);
        return world.ground(point.x, point.z) > (world.water ?? -Infinity) + 0.045;
      }
      if (d === reach) break;
      prev = d;
    }
    return false;
  }

  function cutGround(start, end, reach) {
    if (!world.gash || world.digs === false) return;
    const segments = Math.ceil((end - start) * reach / 1.45);
    let pts = [];
    function gashPath() {
      if (pts.length < 3) return;
      const width = 0.64 + power * 0.41, queue = world.dugLater, before = queue?.length ?? 0;
      const cells = world.gash(pts, width, 0.58 + power * 0.62, {
        lip: 0.18 + power * 0.22, later: Boolean(queue),
      });
      const box = queue?.length > before ? queue.pop() : null;
      if (!cells) return;
      stats.cells += cells; stats.furrows++;
      if (box) relayFurrow(world, pts, width, box);
      for (let i = 2; i < pts.length; i += 8) {
        const [x, z] = pts[i];
        ruin?.heave?.(x, z, 0.78, { sods: 0, clods: 2, power: 0.35 });
      }
    }
    for (let i = 0; i <= segments; i++) {
      if (groundHit(THREE.MathUtils.lerp(start, end, i / segments), reach)) {
        const last = pts[pts.length - 1];
        if (last && Math.hypot(point.x - last[0], point.z - last[1]) > 4) { gashPath(); pts = []; }
        pts.push([point.x, point.z]);
      } else if (pts.length) {
        gashPath();
        pts = [];
      }
    }
    gashPath();
  }

  function paintWave(width, blocked) {
    blades.add(a, b, up, age, width, wave * 9.7, 0.63, 1, 0.86 + roll(33) * 1.06);
    // 伴刃沿同一截面迸开。格挡时留在主刃的截断点之前。
    for (let i = 0; i < 3; i++) {
      const side = i % 2 ? -1 : 1;
      const offset = 0.67 + 0.59 * i;
      drift.copy(n).multiplyScalar(side * offset).addScaledVector(up, side * (0.57 + offset * 0.46));
      from.copy(a).lerp(b, 0.06 + 0.19 * roll(47 + i)).add(drift);
      to.copy(b).lerp(a, (blocked ? 0.19 : 0.07) + 0.26 * roll(67 + i)).add(drift);
      if (from.y < ground(from.x, from.z) + 0.26) from.y = ground(from.x, from.z) + 0.26;
      if (to.y < ground(to.x, to.z) + 0.26) to.y = ground(to.x, to.z) + 0.26;
      blades.add(from, to, up, age + (i + 1) * 0.011, width * (0.92 - i * 0.18),
        wave * 13.1 + i * 4.1, 0.33 + 0.18 * roll(7 + i), 0.96 - i * 0.16, 0.43 + 1.4 * roll(92 + i));
    }
    if (!blocked) {
      // 远近交错的余波从施法方向掠过，避免所有刀光都在玩家身后的边沿。
      const near = wave % 2 === 0;
      const depth = Math.min(radius * 0.63, near ? 7 + 9 * roll(262) : 19 + 10 * roll(262));
      const shift = (roll(263) - 0.5) * depth * 0.71;
      const dx = Math.sin(facing), dz = Math.cos(facing);
      centreline.copy(centre).add(drift.set(dx * depth + dz * shift, 0, dz * depth - dx * shift));
      centreline.y = ground(centreline.x, centreline.z) + (near ? 2.4 : 4.1) + 3.4 * roll(264);
      const heading = facing + (roll(265) - 0.5) * 1.42;
      bladeAxis.set(Math.cos(heading), (roll(266) - 0.5) * 0.89, -Math.sin(heading)).normalize();
      bladeUp.copy(up).lerp(drift.set(0, 1, 0), 0.6).normalize();
      const length = Math.min(radius * 0.2, (near ? 3.4 : 6.3) + 3.5 * roll(267));
      from.copy(centreline).addScaledVector(bladeAxis, -length);
      to.copy(centreline).addScaledVector(bladeAxis, length);
      from.y = Math.max(from.y, ground(from.x, from.z) + 0.42);
      to.y = Math.max(to.y, ground(to.x, to.z) + 0.42);
      blades.add(from, to, bladeUp, age + 0.04, width * (near ? 0.63 : 0.86), wave * 8.1,
        0.34, 0.78, 0.76 + roll(269) * 1.23);
    }
  }

  function slash() {
    // 高密度余波留给画面，实体斩切最多每三拍一次。
    const physical = wave % 3 === 1;
    const candidate = chooseTarget(physical);
    const angle = facing + wave * 2.3999632 + (roll(29) - 0.5) * 0.34;
    const tilt = [0.36, 0.13, -0.45, 0.51, 0, -0.23, -0.42, 0.58][wave % 8];
    const tight = candidate === 'masonry';
    const rise = (tight ? 7 : 10.6) + 1.2 * power + 2 * roll(1);
    const half = tight ? 0.44 + 0.1 * power : 0.69 + 0.14 * power;
    across.set(Math.cos(angle), 0, Math.sin(angle));
    up.set(-across.z * Math.sin(tilt), Math.cos(tilt), across.x * Math.sin(tilt));
    eye.copy(target).addScaledVector(up, rise);
    // 扇面的水平投影留在领域内，同时计入原版 cleave 允许的角度余量。
    const projected = Math.hypot(Math.sin(half + 0.035), Math.sin(tilt));
    const room = radius - 0.65 - Math.hypot(eye.x - centre.x, eye.z - centre.z);
    const reach = Math.min(rise + 9 + 2.6 * power, room / projected);
    const cutReach = tight ? Math.min(reach, rise + 3.4 + 1.3 * power) : reach;
    if (reach < 7) { wave++; return; }
    const range = Math.min(cutReach - 0.06, rise / Math.cos(half));
    a.copy(eye).addScaledVector(direction(-half, ray), range);
    b.copy(eye).addScaledVector(direction(half, ray), range);
    n.crossVectors(up, across).normalize();
    if (n.y < 0) n.negate();
    const guard = ward?.impact?.(a, b, 0.75 + 1.48 * power, 0.22 + 0.17 * power);
    const blocked = guard && !guard.broken;
    let end = half;
    if (blocked) {
      end = Math.atan((2 * guard.fraction - 1) * Math.tan(half));
      b.copy(eye).addScaledVector(direction(end, ray), range * Math.cos(half) / Math.cos(end));
      dustAt(b, 12, 1.2);
      stats.blocked++;
    }
    if (a.distanceToSquared(b) < 0.1) { wave++; return; }

    const width = 0.87 + power * 0.42 + roll(6) * 0.29;
    paintWave(width, blocked);
    const stop = end - (blocked ? 0.061 : 0);
    let cut;
    if (stop + half > 0.055) {
      direction(-half, e1);
      e2.copy(across).multiplyScalar(Math.cos(half)).addScaledVector(up, -Math.sin(half));
      slide.set(0, -1, 0).addScaledVector(n, n.y).normalize();
      if (physical && candidate && ruin?.cleave) {
        cut = ruin.cleave({ eye, n, e1, e2, theta: stop + half, reach: cutReach, slide });
        stats.attempts++;
        stats.welds += cut.welds;
        stats.pieces += cut.pieces;
        stats.trees += cut.trees;
      }
      if (physical || !candidate && wave % 6 === 2) cutGround(-half, stop, reach);
      const boss = giant?.centre;
      if (!blocked || !boss || point.subVectors(boss, b).dot(across) <= 0) {
        giant?.hitSegment?.(a, b, 0.62 + 0.62 * power, (1.7 + 1.9 * power) * (guard?.broken ? 0.7 : 1));
      }
    }
    const impact = cut && cut.welds + cut.pieces + cut.trees > 0;
    for (let i = 0; i < 3; i++) {
      point.copy(a).lerp(b, 0.11 + (i + roll(64 + i)) * 0.25);
      if (point.y >= ground(point.x, point.z) - 0.15) dustAt(point, impact ? 5 : 3, 0.7);
    }
    if (impact || guard || wave % 3 === 0) note('slash', guard?.point ?? point.copy(a).lerp(b, 0.5));
    strike = Math.max(strike, impact ? 0.15 : 0.09);
    wave++;
  }

  function show() {
    radius = currentRadius();
    const opened = phase === 'open' ? ease(t / OPEN_TIME) : 0;
    const falling = phase === 'closing' ? ease(t / CLOSE_TIME) : 0;
    const charged = 0.06 + 0.77 * ease(held / CHARGE_TIME);
    const rise = phase === 'charge' ? charged : phase === 'open' ? charged + (1 - charged) * opened : 1 - falling;
    const energy = phase === 'charge' ? ease(power) : 1 - falling;
    shrine.group.visible = phase !== 'idle' && rise > 0.006;
    if (shrine.group.visible) {
      shrine.group.position.copy(base).setY(base.y - (1 - rise) * 1.74);
      shrine.group.scale.set(0.88 + rise * 0.12, 0.13 + rise * 0.87, 0.88 + rise * 0.12);
      shrine.group.rotation.y = Math.atan2(centre.x - base.x, centre.z - base.z);
      shrine.uniforms.uAge.value = age;
      shrine.uniforms.uPower.value = (0.63 + strike * 1.17) * energy * rise;
      shrine.uniforms.uWritten.value = phase === 'charge' ? 0.78 * ease(power) : phase === 'closing' ? 1 - falling : 0.78 + 0.22 * opened;
    }
    const wavefront = phase === 'open' ? (1 - unit(t / OPEN_TIME)) ** 2 : phase === 'closing' ? 0.5 * Math.sin(Math.PI * falling) : 0;
    boundary(centre, radius, age, energy * (phase === 'charge' ? 0.49 : 0.66 + strike * 0.83), wavefront);
    blades.draw(age, phase === 'idle' ? 0 : 1 - falling);
    light.x = push.x = base.x; light.y = push.y = base.y + 4.4 * rise; light.z = push.z = base.z;
    light.r = 15 + radius * 0.36;
    light.power = phase === 'idle' ? 0 : rise * energy * (0.72 + strike * 1.65 + wavefront * 0.6);
    push.r = Math.max(2, radius);
    push.power = phase === 'idle' ? 0 : energy * (wavefront * 1.18 + strike * 1.9 + 0.32) * rise;
  }

  function reset() {
    phase = 'idle';
    power = held = age = t = wave = nextWave = closeFrom = strike = blip = 0;
    blades.clear();
  }

  function close() {
    closeFrom = currentRadius();
    phase = 'closing';
    t = 0;
    note('end');
  }

  const api = {
    light, push, centre, stats,
    get phase() { return phase; },
    get radius() { return radius; },
    get charge() { return phase === 'charge' ? power : 0; },
    get pace() { return blip > 0 ? 0.37 : phase === 'open' && t < OPEN_TIME ? 0.73 : 1; },
    get shake() { return strike * 0.95 + blip * 11.4; },
    get fov() {
      if (phase === 'open') return 5.3 * ease(t / OPEN_TIME) - blip * 43;
      if (phase === 'closing') return 5.3 * (1 - ease(t / CLOSE_TIME));
      return -2.3 * power;
    },
    get dark() {
      if (phase === 'charge') return 0.19 * power;
      if (phase === 'open') return (0.29 + 0.13 * power) * ease(t / OPEN_TIME);
      return phase === 'closing' ? (0.29 + 0.13 * power) * (1 - ease(t / CLOSE_TIME)) : 0;
    },
    get white() { return blip * 3.6; },
    hold(down, feet, dir) {
      const pressed = down && !lastDown, released = !down && lastDown;
      lastDown = down;
      if (pressed && phase === 'idle') {
        phase = 'charge';
        held = t = age = 0; power = 0.18;
        salt = Math.random() * 8192;
        for (const k in stats) stats[k] = 0;
        locate(feet, dir);
        note('begin');
      } else if (pressed && phase === 'open') close();
      if (phase !== 'charge') return;
      locate(feet, dir);
      if (released) {
        phase = 'open'; t = 0; nextWave = 6 * BEAT;
        blip = 3 * BEAT;
        note('open');
      }
    },
    cancel() {
      lastDown = false;
      if (phase !== 'charge') return;
      note('end');
      reset();
      show();
    },
    clear() {
      reset();
      lastDown = false;
      for (const k in stats) stats[k] = 0;
      show();
    },
    update(dt, realDt = dt) {
      if (dt <= 0 || phase === 'idle') return;
      blip = Math.max(0, blip - realDt);
      age += dt; t += dt;
      strike = Math.max(0, strike - dt);
      if (phase === 'charge') {
        held += dt;
        power = 0.18 + 0.82 * ease(held / CHARGE_TIME);
      } else if (phase === 'open') {
        radius = currentRadius();
        if (t >= 4.9 + 3.5 * power) close();
        else if (t + 1e-7 >= nextWave) {
          // 慢帧只执行一刀，避免把漏掉的切割堆在同一帧。
          nextWave = t + WAVE;
          slash();
        }
      } else if (t >= CLOSE_TIME) reset();
      show();
    },
    memory() {
      return { phase, lastDown, power, held, age, t, facing, salt, wave, nextWave, closeFrom, blip, strike,
        centre: centre.toArray(), base: base.toArray(), stats: { ...stats }, cuts: blades.memory(age) };
    },
    restore(o) {
      ({ phase, lastDown, power, held, age, t, facing, salt, wave, nextWave, closeFrom, blip, strike } = o);
      centre.fromArray(o.centre);
      base.fromArray(o.base);
      Object.assign(stats, o.stats);
      blades.restore(o.cuts);
      show();
    },
  };
  api.clear();
  return api;
}
