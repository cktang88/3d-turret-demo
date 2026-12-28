import * as T from 'three';

// Keep a single draw call per wall. A breach may replace its triangles during
// the fall, so apply incremental rigid transforms by block ID, never by offset.
export function crumbleWall(mesh, tower, stump, noise) {
  // Bake a previous partial lean before switching to independent motion.
  mesh.updateMatrix();
  mesh.geometry.applyMatrix4(mesh.matrix);
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.updateMatrix();
  const { block, position } = mesh.geometry.attributes;
  const pieces = new Map();
  const v = new T.Vector3();
  for (let i = 0; i < block.count; i++) {
    const id = block.getX(i);
    if (!pieces.has(id)) pieces.set(id, { bounds: new T.Box3() });
    pieces.get(id).bounds.expandByPoint(v.fromBufferAttribute(position, i));
  }
  for (const [id, p] of pieces) {
    const c = p.bounds.getCenter(new T.Vector3());
    // A broken stair-step of concrete remains attached to the lower shaft.
    const edge = stump + 1.3 + 0.65 * Math.sin(c.x * 1.8 + c.z * 1.21) + 0.49 * Math.sin(c.z * 4.3 - c.x * 3.9);
    if (tower && c.y < edge) continue;
    const spread = (0.4 + noise(id + 83) * 0.6) * (tower ? 6 : 4.7);
    const a = noise(id + 1) * Math.PI * 2;
    const x = c.x + Math.cos(a) * spread,
      z = c.z + Math.sin(a) * spread;
    const pad = tower
      ? Math.max(Math.abs(x), Math.abs(z)) < 4.1
        ? 0.84
        : 0
      : Math.abs(x) < 15 && z > -9.5 && z < 11.4
        ? 1.04
        : 0;
    p.center = c;
    p.delay = noise(id + 9) * 0.21;
    p.end = new T.Vector3(x, pad + 0.15 + (1 - spread / (tower ? 6 : 4.7)) * noise(id + 7) * 1.95, z);
    p.spin = new T.Euler(noise(id + 2) * 4, noise(id + 3) * 5, noise(id + 4) * 3);
    p.previous = new T.Matrix4();
    p.delta = new T.Matrix4();
  }
  const offset = new T.Vector3(),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    e = new T.Euler();
  return (t) => {
    for (const p of pieces.values()) {
      if (!p.center) continue;
      const u = T.MathUtils.clamp((t - p.delay) / (1 - p.delay), 0, 1);
      q.setFromEuler(e.set(p.spin.x * u, p.spin.y * u, p.spin.z * u));
      v.copy(p.center).lerp(p.end, u);
      v.y = T.MathUtils.lerp(p.center.y, p.end.y, u * u);
      m.makeRotationFromQuaternion(q).setPosition(v.sub(offset.copy(p.center).applyQuaternion(q)));
      p.delta.multiplyMatrices(m, p.previous.invert());
      p.previous.copy(m);
    }
    const g = mesh.geometry,
      { position, normal, block } = g.attributes;
    for (let j = 0; j < block.count; j++) {
      const delta = pieces.get(block.getX(j))?.delta;
      if (!delta) continue;
      v.fromBufferAttribute(position, j).applyMatrix4(delta);
      position.setXYZ(j, v.x, v.y, v.z);
      v.fromBufferAttribute(normal, j).transformDirection(delta);
      normal.setXYZ(j, v.x, v.y, v.z);
    }
    position.needsUpdate = normal.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  };
}
