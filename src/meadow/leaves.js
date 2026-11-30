import * as THREE from 'three';

export function batchLeaves(source, air) {
  const { geometry: original, material, customDepthMaterial } = source;
  const { offset, tree, part, dabS, dabB } = original.attributes;
  const buckets = new Map(), batches = [], group = new THREE.Group();
  const n = original.instanceCount, mass = original.userData.mass;
  for (let i = 0; i < n; i++) {
    const size = tree.getX(i) ? 64 : 256;
    const key = `${size}:${Math.floor(offset.getX(i) / size)}:${Math.floor(offset.getZ(i) / size)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(i);
  }
  const p = new THREE.Vector3(), box = new THREE.Box3();
  for (const indices of buckets.values()) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(original.index);
    box.makeEmpty();
    let radius = 0, sway = 0;
    const parts = new Set();
    for (const i of indices) {
      box.expandByPoint(p.fromBufferAttribute(offset, i));
      radius = Math.max(radius, Math.hypot(dabS.getX(i), dabS.getY(i)));
      sway = Math.max(sway, Math.abs(dabB.getW(i)));
      if (part.getX(i)) parts.add(part.getX(i));
    }
    for (const [key, attr] of Object.entries(original.attributes)) {
      if (!attr.isInstancedBufferAttribute) { geometry.setAttribute(key, attr); continue; }
      const size = attr.itemSize, values = new Float32Array(indices.length * size);
      for (let i = 0; i < indices.length; i++) for (let k = 0; k < size; k++) values[i * size + k] = attr.array[indices[i] * size + k];
      geometry.setAttribute(key, new THREE.InstancedBufferAttribute(values, size));
    }
    const bound = box.getBoundingSphere(new THREE.Sphere());
    geometry.boundingSphere = bound.clone();
    geometry.instanceCount = indices.length;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.customDepthMaterial = customDepthMaterial;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    batches.push({ mesh, bound, radius, sway, ranks: Uint32Array.from(indices), parts: [...parts] });
  }
  const { data, tex, W } = air.parts;
  let partVersion = -1, grow = 1;
  return {
    group,
    less(share, size, shadow) {
      grow = Math.max(1, Math.abs(size));
      const keep = share >= 1 ? n : mass + Math.max(1, Math.round((n - mass) * share));
      for (const { mesh, ranks } of batches) {
        // 保留原有的全局抽样顺序，切换档位不会改变抽中的叶子。
        let lo = 0, hi = ranks.length;
        while (lo < hi) { const mid = (lo + hi) >>> 1; if (ranks[mid] < keep) lo = mid + 1; else hi = mid; }
        mesh.geometry.instanceCount = lo;
        mesh.visible = lo > 0;
        mesh.castShadow = shadow;
      }
    },
    prepare() {
      const U = air.uniforms;
      const padding = 0.36 * Math.abs(U.uWind.value.z) + 1.03 + 0.85 * Math.abs(U.uTwist.value.w) + 1.5 * Math.abs(U.uHole.value.w);
      for (const { mesh, bound, radius, sway, parts } of batches) {
        mesh.geometry.boundingSphere.radius = bound.radius + radius * grow + sway * padding;
        // 被法术搬动的树不再受静态包围球限制。
        if (partVersion !== tex.version) mesh.frustumCulled = !parts.some((id) => data[(W + id) * 4 + 3] >= 0.5);
      }
      partVersion = tex.version;
    },
  };
}
