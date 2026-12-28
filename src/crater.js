import * as T from 'three';
import Delaunator from 'delaunator';

const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;

// Sample a broken, elongated bowl and a displaced lip in the shot's frame.
function stamp(point, velocity, { radius, depth, stretch }) {
  const yaw = Math.atan2(velocity.x, velocity.z);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const offset = radius * (stretch - 1) * 0.28;
  const x = point.x + offset * s,
    z = point.z + offset * c;
  const rx = radius * 1.65 * Math.hypot(c, stretch * s);
  const rz = radius * 1.65 * Math.hypot(s, stretch * c);
  return {
    x,
    z,
    rx,
    rz,
    step: 2 ** Math.ceil(Math.log2(radius / 11)),
    apply(p) {
      const dx = p.x - x,
        dz = p.z - z;
      const u = (dx * c - dz * s) / radius,
        v = (dx * s + dz * c) / (radius * stretch);
      const length = Math.hypot(u, v);
      if (length >= 1.6) return;
      const angle = Math.atan2(v, u);
      const r = length * (1 + 0.044 * Math.sin(7 * angle) + 0.032 * Math.cos(13 * angle + radius));
      const rough = Math.sin(26 * u + 9 * v) * Math.cos(22 * v - u);
      const bowl = 1 - smooth(r, 0.05, 0.97);
      const rim = smooth(r, 0.71, 1) * (1 - smooth(r, 1, 1.38));
      // Repeated impacts compact the floor. A later cut erodes an existing rim.
      const cut =
        Math.max(depth, radius * 0.145) * (bowl * (1 + 0.08 * rough) - rim * (0.34 + 0.13 * rough + 0.07 * v));
      p.delta -= cut / (1 + Math.abs(p.delta) / Math.max(0.35, depth * 2));
      // Positive values expose dark subsoil. A negative band catches light
      // on loose spoil, unless a later strike cuts through that ridge.
      const floor = (0.72 + 0.26 * bowl + 0.06 * rough) * (1 - smooth(r, 0.67, 0.94));
      const spoil = rim * (0.81 + 0.18 * rough);
      if (floor > 0 || spoil > 0) p.scar = p.delta > 0 ? -spoil : Math.max(p.scar, floor);
    },
  };
}

// Original downrange triangles can span hundreds of metres. Retain untouched
// cells and triangulate only those intersected by a blast. Adjacent cells
// share the same dyadic sample coordinates, including along tile boundaries.
function refineCell(tile, i, hit) {
  const { position, sunMask, normal } = tile.source.attributes;
  const stride = tile.stride;
  const x0 = position.getX(i),
    x1 = position.getX(i + 1);
  const z0 = position.getZ(i),
    z1 = position.getZ(i + stride);
  if (x0 > hit.x + hit.rx || x1 < hit.x - hit.rx || z0 > hit.z + hit.rz || z1 < hit.z - hit.rz) return;
  let cell = tile.cells.get(i);
  if (!cell) {
    cell = { points: new Map(), stamps: [], x0, x1, z0, z1 };
    tile.cells.set(i, cell);
  }
  function add(x, z) {
    const key = x + ',' + z;
    if (cell.points.has(key)) return;
    const u = (x - x0) / (x1 - x0),
      v = (z - z0) / (z1 - z0);
    // Match the diagonal of PlaneGeometry, including at untouched boundaries.
    const a = Math.max(0, 1 - u - v),
      d = Math.max(0, u + v - 1);
    const mix = (attr, axis = 0) =>
      a * attr.getComponent(i, axis) +
      (u - d) * attr.getComponent(i + 1, axis) +
      (v - d) * attr.getComponent(i + stride, axis) +
      d * attr.getComponent(i + stride + 1, axis);
    const p = {
      x,
      z,
      base: mix(position, 1),
      sun: mix(sunMask),
      normal: [0, 1, 2].map((k) => mix(normal, k)),
      delta: 0,
      scar: 0,
    };
    for (const old of cell.stamps) old.apply(p);
    cell.points.set(key, p);
  }
  add(x0, z0);
  add(x0, z1);
  add(x1, z0);
  add(x1, z1);
  const step = hit.step;
  const loX = Math.floor(Math.max(x0, hit.x - hit.rx) / step),
    hiX = Math.ceil(Math.min(x1, hit.x + hit.rx) / step);
  const loZ = Math.floor(Math.max(z0, hit.z - hit.rz) / step),
    hiZ = Math.ceil(Math.min(z1, hit.z + hit.rz) / step);
  for (let a = loX; a <= hiX; a++)
    for (let b = loZ; b <= hiZ; b++) add(clamp(a * step, x0, x1), clamp(b * step, z0, z1));
  cell.stamps.push(hit);
  cell.vertices = Array.from(cell.points.values());
  for (const p of cell.vertices) hit.apply(p);
  cell.last = 0;
  const triangulation = Delaunator.from(
    cell.vertices,
    (p) => p.x,
    (p) => p.z,
  );
  cell.triangles = triangulation.triangles;
  cell.neighbors = triangulation.halfedges;
}

function rebuild(tile) {
  const { source, mesh, cells } = tile;
  const faces = [],
    positions = [],
    uv = [],
    light = [],
    marks = [];
  const index = source.index.array;
  for (let k = 0; k < index.length; k += 6) {
    const i = index[k];
    if (!cells.has(i)) faces.push(...index.subarray(k, k + 6));
  }
  mesh.geometry.index.array.set(faces);
  mesh.geometry.index.needsUpdate = true;
  mesh.geometry.setDrawRange(0, faces.length);
  for (const cell of cells.values()) {
    const offset = marks.length;
    for (const p of cell.vertices) {
      positions.push(p.x, p.base + p.delta, p.z);
      uv.push(p.x / 4, -p.z / 4);
      light.push(p.sun);
      marks.push(p.scar);
    }
    for (const j of cell.triangles) tile.indices.push(offset + j);
  }
  const geo = new T.BufferGeometry();
  for (const [key, data, size] of [
    ['position', positions, 3],
    ['uv', uv, 2],
    ['sunMask', light, 1],
    ['scar', marks, 1],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, size));
  geo.setIndex(tile.indices);
  tile.indices = [];
  geo.computeVertexNormals();
  let n = 0;
  for (const cell of cells.values())
    for (const p of cell.vertices) {
      if (!p.scar) geo.attributes.normal.setXYZ(n, ...p.normal);
      n++;
    }
  tile.patch.geometry.dispose();
  tile.patch.geometry = geo;
}

// Collide with the very same triangles that the renderer uses.
function sample(cell, x, z) {
  const { triangles: t, vertices: v } = cell;
  // Walk across adjacent triangles from the previous sample, so a moving
  // projectile need not search every crater in a coarse terrain cell.
  let j = cell.last;
  for (let steps = 0; steps < t.length; steps += 3) {
    const a = v[t[j]],
      b = v[t[j + 1]],
      c = v[t[j + 2]];
    const bx = b.x - a.x,
      bz = b.z - a.z,
      cx = c.x - a.x,
      cz = c.z - a.z;
    const det = bx * cz - bz * cx;
    const u = ((x - a.x) * cz - (z - a.z) * cx) / det;

    const w = ((z - a.z) * bx - (x - a.x) * bz) / det;
    const h = 1 - u - w;
    if (Math.min(u, w, h) >= -1e-7) {
      cell.last = j;
      return h * (a.base + a.delta) + u * (b.base + b.delta) + w * (c.base + c.delta);
    }
    const edge = cell.neighbors[j + (w < 0 ? 0 : h < 0 ? 1 : 2)];
    if (edge < 0) break;
    j = edge - (edge % 3);
  }
}

export function createCrater(land, baseHeight) {
  const tiles = land.children.map((mesh) => {
    const source = mesh.geometry;
    source.computeBoundingBox();
    return {
      mesh,
      source,
      bounds: source.boundingBox,
      stride: source.parameters.widthSegments + 1,
      cells: new Map(),
      indices: [],
    };
  });
  const modified = new Set();
  let count = 0;
  // Index crater footprints separately so foliage queries skip triangulation.
  const bins = new Map();
  function disturbed(x, z, radius = 0) {
    if (!count) return false;
    for (let i = Math.floor((x - radius) / 64); i <= Math.floor((x + radius) / 64); i++)
      for (let j = Math.floor((z - radius) / 64); j <= Math.floor((z + radius) / 64); j++) {
        const bucket = bins.get(i * 65536 + j);
        if (bucket?.some((h) => Math.abs(h.x - x) <= h.rx + radius && Math.abs(h.z - z) <= h.rz + radius))
          return true;
      }
    return false;
  }
  function height(x, z) {
    for (const tile of modified) {
      const { min, max } = tile.bounds;
      if (x < min.x || x > max.x || z < min.z || z > max.z) continue;
      for (const cell of tile.cells.values()) {
        if (x < cell.x0 || z < cell.z0 || x > cell.x1 || z > cell.z1) continue;
        return sample(cell, x, z) ?? baseHeight(x, z);
      }
    }
    return baseHeight(x, z);
  }
  function show(point, velocity, style) {
    const hit = stamp(point, velocity, style);
    count++;
    for (let i = Math.floor((hit.x - hit.rx) / 64); i <= Math.floor((hit.x + hit.rx) / 64); i++)
      for (let j = Math.floor((hit.z - hit.rz) / 64); j <= Math.floor((hit.z + hit.rz) / 64); j++) {
        const key = i * 65536 + j;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key).push(hit);
      }
    for (const tile of tiles) {
      const { min, max } = tile.bounds;
      if (hit.x + hit.rx < min.x || hit.x - hit.rx > max.x || hit.z + hit.rz < min.z || hit.z - hit.rz > max.z)
        continue;
      if (!modified.has(tile)) {
        tile.mesh.geometry = tile.source.clone();
        tile.patch = new T.Mesh(new T.BufferGeometry(), tile.mesh.material);
        tile.patch.receiveShadow = true;
        tile.mesh.add(tile.patch);
        modified.add(tile);
      }
      const { stride } = tile;
      for (let row = 0; row < stride - 1; row++)
        for (let col = 0; col < stride - 1; col++) refineCell(tile, row * stride + col, hit);
      rebuild(tile);
    }
  }
  function clear() {
    for (const tile of modified) {
      tile.mesh.remove(tile.patch);
      tile.patch.geometry.dispose();
      tile.patch = null;
      tile.mesh.geometry.dispose();
      tile.mesh.geometry = tile.source;
      tile.cells.clear();
    }
    bins.clear();
    count = 0;
    modified.clear();
  }
  return {
    height,
    disturbed,
    show,
    clear,
    get count() {
      return count;
    },
  };
}
