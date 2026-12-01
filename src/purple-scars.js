import * as THREE from 'three';

const SURFACES = 256, FURROWS = 64;
const HISTORY = 8192;
const BOX = 0, WOOD = 1, EARTH = 2;
const MAX_HEAT = 12;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const support = (size, axis) => (Math.abs(axis.x) * size.x + Math.abs(axis.y) * size.y + Math.abs(axis.z) * size.z) * 0.5;

function makeBatch(scene, air, terrain, limit) {
  const geometry = new THREE.PlaneGeometry(2, 2, terrain ? 12 : 1, terrain ? 8 : 1);
  const attribute = (name, width) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(limit * width), width).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const style = attribute('aStyle', 4);
  const localX = attribute('aLocalX', 3), localY = attribute('aLocalY', 3), localO = attribute('aLocalO', 3);
  const uniforms = {
    tHeight: air?.uniforms.tHeight ?? { value: null },
    uMap: air?.uniforms.uMap ?? { value: new THREE.Vector4() },
  };
  const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      attribute vec4 aStyle;
      attribute vec3 aLocalX, aLocalY, aLocalO;
      varying vec4 vStyle;
      varying vec2 vP;
      varying vec3 vWorld, vLocal;
      ${terrain ? /* glsl */ `
      uniform sampler2D tHeight;
      uniform vec4 uMap;
      // 与草地共用高度图和三角面，沟痕会随地表变形。
      float land(vec2 xz) {
        vec2 grid = clamp((xz - uMap.xy) * (2.0 * uMap.z * uMap.w) - 0.5, vec2(0.0), vec2(510.999));
        vec2 i = floor(grid);
        vec2 f = fract(grid);
        vec2 uv = (i + 0.5) / 512.0;
        vec2 px = vec2(1.0 / 512.0, 0.0), py = vec2(0.0, 1.0 / 512.0);
        float a = texture2D(tHeight, uv).r;
        float b = texture2D(tHeight, uv + px).r;
        float c = texture2D(tHeight, uv + py).r;
        float d = texture2D(tHeight, uv + px + py).r;
        return f.x + f.y < 1.0
          ? a + (b - a) * f.x + (c - a) * f.y
          : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
      }` : ''}
      void main() {
        vStyle = aStyle;
        vP = position.xy;
        vLocal = aLocalO + aLocalX * vP.x + aLocalY * vP.y;
        vec4 w = instanceMatrix * vec4(position, 1.0);
        ${terrain ? 'w.y = land(w.xz) + 0.03;' : ''}
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vStyle;
      varying vec2 vP;
      varying vec3 vWorld, vLocal;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(0.1031, 0.11369, 0.13787));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      float grain(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        float heat = vStyle.x, seed = vStyle.y, kind = vStyle.z, charred = vStyle.w;
        vec2 p = vP;
        float edge, fissure, grit;
        if (kind < 0.5) {
          vec3 margin = 0.5 - abs(vLocal);
          float rim = min(margin.x, min(margin.y, margin.z));
          if (rim < 0.002) discard;
          edge = 1.0 - smoothstep(0.026, 0.16, rim);
          grit = grain(p * 9.5 + seed);
          fissure = abs(sin(p.x * 19.0 + p.y * 9.0 + grit * 6.5));
        } else if (kind < 1.5) {
          grit = grain(p * 8.2 + seed);
          float r = length(p + 0.09 * vec2(grit - 0.5, grain(p * 3.1 + seed) - 0.5));
          if (r >= 1.0) discard;
          edge = smoothstep(0.58, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r));
          fissure = abs(sin(r * 22.0 + grit * 2.5));
        } else {
          // 世界坐标的细纹跨过相邻沟段，余热落在沟底和两侧斜壁。
          vec2 w = vWorld.xz;
          grit = grain(w * 3.1 + seed);
          float along = p.x + 0.13 * (grit - 0.5);
          edge = exp(-pow((abs(along) - 0.49) * 8.0, 2.0)) * (0.24 + 0.76 * grit);
          fissure = abs(sin(along * 17.0 + grit * 2.8 + 0.65 * grain(w * 7.0)));
          charred *= (1.0 - smoothstep(0.51, 0.94, abs(along)));
          heat *= (1.0 - smoothstep(0.73, 1.0, abs(along))) * (1.0 - smoothstep(0.47, 1.0, abs(p.y)));
        }
        vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        float rimLight = pow(1.0 - abs(dot(N, normalize(cameraPosition - vWorld))), 2.0);
        float vein = (1.0 - smoothstep(0.065, 0.29 + fwidth(fissure) * 0.55, fissure)) * smoothstep(0.32, 0.71, grit);
        float I = heat * (0.20 + 0.63 * grit + 1.12 * edge + 2.9 * vein) * (0.83 + 0.39 * rimLight);
        float alpha = min(0.94, max(charred * heat * 0.55, I * 0.81));
        if (alpha < 0.006) discard;
        vec3 c = mix(vec3(0.084, 0.028, 0.135), vec3(0.69, 0.27, 1.19), clamp(I * 1.6, 0.0, 1.0));
        c += vec3(0.89, 0.61, 1.12) * I * (0.29 + 0.73 * vein);
        gl_FragColor = vec4(c, alpha);
      }`,
  }), limit);
  mesh.name = terrain ? 'purple-furrows' : 'purple-cut-scars';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  // One transparent dummy instance makes the material compile during the game's shader warm-up.
  mesh.count = 1;
  mesh.visible = true;
  scene.add(mesh);
  return {
    mesh, limit, count: 0,
    put(matrix, heat, seed, kind, shade, x, y, o) {
      const i = this.count++;
      mesh.setMatrixAt(i, matrix);
      style.setXYZW(i, heat, seed, kind, shade);
      localX.setXYZ(i, x.x, x.y, x.z);
      localY.setXYZ(i, y.x, y.y, y.z);
      localO.setXYZ(i, o.x, o.y, o.z);
    },
    upload() {
      mesh.count = Math.max(this.count, 1);
      mesh.visible = true;
      if (!this.count) style.setX(0, 0);
      for (const a of [mesh.instanceMatrix, style, localX, localY, localO]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, mesh.count * a.itemSize);
        a.needsUpdate = true;
      }
    },
  };
}

export function createPurpleScars({ air, world, ruin, scene }) {
  const faces = makeBatch(scene, air, false, SURFACES), furrows = air && makeBatch(scene, air, true, FURROWS);
  // 时间快照存记录编号和时钟，回溯后从旧编号继续记录新的切痕。
  const records = Array.from({ length: HISTORY }, () => ({ id: 0, prev: 0, born: 0, kind: 0, host: 0, x: new THREE.Vector3(), y: new THREE.Vector3(), o: new THREE.Vector3(), depth: 0, size: 0 }));
  const boxMesh = ruin?.mesh;
  const clips = boxMesh?.geometry.attributes.aClip, cuts = boxMesh?.geometry.attributes.aCut;
  const before = cuts && new Float32Array(cuts.count * 4);
  const pose = new THREE.Matrix4(), plane = new THREE.Matrix4(), turn = new THREE.Quaternion();
  const centre = new THREE.Vector3(), normal = centre.clone(), x = centre.clone(), y = centre.clone(), z = centre.clone();
  const localX = centre.clone(), localY = centre.clone(), localO = centre.clone(), size = centre.clone();
  const offset = centre.clone(), rest = centre.clone();
  const used = new Set();
  let serial = 0, head = 0, clock = 0, expiry = 0;

  function record(kind, host) {
    const s = records[++serial % HISTORY];
    Object.assign(s, { id: serial, prev: head, born: clock, kind, host });
    head = serial;
    expiry = clock + MAX_HEAT;
    return s;
  }

  function beginCut() {
    if (before) before.set(cuts.array);
  }

  function endCut() {
    if (!before) return;
    for (let i = 0; i < boxMesh.count; i++) {
      const c = i * 4, a = cuts.array;
      if (a[c] === before[c] && a[c + 1] === before[c + 1] && a[c + 2] === before[c + 2] && a[c + 3] === before[c + 3]) continue;
      const s = record(BOX, i);
      s.x.fromBufferAttribute(clips, i);
      if (s.x.lengthSq() > 0.5) {
        s.depth = clips.getW(i);
      } else {
        normal.fromBufferAttribute(cuts, i);
        const xx = Math.abs(normal.x), yy = Math.abs(normal.y), zz = Math.abs(normal.z);
        const axis = xx >= yy && xx >= zz ? 0 : yy >= zz ? 1 : 2;
        s.x.set(0, 0, 0).setComponent(axis, Math.sign(normal.getComponent(axis)) || 1);
        s.depth = Infinity;
      }
    }
  }

  function tree(part, at, axis, radius) {
    const s = record(WOOD, part);
    s.o.copy(at);
    s.x.copy(axis);
    s.size = radius;
  }

  function ground(a, b, width, seed) {
    if (!furrows) return;
    const s = record(EARTH, seed);
    s.o.set((a[0] + b[0]) * 0.5, 0, (a[1] + b[1]) * 0.5);
    s.y.set(b[0] - a[0], 0, b[1] - a[1]);
    s.size = width;
  }

  function frame(s, heat) {
    const seed = (s.kind === EARTH ? s.host : s.id) * 0.719;
    if (s.kind === EARTH) {
      if (world.dugAt?.(s.o.x, s.o.z) > -0.035) return;
      y.copy(s.y).multiplyScalar(0.63);
      x.crossVectors(y, UP).normalize().multiplyScalar(s.size);
      z.copy(UP);
      plane.makeBasis(x, y, z).setPosition(s.o);
      furrows.put(plane, heat, seed, EARTH, 0.63, x, y, s.o);
      return;
    }

    if (s.kind === BOX) {
      if (s.host >= boxMesh.count) return;
      boxMesh.getMatrixAt(s.host, pose);
      pose.decompose(centre, turn, size);
      if (size.x < 0.001 || size.y < 0.001 || size.z < 0.001) return;
      normal.copy(s.x);
      const flatFace = s.depth === Infinity;
      // aClip 位于碎石原来的米制坐标。把同一截面变换到碎石当前的位置。
      localO.copy(normal).multiplyScalar(flatFace ? support(size, normal) : s.depth);
      x.crossVectors(normal, Math.abs(normal.y) > 0.8 ? RIGHT : UP).normalize();
      y.crossVectors(x, normal).normalize();
      x.multiplyScalar(support(size, x));
      y.multiplyScalar(support(size, y));
      centre.copy(localO).addScaledVector(normal, flatFace ? 0.006 : -0.006).divide(size).applyMatrix4(pose);
      localX.copy(x).divide(size);
      localY.copy(y).divide(size);
      localO.divide(size);
      if (flatFace) localO.multiplyScalar(0.982);
      plane.makeBasis(x.applyQuaternion(turn), y.applyQuaternion(turn), normal.applyQuaternion(turn)).setPosition(centre);
      faces.put(plane, heat, seed, BOX, 0.85, localX, localY, localO);
      return;
    }

    const part = world.parts[s.host], owner = world.trees[part.tree];
    if (owner.gone) return;
    centre.copy(s.o);
    normal.copy(s.x);
    const data = air?.parts.data, W = air?.parts.W;
    if (data && data[(W + s.host) * 4 + 3] >= 0.5) {
      rest.fromArray(data, s.host * 4);
      offset.fromArray(data, (W + s.host) * 4);
      turn.fromArray(data, (2 * W + s.host) * 4);
      centre.sub(rest).applyQuaternion(turn).add(offset);
      normal.applyQuaternion(turn);
      if (data[(W + s.host) * 4 + 3] > 1.5) centre.y = Math.max(centre.y, world.ground(centre.x, centre.z) + 0.07);
    }
    centre.addScaledVector(normal, 0.021);
    x.crossVectors(normal, Math.abs(normal.y) > 0.8 ? RIGHT : UP).normalize().multiplyScalar(s.size);
    y.crossVectors(normal, x).normalize().multiplyScalar(s.size);
    plane.makeBasis(x, y, normal).setPosition(centre);
    faces.put(plane, heat, seed, WOOD, 0.6, x, y, centre);
  }

  function draw() {
    faces.count = 0;
    if (furrows) furrows.count = 0;
    used.clear();
    for (let id = head; id;) {
      const s = records[id % HISTORY], age = clock - s.born;
      if (s.id !== id || age >= MAX_HEAT) break;
      id = s.prev;
      const batch = s.kind === EARTH ? furrows : faces;
      if (batch.count >= batch.limit || age < 0) continue;
      if (s.kind === BOX) {
        if (used.has(s.host)) continue;
        used.add(s.host);
      }
      const life = 8 + (s.id % 8) * 0.4;
      const heat = (1 - Math.min(1, age / life)) ** 1.7 * (0.66 + 0.34 * Math.exp(-age * 0.63));
      if (heat < 0.008) continue;
      frame(s, heat);
    }
    faces.upload();
    furrows?.upload();
  }

  return {
    beginCut, endCut, tree, ground,
    update(dt) {
      if (!head || clock >= expiry) return;
      clock = Math.min(expiry, clock + dt);
      draw();
    },
    memory() { return { head, clock }; },
    restore(o) {
      ({ head, clock } = o ?? { head: 0, clock: 0 });
      const last = records[head % HISTORY];
      expiry = last.id === head && head ? last.born + MAX_HEAT : clock;
      draw();
    },
    clear() { head = clock = expiry = 0; draw(); },
  };
}
