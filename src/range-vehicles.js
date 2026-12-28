import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finish, panelUV } from './surfaces.js';

// Fictional hulks on the range. The nose points toward -X and the broadside
// faces +Z. Both use closed solid hulls, including behind the road wheels.
export function vehicle(kind) {
  const tank = kind === 'tank';
  const group = new T.Group();
  group.name = tank ? 'Tracked range hulk' : 'Carrier range hulk';
  const paint = finish(tank ? '#777453' : '#a78c63');
  const spare = finish(tank ? '#928768' : '#736e55');
  const soot = finish('#393833', 0.51, 0.89);
  const rust = finish('#965431', 0.55, 0.92);
  const metal = finish('#918374', 0.72, 0.57);
  const rubber = finish('#292826', 0.51, 0.95);
  // Geometry starts in common vehicle coordinates. Each assembly can be
  // reparented independently while preserving the position of every fitting.
  const stencil = finish('#cbbda0');
  const lens = finish('#253c42', 0.63, 0.46);
  const batches = new Map();
  const finishes = {
    steel: finish('#ffffff', 0.61, 0.68),
    coating: finish('#ffffff'),
  };
  for (const material of Object.values(finishes)) material.vertexColors = true;
  function part(parent, role) {
    const node = new T.Group();
    node.name = role;
    parent.add(node);
    batches.set(node, new Map());
    return node;
  }
  const hull = part(group, 'hull');
  const turret = part(hull, 'turret');
  let current = hull;
  const cube = new T.BoxGeometry().toNonIndexed();
  const cylinders = new Map();
  const matrix = new T.Matrix4(),
    angles = new T.Euler();
  const half = Math.PI / 2;
  function add(mat, geo) {
    const parts = batches.get(current);
    const surface = finishes[mat.userData.finish];
    if (!parts.has(surface)) parts.set(surface, []);
    const pos = geo.attributes.position;
    const rgb = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const tone = 0.83 + 0.13 * Math.sin(x * 11 + z * 3) + 0.11 * Math.cos(x * 6 - y * 8 + z * 5);
      rgb.setXYZ(i, mat.color.r * tone, mat.color.g * tone, mat.color.b * tone);
    }
    geo.setAttribute('color', rgb);
    parts.get(surface).push(geo);
  }
  function place(mat, source, x, y, z, w, h, d, ax, ay, az) {
    matrix.makeRotationFromEuler(angles.set(ax, ay, az));
    matrix.scale({ x: w, y: h, z: d });
    matrix.setPosition(x, y, z);
    add(mat, source.clone().applyMatrix4(matrix));
  }
  function box(mat, x, y, z, w, h, d, ax = 0, ay = 0, az = 0) {
    place(mat, cube, x, y, z, w, h, d, ax, ay, az);
  }
  function cover(mat, x, y, z, w, h, d, ax = 0, az = 0) {
    const source = new RoundedBoxGeometry(w, h, d, 1, 0.028);
    place(mat, source, x, y, z, 1, 1, 1, ax, 0, az);
    source.dispose();
  }
  function handles(x, y, z, s) {
    for (const u of [-1, 1]) box(soot, x + u * 0.147, y, z, 0.029, 0.033, 0.095);
    box(metal, x, y, z + s * 0.048, 0.321, 0.029, 0.024);
  }
  function disc(mat, x, y, z, r, h, n = 16, ax = 0, az = 0) {
    if (!cylinders.has(n)) cylinders.set(n, new T.CylinderGeometry(1, 1, 1, n).toNonIndexed());
    place(mat, cylinders.get(n), x, y, z, r, h, r, ax, 0, az);
  }
  // Rows describe horizontal slices with a clipped nose and rear corners.
  function shell(mat, rows) {
    const rings = rows.map(([y, f, b, w, c]) => [
      [f + c, y, -w],
      [b - c, y, -w],
      [b, y, -w + c],
      [b, y, w - c],
      [b - c, y, w],
      [f + c, y, w],
      [f, y, w - c],
      [f, y, -w + c],
    ]);
    const p = [];
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) % 8;
      for (let j = 1; j < rings.length; j++) {
        const a = rings[j - 1],
          b = rings[j];
        p.push(...a[i], ...b[i], ...b[k], ...a[i], ...b[k], ...a[k]);
      }
      const a = rings[0],
        b = rings.at(-1);
      p.push(0, a[i][1], 0, ...a[i], ...a[k], 0, b[i][1], 0, ...b[k], ...b[i]);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
    geo.computeVertexNormals();
    add(mat, geo);
  }
  function wheel(s, x, y, r, z, thickness, old) {
    current = part(hull, 'wheel');
    const outer = z + thickness / 2;
    const hub = old ? rust : paint;
    disc(rubber, x, y, s * z, r, thickness, 28, half);
    disc(soot, x, y, s * outer, r * 0.807, 0.033, 24, half);
    disc(hub, x, y, s * (outer + 0.028), r * 0.687, 0.069, 22, half);
    disc(soot, x, y, s * (outer + 0.069), r * 0.413, 0.028, 18, half);
    disc(old ? metal : spare, x, y, s * (outer + 0.107), r * 0.25, 0.094, 12, half);
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      disc(
        metal,
        x + r * 0.523 * Math.sin(a),
        y + r * 0.523 * Math.cos(a),
        s * (outer + 0.078),
        0.023,
        0.035,
        6,
        half,
      );
    }
    if (!tank) {
      for (let j = 0; j < 26; j++) {
        const a = (j * Math.PI) / 13;
        box(soot, x + r * Math.cos(a), y + r * Math.sin(a), s * z, 0.049, 0.085, thickness + 0.026, 0, 0, a);
      }
    }
    current = hull;
  }
  function tracks(s) {
    for (let i = -3; i <= 3; i++) wheel(s, i * 0.846, 0.506, 0.411, 1.395, 0.49, i === 2);
    for (const dir of [-1, 1]) wheel(s, dir * 3.235, 0.774, 0.361, 1.395, 0.489, true);
    // Each link follows a closed local path round the front and rear idlers.
    const route = [
      [-2.64, 0.05],
      [2.64, 0.05],
      [3.42, 0.403],
      [3.651, 0.72],
      [3.592, 0.981],
      [3.363, 1.159],
      [-3.363, 1.159],
      [-3.592, 0.981],
      [-3.651, 0.72],
      [-3.42, 0.403],
    ];
    const track = part(hull, 'track');
    route.forEach(([x, y], i) => {
      current = i === 0 ? hull : track;
      const [x1, y1] = route[(i + 1) % route.length];
      const dx = x1 - x,
        dy = y1 - y,
        len = Math.hypot(dx, dy),
        a = Math.atan2(dy, dx);
      const steps = Math.ceil(len / 0.201);
      box(soot, x + dx * 0.5, y + dy * 0.5, s * 1.393, len, 0.071, 0.61, 0, 0, a);
      for (let j = 0; j < steps; j++) {
        const u = (j + 0.5) / steps;
        box(
          (j + i) % 5 === 0 ? rust : metal,
          x + dx * u,
          y + dy * u,
          s * 1.393,
          (len / steps) * 0.764,
          0.1,
          0.686,
          0,
          0,
          a,
        );
      }
    });
    current = hull;
    box(soot, 0, 1.311, s * 1.485, 7.4, 0.145, 0.672);
    for (let j = 0; j < 8; j++) {
      const x = -3.113 + j * 0.888;
      if (j === 6 && s > 0) continue;
      current = part(hull, 'panel');
      const dropped = j === 5 && s > 0;
      cover(
        j === 2 ? spare : paint,
        x,
        dropped ? 1.012 : 1.15,
        s * 1.779,
        0.859,
        0.528,
        0.13,
        0,
        dropped ? -0.176 : 0,
      );
      if (j !== 5) {
        handles(x, 1.244, s * 1.877, s);
        for (const u of [-1, 1])
          box(j === 1 ? stencil : spare, x + u * 0.255, 1.092, s * 1.851, 0.026, 0.295, 0.015);
      }
      box(soot, x, 1.384, s * 1.848, 0.769, 0.068, 0.029);
      for (const u of [-1, 1]) disc(metal, x + u * 0.297, 1.382, s * 1.873, 0.033, 0.034, 6, half);
    }
  }

  if (tank) {
    shell(soot, [
      [0.335, -3.103, 3.21, 1.04, 0.2],
      [1.18, -3.86, 3.65, 1.173, 0.22],
      [1.52, -3.177, 3.628, 1.186, 0.2],
    ]);
    shell(paint, [
      [1.23, -3.865, 3.716, 1.622, 0.273],
      [1.41, -3.76, 3.734, 1.748, 0.29],
      [1.685, -2.324, 3.558, 1.539, 0.26],
    ]);
    disc(soot, 0, 1.713, 0, 1.39, 0.138, 44);
    current = turret;
    shell(spare, [
      [1.76, -1.62, 2.134, 1.221, 0.31],
      [2.065, -2.086, 2.391, 1.557, 0.568],
      [2.207, -2.078, 2.345, 1.535, 0.55],
      [2.619, -1.122, 2.018, 1.232, 0.35],
    ]);
    for (const s of [-1, 1]) {
      tracks(s);
      current = hull;
      box(soot, -3.362, 1.499, 1.228 * s, 0.356, 0.142, 0.453, 0, 0, 0.192);
      box(spare, -3.364, 1.583, 1.228 * s, 0.403, 0.045, 0.491, 0, 0, 0.192);
      for (const u of [-1, 1])
        disc(u === s ? rust : metal, -3.539, 1.454, 1.228 * s + u * 0.102, 0.077, 0.052, 12, 0, half);
      for (let j = 0; j < 6; j++) {
        box(soot, 2.662 + j * 0.148, 1.681, s * 1.004, 0.051, 0.059, 0.462);
        disc(spare, -3.306 + j * 0.175, 1.517 + j * 0.033, s * 0.883, 0.034, 0.047, 6);
      }
      current = turret;
      box(soot, -0.973, 2.658, s * 0.368, 0.249, 0.122, 0.326);
      box(spare, -0.942, 2.739, s * 0.368, 0.361, 0.051, 0.381);
      for (let i = 0; i < 4; i++) {
        current = part(turret, 'panel');
        const x = -1.177 + i * 0.838;
        for (const u of [-1, 1]) {
          disc(metal, x + u * 0.277, 2.218, s * 1.596, 0.033, 0.041, 6, half);
          if (i === 1) box(stencil, x + u * 0.09, 2.319, s * 1.55, 0.045, 0.233, 0.012, -s * 0.49);
        }
        cover(i === 2 ? rust : paint, x, 2.308, s * 1.463, 0.784, 0.429, 0.156, -s * 0.49);
        box(soot, x, 2.487, s * 1.409, 0.581, 0.051, 0.056);
        box(metal, x, 2.504, s * 1.43, 0.271, 0.042, 0.058);
      }
      current = turret;
      box(soot, 1.346, 2.346, s * 1.607, 1.492, 0.047, 0.062);
      for (let j = 0; j < 3; j++) box(metal, 0.657 + j * 0.672, 2.204, s * 1.594, 0.049, 0.321, 0.067);
      box(soot, 2.202, 2.168, s * 0.633, 0.415, 0.49, 1.144);
      box(paint, 2.34, 2.207, s * 0.633, 0.26, 0.453, 1.041);
      box(rust, 2.485, 2.191, s * 0.633, 0.036, 0.086, 1.056);
    }
    current = part(turret, 'gun');
    box(soot, -1.964, 2.16, 0, 0.645, 0.665, 0.846);
    for (const [x, r, w, m] of [
      [-3.984, 0.124, 3.754, soot],
      [-2.687, 0.202, 0.888, paint],
      [-4.242, 0.181, 0.639, spare],
      [-5.777, 0.16, 0.216, metal],
      [-5.89, 0.113, 0.031, rubber],
    ])
      disc(m, x, 2.152, 0, r, w, 24, 0, half);
  } else {
    shell(soot, [
      [0.437, -2.998, 3.511, 0.845, 0.192],
      [1.199, -3.805, 3.676, 1.103, 0.243],
      [1.541, -3.332, 3.772, 1.21, 0.16],
    ]);
    shell(paint, [
      [1.212, -3.915, 3.683, 1.282, 0.242],
      [1.485, -3.741, 3.759, 1.511, 0.194],
      [2.341, -2.041, 3.621, 1.251, 0.279],
    ]);
    for (const s of [-1, 1]) {
      box(soot, -3.538, 1.648, s * 0.972, 0.248, 0.194, 0.374, 0, 0, 0.459);
      disc(s > 0 ? metal : rust, -3.644, 1.628, s * 0.972, 0.112, 0.063, 14, 0, half);
      box(spare, -3.601, 1.757, s * 0.972, 0.318, 0.055, 0.434, 0, 0, 0.246);
      for (let j = 0; j < 5; j++) {
        box(soot, -3.562 + 0.088 * j, 1.608 + 0.044 * j, s * 0.542, 0.041, 0.039, 0.333, 0, 0, 0.46);
      }
      for (const x of [-2.719, -1.18, 0.859, 2.532]) {
        wheel(s, x, 0.61614, 0.591, 1.294, 0.492, x === 0.859);
        box(soot, x, 1.274, s * 1.383, 1.455, 0.081, 0.541);
        for (const u of [-1, 1])
          box(spare, x + u * 0.716, 1.091, s * 1.396, 0.082, 0.407, 0.432, 0, 0, u * 0.34);
      }
      for (let j = 0; j < 6; j++) {
        current = part(hull, 'panel');
        const x = -1.816 + j * 0.888;
        handles(x, 1.684, s * 1.586, s);
        box(lens, x, 2.019, s * 1.504, 0.364, 0.092, 0.012, -s * 0.28);
        if (j === 2)
          for (const u of [-1, 1])
            box(stencil, x + u * 0.071, 1.824, s * 1.52, 0.043, 0.194, 0.012, -s * 0.28);
        cover(j === 4 ? spare : paint, x, 1.887, s * 1.434, 0.833, 0.696, 0.118, -s * 0.284);
        box(soot, x, 2.022, s * 1.482, 0.418, 0.142, 0.031, -s * 0.28);
        box(metal, x, 2.134, s * 1.469, 0.504, 0.043, 0.098);
        for (const d of [-1, 1]) disc(soot, x + d * 0.322, 1.776, s * 1.532, 0.044, 0.058, 8, half);
      }
      current = hull;
      box(soot, -2.486, 2.135, s * 0.71, 0.59, 0.037, 0.831, 0, 0, 0.456);
      box(spare, -2.508, 2.196, s * 0.71, 0.473, 0.047, 0.805, 0, 0, 0.463);
      box(rust, 1.457, 2.403, s * 1.199, 3.466, 0.052, 0.041);
      for (let j = 0; j < 5; j++) box(soot, -0.178 + 0.817 * j, 2.315, s * 1.208, 0.063, 0.23, 0.08);
    }
    box(soot, 3.732, 1.53, 0, 0.157, 1.288, 1.894);
    box(spare, 3.821, 1.55, 0, 0.059, 1.178, 1.735);
    for (const u of [-1, 1]) box(rust, 3.865, 1.547, u * 0.704, 0.055, 1.025, 0.058);
    current = turret;
    disc(soot, -0.804, 2.423, 0, 0.453, 0.189, 24);
    cover(spare, -0.86, 2.699, 0, 0.702, 0.468, 0.628);
    box(soot, -1.232, 2.736, 0, 0.108, 0.255, 0.445);
  }
  current = tank ? turret : hull;
  const roof = tank ? 2.619 : 2.341;
  disc(soot, 0.508, roof + 0.041, 0.471, 0.443, 0.108, 32);
  disc(rubber, 0.508, roof + 0.099, 0.471, 0.369, 0.013, 32);
  current = part(current, 'hatch');
  disc(spare, 0.928, roof + 0.378, 0.471, 0.424, 0.076, 24, 0, 1.273);
  current = tank ? turret : hull;
  box(soot, 0.912, roof + 0.096, 0.471, 0.197, 0.143, 0.397);
  box(spare, 0.613, roof + 0.068, -0.586, 0.654, 0.164, 0.54);
  for (let j = 0; j < 7; j++) box(soot, 0.364 + j * 0.079, roof + 0.158, -0.586, 0.044, 0.029, 0.478);
  current = hull;
  for (let j = 0; j < 9; j++)
    box(soot, 2.642 + j * 0.092, tank ? 1.69 : roof + 0.009, 0, 0.051, 0.031, 1.616);
  current = tank ? turret : hull;
  disc(rust, 1.451, roof + 0.12, 0.442, 0.072, 0.241, 12);
  disc(soot, 1.487, roof + 0.513, 0.442, 0.014, 0.655, 8, 0, -0.097);
  // Rear stowage, straps, latches and folding lifting loops.
  for (const s of [-1, 1]) {
    const z = s * 0.953;
    cover(spare, 1.394, roof + 0.172, z, 0.914, 0.302, 0.414);
    cover(paint, 1.394, roof + 0.339, z, 0.944, 0.088, 0.435);
    for (const u of [-1, 1]) {
      const x = 1.394 + u * 0.294;
      box(soot, x, roof + 0.387, z, 0.063, 0.022, 0.452);
      box(soot, x, roof + 0.205, z + s * 0.223, 0.063, 0.368, 0.02);
      box(metal, x, roof + 0.259, z + s * 0.242, 0.083, 0.076, 0.022);
    }
    handles(1.394, roof + 0.138, z + s * 0.245, s);
    for (let i = 0; i < 4; i++) {
      const x = -0.552 + i * 0.157;
      box(soot, x, roof + 0.073, s * 0.884, 0.143, 0.122, 0.24);
      box(lens, x, roof + 0.081, s * 1.009, 0.115, 0.062, 0.015);
      box(spare, x, roof + 0.151, s * 0.894, 0.152, 0.034, 0.292);
    }
    current = hull;
    const y = tank ? 1.624 : 2.29;
    for (const u of [-1, 1]) disc(metal, 3.42, y + 0.097, s * 0.949 + u * 0.109, 0.027, 0.221, 8);
    disc(spare, 3.42, y + 0.217, s * 0.949, 0.035, 0.263, 10, half);
    current = tank ? turret : hull;
  }
  for (const [node, parts] of batches)
    for (const [mat, pieces] of parts) {
      const geometry = mergeGeometries(pieces);
      panelUV(geometry, mat.userData.finish);
      geometry.computeBoundingSphere();
      const mesh = new T.Mesh(geometry, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      geometry.computeBoundingBox();
      node.userData.bounds ??= new T.Box3();
      node.userData.bounds.union(geometry.boundingBox);
      node.add(mesh);
    }
  return group;
}
