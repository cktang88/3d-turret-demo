import { soilAt } from './soil.js';
import * as T from 'three';
import Delaunator from 'delaunator';

const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;

// Each stamp has its own angular fracture pattern. Use the same pattern for
// the broken lip, projected sunlight and the placement of displaced stones.
function stamp(point, velocity, { radius, depth, stretch }, sequence) {
  const yaw = Math.atan2(velocity.x, velocity.z);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const offset = radius * (stretch - 1) * 0.28;
  const x = point.x + offset * s,
    z = point.z + offset * c;
  const rx = radius * 1.85 * Math.hypot(c, stretch * s);
  const rz = radius * 1.85 * Math.hypot(s, stretch * c);
  const seed = Math.floor(x * 239 + z * 979 + sequence * 1297);
  const phase = seed * 0.126;
  const cutDepth = Math.max(depth, radius * 0.235);
  const edge = (a) =>
    1 +
    0.084 * Math.sin(3 * a + phase) +
    0.053 * Math.sin(5 * a - 2 * phase) +
    0.044 * Math.cos(9 * a + phase * 3) +
    0.027 * Math.sin(17 * a + phase);
  const ridge = (a) =>
    smooth(
      0.52 * Math.sin(3 * a + phase) +
        0.32 * Math.cos(8 * a - phase) +
        0.28 * Math.cos(a - 1.5) +
        0.21 * Math.sin(a * 15 + phase),
      -0.52,
      0.66,
    );

  // Sample the relief along the local sun direction to shadow the floor.
  // This works far outside the shadow camera near the turret.
  const sunU = c + 0.21 * s,
    sunV = (s - 0.21 * c) / stretch;
  function relief(u, v, point) {
    const length = Math.hypot(u, v);
    if (length >= 1.8) return 0;
    const angle = Math.atan2(v, u);
    const r = length / edge(angle);
    const grain = Math.sin(23 * u + 9 * v + phase) * Math.cos(29 * v - 13 * u - phase);
    const ridges = ridge(angle);
    const fracture = Math.cos(angle * 12 + phase + Math.sin(8 * v)) * Math.sin(37 * length + phase);
    const bowl = 1 - smooth(r, 0.17, 0.94);
    const wall = smooth(r, 0.18, 0.64) * (1 - smooth(r, 0.64, 1.02));
    const lip = smooth(r, 0.68, 0.96) * (1 - smooth(r, 0.96, 1.29 + 0.18 * ridges));
    const rough = 0.045 * grain + 0.055 * fracture;
    const clump = lip * (0.056 + ridges * (0.34 + 0.08 * grain + 0.105 * fracture));
    const floor = bowl * (1 + 0.044 * grain) + wall * rough;
    if (point) {
      const scar = Math.max(0, floor * 0.63 + wall * 0.45 + 0.09 * grain * bowl);
      point.scar = point.delta > 0 ? -Math.min(0.95, clump * 1.65) : Math.max(point.scar, scar);
    }
    return (clump - floor) * cutDepth;
  }
  return {
    x,
    z,
    rx,
    rz,
    radius,
    stretch,
    c,
    s,
    seed,
    bed: soilAt(x, z, depth),
    edge,
    ridge,
    step: 2 ** Math.ceil(Math.log2(radius / 16)),
    apply(p) {
      const dx = p.x - x,
        dz = p.z - z;
      const u = (dx * c - dz * s) / radius,
        v = (dx * s + dz * c) / (radius * stretch);
      const delta = relief(u, v);
      if (!delta) return;
      // Old depressions compact. A fresh strike can also remove an older lip.
      p.delta += delta / (1 + Math.abs(p.delta) / Math.max(0.35, cutDepth * 2));
      relief(u, v, p);
      let obstruction = 0;
      for (let step = 0.095; step < 2.5; step *= 1.55) {
        const height = relief(u + sunU * step, v + sunV * step);
        obstruction = Math.max(obstruction, height - delta - 0.3 * step * radius);
      }
      p.shade = 1 - 0.78 * smooth(obstruction, 0.015 * radius, 0.13 * radius);
    },
  };
}

// The small fragments are decorative. Contacts and ray queries use only
// the excavated surface, including where later hits overlap the first cut.
function scatter(hit, height, land) {
  let state = hit.seed | 0;
  const random = () => ((state = (Math.imul(1664525, state) + 1013904223) | 0) >>> 0) / 4294967296;
  const rock = new T.IcosahedronGeometry(1, 0);
  const pos = rock.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const f = 1 + 0.22 * Math.sin(15 * x + 8 * y + 12 * z);
    pos.setXYZ(i, x * f, y * f, z * f);
  }
  rock.computeVertexNormals();
  const pieces = [];
  for (let i = 0; i < 24; i++) {
    const angle = random() * Math.PI * 2;
    const ridge = hit.ridge(angle);
    if (ridge < 0.19 && random() < 0.8) continue;
    const start = 0.89 + random() * 0.4;
    const count = 4 + Math.floor(ridge * 10);
    for (let j = 0; j < count; j++) {
      const a = angle + (random() - 0.5) * 0.4;
      const r = hit.edge(a) * (start + random() ** 3 * 0.86 - 0.09);
      const u = Math.cos(a) * r * hit.radius,
        v = Math.sin(a) * r * hit.radius * hit.stretch;
      const x = hit.x + u * hit.c + v * hit.s,
        z = hit.z - u * hit.s + v * hit.c;
      const size = (hit.radius * (0.009 + (0.022 + 0.055 * ridge) * random() ** 3)) / Math.max(1, r);
      pieces.push({ x, z, size, rot: random() * 6.28, h: 0.42 + 0.56 * random(), tone: 0.36 + 0.6 * random() });
    }
  }
  const stones = new T.InstancedMesh(
    rock,
    new T.MeshStandardMaterial({ color: 0xb08b68, roughness: 1 }),
    pieces.length,
  );
  stones.receiveShadow = true;
  const disk = new T.CircleGeometry(1, 7).rotateX(-Math.PI / 2);
  const shadow = new T.InstancedMesh(
    disk,
    new T.MeshBasicMaterial({ color: 0x301e15, transparent: true, opacity: 0.44, depthWrite: false }),
    pieces.length,
  );
  const obj = new T.Object3D();
  const tint = new T.Color();
  for (const mesh of [stones, shadow]) {
    mesh.raycast = () => {};
    land.add(mesh);
  }
  function settle() {
    for (let i = 0; i < pieces.length; i++) {
      const { x, z, size, rot, h, tone } = pieces[i];
      const y = height(x, z);
      obj.position.set(x, y - size * h * 0.14, z);
      obj.rotation.set(h, rot, rot * 0.3);
      obj.scale.set(size * 1.28, size * h, size * 0.84);
      obj.updateMatrix();
      stones.setMatrixAt(i, obj.matrix);
      stones.setColorAt(
        i,
        tint
          .set(i % 7 < hit.bed.carbonate * 3 ? hit.bed.chalk : i % 3 ? hit.bed.gravel : hit.bed.loam)
          .multiplyScalar(tone),
      );
      const riseX = height(x + size, z) - height(x - size, z);
      const riseZ = height(x, z + size) - height(x, z - size);
      obj.position.set(x - 0.48 * size, y + 0.012 * size + 0.001, z);
      obj.rotation.set(Math.atan2(-riseZ, 2 * size), 0, Math.atan2(riseX, 2 * size));
      obj.scale.set(size * 1.66, 1, size * 1.08);
      obj.updateMatrix();
      shadow.setMatrixAt(i, obj.matrix);
    }
    for (const mesh of [stones, shadow]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  settle();
  return {
    hit,
    settle,
    dispose() {
      for (const mesh of [stones, shadow]) {
        land.remove(mesh);
        mesh.dispose();
        mesh.material.dispose();
        mesh.geometry.dispose();
      }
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
      shade: 1,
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
      light.push(p.sun * p.shade);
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
      if (!p.delta) geo.attributes.normal.setXYZ(n, ...p.normal);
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
  const scatterings = [];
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
    const hit = stamp(point, velocity, style, count);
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
    for (const prior of scatterings) {
      const area = prior.hit;
      if (Math.abs(hit.x - area.x) < hit.rx + area.rx && Math.abs(hit.z - area.z) < hit.rz + area.rz)
        prior.settle();
    }
    scatterings.push(scatter(hit, height, land));
  }
  function clear() {
    for (const prior of scatterings) prior.dispose();
    scatterings.length = 0;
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
