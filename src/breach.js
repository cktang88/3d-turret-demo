import * as T from 'three';

// Subtract a tapered convex volume from the triangles themselves. Splitting
// both halves at the same vertex keeps UVs, normals and paint continuous.
function split(poly, planes, emit) {
  for (const plane of planes) {
    const outside = [],
      inside = [];
    let a = poly.at(-1),
      da = distance(plane, a);
    for (const b of poly) {
      const db = distance(plane, b);
      if (da > 0 !== db > 0) {
        const t = da / (da - db),
          p = a.map((v, i) => v + (b[i] - v) * t);
        outside.push(p);
        inside.push(p);
      }
      (db > 0 ? outside : inside).push(b);
      a = b;
      da = db;
    }
    if (outside.length >= 3) emit(outside);
    if (inside.length < 3) return [];
    poly = inside;
  }
  return poly;
}
function distance([x, y, z, d], v) {
  return x * v[0] + y * v[1] + z * v[2] + d;
}
function clipMesh(mesh, entry, axis, length, radius, through, seed, dent) {
  const source = mesh.geometry;
  const inv = mesh.matrixWorld.clone().invert();
  const start = entry.clone().applyMatrix4(inv);
  const dir = axis.clone().transformDirection(inv);
  const side = new T.Vector3(Math.abs(dir.y) < 0.95 ? 0 : 1, Math.abs(dir.y) < 0.95 ? 1 : 0, 0)
    .cross(dir)
    .normalize();
  if (!source.boundingBox) source.computeBoundingBox();
  if (source.boundingBox.isEmpty()) return;
  const plane = (n, d) => [n.x, n.y, n.z, -n.dot(start) - d];
  const planes = [plane(dir, length), plane(dir.clone().negate(), radius * 0.65)];
  const rim = [];
  for (let i = 0; i < 13; i++) {
    const n = side.clone().applyAxisAngle(dir, (i * Math.PI * 2) / 13);
    const r = radius * (0.96 + 0.12 * Math.sin(seed + 5 * i) + 0.087 * Math.cos(2 * i));
    if (through) n.addScaledVector(dir, (-r * 0.48) / length);
    planes.push(plane(n, r));
    rim.push(plane(n, r * 1.38));
  }
  const outer = [...planes.slice(0, 2), ...rim];
  const { min, max } = source.boundingBox;
  if (
    outer.some(
      ([x, y, z, d]) => x * (x > 0 ? min : max).x + y * (y > 0 ? min : max).y + z * (z > 0 ? min : max).z + d > 0,
    )
  )
    return;
  const { position, normal, uv, color } = source.attributes;
  const data = { position: [], normal: [], uv: [], color: [] };
  const read = (j) => {
    const i = source.index ? source.index.getX(j) : j;
    return [
      position.getX(i),
      position.getY(i),
      position.getZ(i),
      normal.getX(i),
      normal.getY(i),
      normal.getZ(i),
      uv?.getX(i) ?? 0,
      uv?.getY(i) ?? 0,
      color?.getX(i) ?? 1,
      color?.getY(i) ?? 1,
      color?.getZ(i) ?? 1,
    ];
  };
  function vertex(p, tone) {
    data.position.push(...p.slice(0, 3));
    data.normal.push(...p.slice(3, 6));
    data.uv.push(p[6], p[7]);
    data.color.push(p[8] * tone, p[9] * tone, p[10] * tone);
  }
  function face(poly, tone = 1) {
    for (let j = 2; j < poly.length; j++) {
      vertex(poly[0], tone);
      vertex(poly[j - 1], tone);
      vertex(poly[j], tone);
    }
  }
  let changed = false;
  const count = source.index?.count ?? position.count;
  for (let i = 0; i < count; i += 3) {
    const tri = [read(i), read(i + 1), read(i + 2)];
    if (outer.some((p) => tri.every((v) => distance(p, v) > 0))) {
      face(tri);
      continue;
    }
    const scraps=[];
    const ring = split(tri, outer, poly=>scraps.push(poly));
    if (!ring.length){ face(tri); continue; }
    for(const poly of scraps)face(poly);
    changed = true;
    const hole = split(ring, planes, (p) => face(p, 0.23 + 0.21 * Math.abs(Math.sin(p[0][0] * 13 + p[0][1] * 9))));
      const inset = (v) => {
        const q = v.slice(),
          depth = Math.min(0.24, radius * 0.32) * (0.75 + 0.25 * Math.sin(v[0] * 29 + v[1] * 31));
        for (let j = 0; j < 3; j++) q[j] -= depth * v[j + 3];
        return q;
      };
    if(dent)face(hole.map(inset),.1);
    // Turn the cut edge inward to reveal thickness. Leave the centre open.
    for (let k = 0; k < hole.length; k++) {
      const a = hole[k],
        b = hole[(k + 1) % hole.length];
      if (!planes.slice(2).some((p) => Math.abs(distance(p, a)) + Math.abs(distance(p, b)) < 1e-5)) continue;
      face([a, b, inset(b), inset(a)], 0.57);
    }
  }
  if (!changed) return;
  const result = new T.BufferGeometry();
  for (const [name, values] of Object.entries(data))
    result.setAttribute(name, new T.Float32BufferAttribute(values, name === 'uv' ? 2 : 3));
  result.computeBoundingBox();
  result.computeBoundingSphere();
  mesh.geometry = result;
  source.dispose();
  if (!mesh.material.vertexColors || mesh.material.side !== T.DoubleSide) {
    const m = mesh.material;
    mesh.material = Object.assign(m.clone(), {
      vertexColors: true,
      side: T.DoubleSide,
      onBeforeCompile: m.onBeforeCompile,
      customProgramCacheKey: m.customProgramCacheKey,
    });
  }
}

// Read the far surface before removing it, so exit dust starts at the wall.
// The length and flare are visual parameters for these fictional targets.
export function breach(target, entry, velocity, radius, through, dent=false) {
  const axis = velocity.clone().normalize();
  const reach = target.bounds.getSize(new T.Vector3()).length() + 1;
  const length = through ? reach : Math.min(reach, radius * 1.4);
  const ray = new T.Raycaster(
    entry.clone().addScaledVector(axis, length),
    axis.clone().negate(),
    0,
    length - 0.001,
  );
  const exit = through ? ray.intersectObject(target.group, true)[0]?.point : null;
  const seed = entry.x * 17 + entry.y * 41;
  target.group.traverse((mesh) => {
    if (mesh.isMesh && !mesh.isInstancedMesh)
      clipMesh(
        mesh,
        entry,
        axis,
        exit ? length - ray.ray.origin.distanceTo(exit) + radius : length,
        radius,
        through,
        seed,dent,
      );
  });
  return exit ?? null;
}
