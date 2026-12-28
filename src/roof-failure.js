import * as T from 'three';

// Insert a hinge in every triangle that straddles the fold. The roof batches
// contain trim, vents and trusses too. Interpolate all attributes at the same
// point on the seam so paint, existing holes and their scorched rims survive.
function crease(mesh, distance) {
  const source = mesh.geometry;
  const attrs = Object.entries(source.attributes);
  const pos = source.attributes.position;
  const rows = [];
  const stride = attrs.reduce((sum, [, a]) => sum + a.itemSize, 0);
  const read = (i) => {
    const j = source.index ? source.index.getX(i) : i;
    const row = new Array(stride);
    let cursor = 0;
    for (const [, a] of attrs) {
      const start = j * a.itemSize;
      for (let k = 0; k < a.itemSize; k++) row[cursor++] = a.array[start + k];
    }
    return row;
  };
  const count = source.index?.count ?? pos.count;
  if (!source.boundingBox) source.computeBoundingBox();
  const { min, max } = source.boundingBox;
  const sides = [distance(min.x, min.z), distance(max.x, min.z), distance(min.x, max.z), distance(max.x, max.z)];
  if (!count || Math.min(...sides) >= 0 || Math.max(...sides) <= 0) return;
  const emit = (poly) => {
    for (let i = 2; i < poly.length; i++) rows.push(poly[0], poly[i - 1], poly[i]);
  };
  for (let i = 0; i < count; i += 3) {
    const tri = [read(i), read(i + 1), read(i + 2)];
    const d = tri.map((p) => distance(p[0], p[2]));
    if (Math.min(...d) >= 0 || Math.max(...d) <= 0) {
      emit(tri);
      continue;
    }
    const left = [],
      right = [];
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3;
      if (d[k] <= 0) left.push(tri[k]);
      if (d[k] >= 0) right.push(tri[k]);
      if (d[k] * d[j] < 0) {
        const t = d[k] / (d[k] - d[j]);
        const edge = tri[k].map((x, n) => x + t * (tri[j][n] - x));
        left.push(edge);
        right.push(edge);
      }
    }
    emit(left);
    emit(right);
  }
  if (rows.length === count) return;
  const geometry = new T.BufferGeometry();
  let offset = 0;
  for (const [name, attr] of attrs) {
    const size = attr.itemSize;
    const data = new Float32Array(rows.length * size);
    for (let j = 0; j < rows.length; j++) for (let k = 0; k < size; k++) data[j * size + k] = rows[j][offset + k];
    geometry.setAttribute(name, new T.BufferAttribute(data, size));
    offset += size;
  }
  mesh.geometry = geometry;
  source.dispose();
}

export function buckleRoof(section, kind, center, seed) {
  const slab = kind === 'bunker';
  const size = section.bounds.getSize(new T.Vector3());
  const theta = (size.x > size.z ? 0 : Math.PI / 2) + 0.44 * Math.sin(seed * 13.68 + 1);
  const nx = Math.cos(theta),
    nz = Math.sin(theta);
  const halfSpan = Math.max(0.1, (size.x * Math.abs(nx) + size.z * Math.abs(nz)) / 2);
  const offset = halfSpan * 0.18 * Math.sin(seed * 4.6);
  const distance = (x, z) => nx * (x - center.x) + nz * (z - center.z) - offset;
  const angle = (slab ? 0.28 : kind === 'hangar' ? 0.72 : 0.57) * (0.9 + 0.18 * Math.cos(seed));
  const depth = Math.min(halfSpan, 3.4) * 0.74;

  // Apply only the change in hinge angle. Another hit can replace a panel's
  // geometry mid-fall, so never write back a cached copy of the intact sheet.
  let previous = 0;
  return (t) => {
    const next = angle * T.MathUtils.smoothstep(t, slab ? 0.52 : 0.02, 0.98);
    if (next === previous) return;
    // Bays start folding in sequence. Delay subdivision until each one moves.
    if (previous === 0) for (const mesh of section.meshes) crease(mesh, distance);
    const cosine = Math.cos(previous);
    const shift = Math.cos(next) / cosine - 1;
    const rise = Math.sin(next) - Math.sin(previous);
    for (const mesh of section.meshes) {
      const geo = mesh.geometry;
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i);
        const d = distance(x, z);
        const span = Math.abs(d) / cosine;
        p.setXYZ(i, x + nx * d * shift, p.getY(i) + (span - depth) * rise, z + nz * d * shift);
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.boundingBox.getBoundingSphere((geo.boundingSphere ??= new T.Sphere()));
    }
    previous = next;
  };
}
