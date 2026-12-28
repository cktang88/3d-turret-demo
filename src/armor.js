import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { mountFor } from './mount.js';
export { turretName } from './mount.js';

import { finish as coat, panelUV } from './surfaces.js';
const olive = coat('#999674'),
  khaki = coat('#bdaa86'),
  sand = coat('#c1ab83'),
  shadow = coat('#535342'),
  graphite = coat('#66655e', 0.54, 0.56),
  iron = coat('#858482', 0.77, 0.48),
  rim = coat('#b0ac98', 0.56, 0.5),
  black = coat('#514f46', 0.51, 0.86),
  concrete = coat('#958871', 0, 0.92);
const boreLining = new T.MeshBasicMaterial({ color: '#100e0c' });
const glass = new T.MeshPhysicalMaterial({
  clearcoat: 1,
  clearcoatRoughness: 0.08,
  envMapIntensity: 2.1,
  color: '#123237',
  roughness: 0.13,
  metalness: 0.31,
  emissive: '#081617',
});
const canvasTan = coat('#b08a5a', 0.02, 0.94);
const polished = new T.MeshStandardMaterial({
  color: '#dfd2b0',
  roughness: 0.34,
  metalness: 0.43,
  emissive: '#241f16',
});
const red = new T.MeshStandardMaterial({
  color: '#a53316',
  metalness: 0.31,
  roughness: 0.37,
  emissive: '#501006',
});
function part(g, geo, m, x, y, z) {
  const obj = new T.Mesh(geo, m);
  obj.position.set(x, y, z);
  obj.castShadow = obj.receiveShadow = true;
  g.add(obj);
  return obj;
}
function box(g, m, x, y, z, w, h, d, r = 0.012) {
  return part(
    g,
    r ? new RoundedBoxGeometry(w, h, d, r >= 0.023 ? 3 : 1, r) : new T.BoxGeometry(w, h, d),
    m,
    x,
    y,
    z,
  );
}
function disc(g, m, x, y, z, r, h, n = 36, b = r) {
  return part(g, new T.CylinderGeometry(r, b, h, n >= 32 ? Math.max(n, 64) : n), m, x, y, z);
}
function rod(g, m, r, ...points) {
  const path = new T.CatmullRomCurve3(
    points.map((v) => new T.Vector3(...v)),
    false,
    'catmullrom',
    0.33,
  );
  part(g, new T.TubeGeometry(path, points.length * 4, r, 8), m, 0, 0, 0);
}
// Angled armor belts. Each row defines one horizontal octagonal contour,
// allowing the nose and rear shoulders to taper independently.
function hull(g, m, rows, cx = 0) {
  const p = [],
    uv = [];
  const rings = rows.map(([y, x, n, b, c, f = c]) => [
    [-x + c, y, n],
    [x - c, y, n],
    [x, y, n + c],
    [x, y, b - f],
    [x - f, y, b],
    [-x + f, y, b],
    [-x, y, b - f],
    [-x, y, n + c],
  ]);
  function tri(a, b, c, cap = false) {
    for (const v of [a, b, c]) {
      p.push(...v);
      uv.push((v[0] + (cap ? 0 : v[2])) * 0.46, (cap ? v[2] : v[1]) * 0.46);
    }
  }
  for (let i = 0; i < 8; i++) {
    const k = (i + 1) % 8;
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1],
        b = rings[j];
      tri(a[i], b[i], b[k]);
      tri(a[i], b[k], a[k]);
    }
    const a = rings[0],
      b = rings.at(-1);
    tri([0, a[i][1], (a[0][2] + a[4][2]) / 2], a[i], a[k], true);
    tri([0, b[i][1], (b[0][2] + b[4][2]) / 2], b[k], b[i], true);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  part(g, geo, m, cx, 0, 0);
}

// Batch each rigid assembly by material, leaving the moving groups intact.
function batch(g) {
  const sets = new Map();
  for (const child of [...g.children]) {
    if (!child.isMesh) continue;
    child.updateMatrix();
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
    geo.applyMatrix4(child.matrix);
    if (child.material.userData.finish) panelUV(geo, child.material.userData.finish);
    if (!sets.has(child.material)) sets.set(child.material, []);
    sets.get(child.material).push(geo);
    g.remove(child);
    child.geometry.dispose();
  }
  for (const [mat, parts] of sets) part(g, mergeGeometries(parts), mat, 0, 0, 0);
}

function stencil(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 208;
  const pen = c.getContext('2d');
  pen.fillStyle = '#efe4c6';
  pen.textAlign = 'center';
  pen.font = '900 158px monospace';
  pen.fillText(text, 256, 151, 482);
  for (let i = 0; i < text.length; i++) pen.clearRect(256 + (i - (text.length - 1) / 2) * 95 - 3, 0, 6, 160);
  pen.font = 'bold 23px monospace';
  pen.fillText('R A N G E   /   0 7', 256, 188);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return new T.MeshStandardMaterial({
    map: tex,
    transparent: true,
    opacity: 0.91,
    emissive: '#352f23',
    depthWrite: false,
    roughness: 0.89,
  });
}
const markings = [stencil('K-14'), stencil('J-27'), stencil('G-08'), stencil('A-01')];
function number(g, id, x, y, z, w, angle = -Math.PI / 2) {
  part(g, new T.PlaneGeometry(w, w * 0.41), markings[id], x, y, z).rotation.y = angle;
}

function platform(base, light, heavy, atlas) {
  const r = atlas ? 2.49 : light ? 1.08 : heavy ? 2.03 : 1.8;
  // A chamfered concrete emplacement with tie-down plates at the corners.
  const edge = r + 0.243,
    cut = edge * 0.52;
  base.userData.footprint = edge;
  hull(base, concrete, [
    [-0.07, edge + 0.09, -edge - 0.09, edge + 0.09, cut],
    [0.22, edge, -edge, edge, cut],
    [0.276, edge - 0.039, -edge + 0.039, edge - 0.039, cut],
  ]);
  hull(base, shadow, [
    [0.272, edge - 0.079, -edge + 0.079, edge - 0.079, cut],
    [0.306, edge - 0.085, -edge + 0.085, edge - 0.085, cut],
  ]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const c = Math.cos(a),
      t = Math.sin(a);
    const x = (r + 0.048) * c,
      z = (r + 0.048) * t;
    box(base, olive, x, 0.361, z, 0.276, 0.125, 0.284, 0.014).rotation.y = -a;
    for (const j of [-1, 1]) {
      disc(base, iron, x + 0.081 * c - j * 0.076 * t, 0.438, z + 0.081 * t + j * 0.076 * c, 0.035, 0.053, 6);
      box(
        base,
        khaki,
        x - 0.094 * c - j * 0.071 * t,
        0.448,
        z - 0.094 * t + j * 0.071 * c,
        0.16,
        0.116,
        0.038,
        0.006,
      ).rotation.y = -a;
    }
  }
  // Segmented dust skirts and lifting shackles on the foundation.
  for (let j = 0; j < 16; j++) {
    const angle = ((j + 0.5) * Math.PI) / 8,
      c = Math.cos(angle),
      t = Math.sin(angle);
    const radius = r - 0.115;
    box(base, j % 2 ? shadow : olive, c * radius, 0.525, t * radius, 0.128, 0.161, radius * 0.337, 0).rotation.y =
      -angle;
    box(
      base,
      iron,
      c * (radius + 0.068),
      0.579,
      t * (radius + 0.068),
      0.016,
      0.018,
      radius * 0.315,
      0,
    ).rotation.y = -angle;
    for (const u of [-1, 1]) {
      const q = radius * 0.119 * u;
      box(
        base,
        graphite,
        c * (radius + 0.088) - t * q,
        0.512,
        t * (radius + 0.088) + c * q,
        0.04,
        0.097,
        0.051,
        0,
      ).rotation.y = -angle;
    }
  }
  for (const sign of [-1, 1])
    for (const u of [-1, 1]) {
      const x = r * 0.458 * u,
        z = sign * (edge + 0.014);
      box(base, graphite, x, 0.16, z, 0.229, 0.161, 0.085, 0.012);
      disc(base, rim, x, 0.218, z + sign * 0.056, 0.035, 0.211, 8).rotation.z = Math.PI / 2;
      part(base, new T.TorusGeometry(0.077, 0.018, 6, 16), iron, x, 0.143, z + sign * 0.066).rotation.x =
        sign * -0.34;
    }
  disc(base, graphite, 0, 0.325, 0, r + 0.07, 0.073, 72);
  disc(base, shadow, 0, 0.396, 0, r - 0.13, 0.109, 72, r - 0.04);
  disc(base, black, 0, 0.51, 0, r - 0.22, 0.17, 72);
  disc(base, iron, 0, 0.49, 0, r - 0.207, 0.035, 72);
  disc(base, olive, 0, 0.615, 0, r - 0.11, 0.084, 72);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const x = r * Math.cos(a),
      z = r * Math.sin(a);
    disc(base, black, x, 0.368, z, 0.05, 0.015, 16);
    disc(base, iron, x, 0.397, z, 0.035, 0.052, 6);
    if (i % 3 === 0) {
      box(base, shadow, (r - 0.15) * Math.cos(a), 0.46, (r - 0.15) * Math.sin(a), 0.19, 0.18, 0.11).rotation.y =
        -a;
    }
  }
}
function hatch(g, x, y, z, m) {
  disc(g, black, x, y + 0.02, z, 0.47, 0.04);
  disc(g, m, x, y + 0.076, z, 0.438, 0.09, 44, 0.461);
  for (let i = 0; i < 10; i++) {
    const t = (i * Math.PI) / 5;
    const s = Math.sin(t),
      c = Math.cos(t);
    box(g, graphite, x + 0.429 * s, y + 0.079, z + 0.429 * c, 0.18, 0.073, 0.035, 0.005).rotation.y = t;
    box(g, glass, x + 0.453 * s, y + 0.083, z + 0.453 * c, 0.15, 0.05, 0.016, 0.003).rotation.y = t;
  }
  disc(g, shadow, x, y + 0.134, z, 0.468, 0.035, 48);
  disc(g, m, x, y + 0.166, z, 0.407, 0.045, 48, 0.463);
  for (const s of [-1, 1]) box(g, shadow, x + s * 0.195, y + 0.163, z + 0.36, 0.093, 0.089, 0.23);
  for (const s of [-1, 1]) {
    box(g, shadow, x + s * 0.295, y + 0.213, z - 0.023, 0.108, 0.058, 0.308, 0.009);
    box(g, iron, x + s * 0.295, y + 0.251, z - 0.023, 0.075, 0.022, 0.211, 0);
  }
  rod(
    g,
    graphite,
    0.016,
    [x - 0.14, y + 0.18, z],
    [x - 0.13, y + 0.255, z],
    [x + 0.13, y + 0.255, z],
    [x + 0.14, y + 0.18, z],
  );
}
function sensor(g, x, y, z, m) {
  disc(g, black, x, y + 0.035, z, 0.222, 0.08);
  disc(g, m, x, y + 0.142, z, 0.175, 0.14, 24, 0.208);
  disc(g, iron, x, y + 0.13, z, 0.203, 0.021, 24);
  box(g, shadow, x, y + 0.327, z, 0.43, 0.36, 0.37, 0.046);
  box(g, m, x, y + 0.34, z, 0.403, 0.36, 0.4, 0.026);
  box(g, m, x, y + 0.523, z - 0.04, 0.466, 0.038, 0.52, 0.006);
  for (const s of [-1, 1]) {
    disc(g, graphite, x + s * 0.22, y + 0.34, z, 0.115, 0.065, 32).rotation.z = Math.PI / 2;
    disc(g, iron, x + s * 0.26, y + 0.34, z, 0.09, 0.015, 28).rotation.z = Math.PI / 2;
    box(g, black, x, y + 0.35, z + s * 0.202, 0.33, 0.205, 0.046);
    box(g, glass, x, y + 0.35, z + s * 0.229, 0.282, 0.144, 0.016);
    box(g, polished, x, y + 0.457, z + s * 0.238, 0.346, 0.018, 0.047, 0);
    // A recessed second optical channel with coated objective and retaining rim.
    for (const [d, r, mat] of [
      [0.272, 0.075, black],
      [0.285, 0.061, rim],
      [0.294, 0.046, glass],
    ]) {
      disc(g, mat, x + s * d, y + 0.34, z, r, 0.019, 18).rotation.z = Math.PI / 2;
    }
  }
}
function aerial(g, x, y, z, h) {
  disc(g, shadow, x, y + 0.061, z, 0.074, 0.124, 16, 0.101);
  for (let i = 0; i < 5; i++) disc(g, black, x, y + 0.134 + i * 0.026, z, 0.051, 0.026, 12, 0.069);
  disc(g, iron, x, y + 0.266, z, 0.023, 0.065, 12);
  disc(g, black, x, y + 0.29 + h / 2, z, 0.008, h, 10, 0.014);
  disc(g, graphite, x, y + 0.29 + h, z, 0.017, 0.053, 8);
}
function boxLatch(g, x, y, z, m) {
  box(g, graphite, x, y, z, 0.073, 0.193, 0.038, 0.005);
  box(g, m, x, y + 0.01, z + 0.024, 0.046, 0.105, 0.028, 0.004);
  disc(g, rim, x, y + 0.07, z + 0.023, 0.019, 0.083, 10).rotation.z = Math.PI / 2;
}
function rear(g, y, z, width, m) {
  // Rear rack with two separate latched stowage boxes and an open tubular rail.
  const w = width * 0.5;
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    box(g, shadow, x, y - 0.05, z + 0.16, w - 0.025, 0.54, 0.4, 0.033);
    box(g, m, x, y - 0.053, z + 0.19, w - 0.047, 0.48, 0.413, 0.024);
    box(g, black, x, y + 0.166, z + 0.194, w - 0.031, 0.033, 0.432, 0.009);
    box(g, m, x, y + 0.209, z + 0.193, w - 0.019, 0.077, 0.44, 0.012);
    for (const t of [-1, 1]) {
      boxLatch(g, x + t * w * 0.332, y + 0.104, z + 0.421, iron);
      box(g, shadow, x + t * w * 0.26, y - 0.161, z + 0.395, 0.036, 0.23, 0.03, 0.003);
    }
    rod(
      g,
      iron,
      0.014,
      [x - 0.118, y - 0.04, z + 0.4],
      [x - 0.105, y - 0.05, z + 0.461],
      [x + 0.105, y - 0.05, z + 0.461],
      [x + 0.118, y - 0.04, z + 0.4],
    );
    box(g, graphite, s * (w - 0.164), y - 0.324, z + 0.33, 0.238, 0.11, 0.117, 0.02);
    box(g, red, s * (w - 0.164), y - 0.318, z + 0.393, 0.153, 0.05, 0.017, 0.008);
  }
  for (const u of [-1, 0, 1]) {
    const x = u * (w + 0.033);
    rod(
      g,
      graphite,
      0.026,
      [x, y - 0.392, z - 0.08],
      [x, y - 0.376, z + 0.515],
      [x, y + 0.312, z + 0.515],
      [x, y + 0.312, z + 0.015],
    );
  }
  for (const h of [-0.36, 0.311]) {
    box(g, shadow, 0, y + h, z + 0.515, width + 0.1, 0.042, 0.05, 0.009);
  }
}
// Articulated light remote station with a visible yoke, cable looms and feed box.
function lightStation(g) {
  disc(g, olive, 0, 0.123, 0, 0.81, 0.242, 28, 0.95);
  box(g, shadow, 0, 0.29, 0, 1.55, 0.18, 1.12, 0.048);
  for (const s of [-1, 1]) {
    const x = 0.454 * s;
    hull(
      g,
      khaki,
      [
        [0.28, 0.118, -0.7, 0.53, 0.04],
        [0.56, 0.124, -0.97, 0.4, 0.045],
        [1.3, 0.094, -0.97, -0.38, 0.042],
      ],
      x,
    );
    disc(g, black, s * 0.57, 1.045, -0.72, 0.22, 0.123, 32).rotation.z = Math.PI / 2;
    disc(g, olive, s * 0.643, 1.045, -0.72, 0.19, 0.05, 24).rotation.z = Math.PI / 2;
    for (let i = 0; i < 8; i++) {
      disc(
        g,
        iron,
        s * 0.678,
        1.045 + Math.sin((i * Math.PI) / 4) * 0.144,
        -0.72 + Math.cos((i * Math.PI) / 4) * 0.144,
        0.023,
        0.031,
        6,
      ).rotation.z = Math.PI / 2;
    }
    rod(g, black, 0.031, [x, 0.39, 0.39], [s * 0.77, 0.53, 0.65], [s * 0.75, 0.73, 0.25], [x, 0.96, -0.46]);
  }
  box(g, graphite, 0, 0.93, -0.297, 0.6, 0.32, 1.07);
  box(g, olive, -0.742, 0.9, -0.014, 0.5, 0.79, 0.85, 0.025);
  box(g, shadow, -0.742, 1.283, -0.014, 0.531, 0.062, 0.873);
  for (const z of [-0.35, 0.32]) box(g, khaki, -1.002, 0.911, z, 0.028, 0.63, 0.057);
  number(g, 0, -1, 0.94, -0.04, 0.52);
  box(g, shadow, 0.734, 0.473, -0.35, 0.352, 0.243, 0.363, 0.013);
  sensor(g, 0.75, 0.59, -0.35, khaki);
  box(g, shadow, 0, 0.656, 0.419, 0.616, 0.412, 0.422);
  box(g, black, 0, 0.66, 0.643, 0.535, 0.308, 0.066);
  for (const s of [-1, 1]) {
    disc(g, graphite, s * 0.137, 0.65, 0.699, 0.111, 0.067).rotation.x = Math.PI / 2;
    disc(g, glass, s * 0.137, 0.65, 0.737, 0.087, 0.013).rotation.x = Math.PI / 2;
  }
  aerial(g, 0.63, 0.366, 0.351, 1.17);
}
// Canvas roll with puckered ends and compression at the two webbing belts.
// Its folds are geometry so grazing sunlight catches each one independently.
function stowage(g, top, end, heavy) {
  const width = heavy ? 1.75 : 1.54;
  const x = -0.22,
    z = end + 0.134,
    y = (top + 0.09) * 0.5 + 0.484;
  const fabric = new T.CylinderGeometry(0.25, 0.25, width, 24, 36);
  const pos = fabric.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const u = pos.getY(i) / width;
    const bind = Math.exp(-Math.pow((Math.abs(u) - 0.31) * 19, 2));
    const fold =
      1 -
      0.105 * bind +
      0.037 * Math.sin(7 * a + u * 4) +
      0.028 * Math.cos(13 * a - 3 * u) +
      0.024 * Math.sin(69 * u + a);
    pos.setXYZ(i, pos.getX(i) * fold, pos.getY(i) + 0.012 * Math.sin(a * 7 + 16 * u), pos.getZ(i) * fold);
  }
  fabric.computeVertexNormals();
  part(g, fabric, canvasTan, x, y, z).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    const belt = x + s * width * 0.31;
    disc(g, shadow, belt, y, z, 0.251, 0.09, 24).rotation.z = Math.PI / 2;
    box(g, iron, belt, y + 0.03, z + 0.253, 0.121, 0.11, 0.027, 0.009);
    box(g, black, belt, y + 0.03, z + 0.271, 0.083, 0.067, 0.012, 0);
    box(g, rim, belt, y + 0.034, z + 0.28, 0.088, 0.019, 0.013, 0);
    box(g, shadow, belt, y - 0.149, z + 0.225, 0.081, 0.29, 0.028, 0).rotation.x = 0.26;
    const cap = x + s * (width * 0.5 + 0.014);
    for (const r of [0.075, 0.146, 0.197])
      part(g, new T.TorusGeometry(r, 0.008, 5, 18), shadow, cap, y, z).rotation.y = Math.PI / 2;
  }
  // Bracketed auxiliary can sits beside the roll, outboard of the rear rack.
  const cx = heavy ? 0.963 : 0.81;
  box(g, shadow, cx, y - 0.007, z, 0.39, 0.485, 0.334, 0.042);
  for (const sign of [-1, 1]) {
    box(g, olive, cx, y, z + 0.169, 0.036, 0.421, 0.035, 0.008).rotation.z = sign * 0.7;
    box(g, graphite, cx + sign * 0.172, y - 0.096, z + 0.177, 0.035, 0.306, 0.053, 0.005);
  }
  box(g, iron, cx, y - 0.105, z + 0.204, 0.429, 0.05, 0.03, 0);
  disc(g, black, cx + 0.106, y + 0.25, z, 0.064, 0.058, 10);
  rod(
    g,
    olive,
    0.025,
    [cx - 0.145, y + 0.205, z],
    [cx - 0.128, y + 0.32, z],
    [cx + 0.014, y + 0.32, z],
    [cx + 0.029, y + 0.207, z],
  );
  // Raised tie-down eyes and a stowed column of spare links.
  for (const side of [-1, 1]) {
    part(g, new T.TorusGeometry(0.096, 0.023, 7, 18), iron, side * 1.039, top + 0.077, end - 0.773).rotation.y =
      0.8;
  }
  if (!heavy) {
    for (let k = 0; k < 4; k++) {
      const q = 0.309 + k * 0.193;
      box(g, graphite, q, top + 0.09, 0.594, 0.174, 0.082, 0.38, 0.014);
      for (const n of [-1, 1]) box(g, iron, q, top + 0.132, 0.594 + n * 0.114, 0.114, 0.094, 0.079, 0.012);
    }
  }
}

// Clipped glacis, tapered appliqué panels and a low roof on the IFV variant.
// The heavy housing has a long rear bustle and taller, steep-sided armor.
// Fabricated lamp housing, inset coated lens, rain hood and protective cage.
function guardedLamp(g, x, y, z, size) {
  const d = size;
  box(g, shadow, x, y, z, d * 2.49, d * 2.42, d * 1.45, d * 0.226);
  for (const [offset, r, mat] of [
    [0.676, 1.13, graphite],
    [0.897, 0.929, iron],
    [1.0, 0.787, black],
    [1.046, 0.677, glass],
  ]) {
    disc(g, mat, x, y, z - offset * d, r * d, 0.234 * d, 18).rotation.x = Math.PI / 2;
  }
  box(g, khaki, x, y + 1.26 * d, z - 0.45 * d, d * 2.82, d * 0.234, d * 2.106, 0.008);
  for (const u of [-1, 1]) {
    const xx = x + u * d * 0.677;
    box(g, iron, xx, y, z - 1.377 * d, d * 0.134, d * 2.58, d * 0.162, 0);
    box(g, polished, x + u * d, y - d, z - 0.855 * d, d * 0.245, d * 0.242, d * 0.194, 0);
  }
  box(g, graphite, x, y - 1.238 * d, z - 0.585 * d, d * 2.584, d * 0.26, d * 1.93, 0);
}

// Nested locking hubs and an articulated spring-loaded keeper.
function journal(g, s, outer, y, z, r) {
  for (const [offset, scale, mat] of [
    [0.02, 1, graphite],
    [0.061, 0.866, iron],
    [0.094, 0.62, shadow],
    [0.135, 0.41, khaki],
  ]) {
    disc(g, mat, s * (outer + offset), y, z, r * scale, 0.064, 16).rotation.z = Math.PI / 2;
  }
  box(g, graphite, s * (outer + 0.184), y, z, 0.049, r * 0.37, r * 1.35, 0.009).rotation.x = -0.37;
  disc(g, polished, s * (outer + 0.219), y, z, r * 0.171, 0.045, 6).rotation.z = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    disc(
      g,
      rim,
      s * (outer + 0.122),
      y + r * 0.742 * Math.sin(a),
      z + r * 0.742 * Math.cos(a),
      r * 0.111,
      0.053,
      6,
    ).rotation.z = Math.PI / 2;
  }
}
function tiedown(g, x, y, z) {
  box(g, shadow, x, y, z, 0.208, 0.13, 0.068, 0.011);
  part(g, new T.TorusGeometry(0.077, 0.017, 6, 18), iron, x, y - 0.046, z + 0.063).rotation.x = -0.32;
  disc(g, rim, x, y + 0.024, z + 0.043, 0.032, 0.187, 8).rotation.z = Math.PI / 2;
}

function armoredStation(g, heavy) {
  const side = heavy ? 1.81 : 1.56,
    top = heavy ? 1.91 : 1.382,
    end = heavy ? 2.01 : 1.54;
  const paint = heavy ? sand : olive;
  const panel = heavy ? olive : khaki;
  disc(g, shadow, 0, 0.105, 0, side, 0.207, 64);
  hull(g, graphite, [
    [0.09, side - 0.24, -1.31, end - 0.22, 0.45],
    [0.29, side, -1.67, end, 0.51, 0.31],
    [0.378, side, -1.67, end, 0.51, 0.31],
  ]);
  hull(g, paint, [
    [0.318, side, -1.683, end, 0.5, 0.34],
    [top - 0.444, side, -1.66, end, 0.58, 0.34],
    [top - 0.082, side - 0.174, -1.38, end - 0.085, 0.43, 0.245],
    [top, side - 0.245, -1.253, end - 0.129, 0.382, 0.23],
  ]);
  // Low gasket at the roof edge to break the specular highlight.
  hull(g, shadow, [
    [top - 0.005, side - 0.25, -1.231, end - 0.15, 0.376, 0.249],
    [top + 0.024, side - 0.25, -1.231, end - 0.15, 0.376, 0.249],
  ]);
  hull(g, paint, [
    [top + 0.023, side - 0.252, -1.213, end - 0.157, 0.37, 0.241],
    [top + 0.05, side - 0.288, -1.18, end - 0.187, 0.34, 0.235],
  ]);

  for (const s of [-1, 1]) {
    const x = s * side;
    // Sloped cheek and side panels are separated over a backing plate.
    box(g, black, x, (top + 0.15) * 0.5, 0.12, 0.102, top - 0.51, 2.08, 0.025);
    const positions = heavy ? [-1.03, -0.22, 0.63, 1.61] : [-1.03, -0.35, 0.48, 1.14];
    for (let i = 0; i < 3; i++) {
      const lo = positions[i] + 0.021,
        hi = positions[i + 1] - 0.021;
      const color = i === 1 ? panel : paint;
      hull(
        g,
        color,
        [
          [0.343, 0.1, lo, hi, 0.033],
          [0.458, 0.174, lo, hi, 0.037],
          [top - 0.42, 0.174, lo, hi, 0.037],
          [top - 0.132, 0.028, lo + 0.022, hi - 0.019, 0.023],
        ],
        x,
      );
      for (const z of [lo + 0.072, hi - 0.072])
        for (const y of [0.532, top - 0.485]) {
          disc(g, graphite, x + s * 0.178, y, z, 0.034, 0.013, 12).rotation.z = Math.PI / 2;
          disc(g, olive, x + s * 0.192, y, z, 0.026, 0.024, 6).rotation.z = Math.PI / 2;
        }
      const center = (lo + hi) / 2;
      // Thin weld and worn cap on each panel catch the low backlight.
      box(g, rim, x + s * 0.176, top - 0.427, center, 0.015, 0.014, hi - lo - 0.092, 0);
      box(g, shadow, x + s * 0.176, 0.461, center, 0.014, 0.029, hi - lo - 0.104, 0);
      for (const u of [-1, 1]) {
        const bracket = center + u * 0.134;
        box(g, shadow, x + s * 0.066, top - 0.219, bracket, 0.109, 0.138, 0.064, 0.008).rotation.z = s * 0.38;
        disc(g, olive, x + s * 0.124, top - 0.215, bracket, 0.023, 0.032, 6).rotation.z = Math.PI / 2;
      }
      rod(
        g,
        graphite,
        0.018,
        [x - s * 0.104, top - 0.09, center - 0.143],
        [x - s * 0.112, top + 0.038, center - 0.14],
        [x - s * 0.112, top + 0.038, center + 0.14],
        [x - s * 0.104, top - 0.09, center + 0.143],
      );
    }
    if (s < 0) number(g, heavy ? 2 : 1, -side - 0.18, (top + 0.06) / 2, 0.075, 0.594);
    // Side louvres with individual shadowed blades.
    box(g, black, x + s * 0.177, (top + 0.06) * 0.5, 0.822, 0.035, 0.36, 0.438);
    for (let j = 0; j < 6; j++)
      box(
        g,
        shadow,
        x + s * 0.214,
        (top + 0.06) * 0.5 - 0.141 + j * 0.056,
        0.822,
        0.061,
        0.034,
        0.392,
        0.003,
      ).rotation.z = s * 0.33;
    box(g, shadow, s * 0.624, 1.012, -1.579, 0.399, 0.68, 0.5, 0.071);
    box(g, paint, s * 0.646, 1.066, -1.636, 0.367, 0.57, 0.454, 0.045);
    guardedLamp(g, s * 0.641, 1.082, -1.923, 0.137);
    const h = (top + 0.018) * 0.5;
    journal(g, s, side + 0.171, h, -0.722, 0.202);
    for (const u of [-1, 1]) {
      box(g, shadow, x + s * 0.236, h, 0.817 + u * 0.233, 0.094, 0.448, 0.049, 0.007);
      box(g, iron, x + s * 0.292, h + 0.174, 0.817 + u * 0.233, 0.026, 0.064, 0.035, 0);
    }
    // Slotted lower cheek beneath the forward covers.
    box(g, graphite, s * 0.877, 0.465, -1.696, 0.355, 0.213, 0.135, 0.02);
    for (let j = 0; j < 4; j++) box(g, khaki, s * 0.877, 0.39 + j * 0.052, -1.768, 0.304, 0.023, 0.042, 0);
    tiedown(g, s * (heavy ? 1.424 : 1.167), 0.722, end - 0.04);
    // Separate dust covers around an asymmetric collar.
    for (let j = 0; j < 3; j++) {
      const a = -0.54 + s * 0.12;
      const x = s * (1.074 + j * 0.134);
      const z = -1.57 + j * 0.132;
      disc(g, shadow, x, 0.763, z, 0.079, 0.341, 14).rotation.x = a;
      disc(g, graphite, x, 0.916, z - 0.089, 0.087, 0.052, 14).rotation.x = a;
    }
  }
  hatch(g, -0.348, top + 0.047, 0.397, paint);
  sensor(g, 0.653, top + 0.055, -0.275, paint);
  // Guard surrounding the raised observation head.
  for (const sign of [-1, 1]) {
    const bx = 0.653 + sign * 0.31;
    rod(
      g,
      shadow,
      0.021,
      [bx, top + 0.044, -0.551],
      [bx, top + 0.633, -0.548],
      [bx, top + 0.643, -0.068],
      [bx, top + 0.045, 0.006],
    );
  }
  box(g, iron, 0.653, top + 0.643, -0.068, 0.652, 0.036, 0.042, 0);
  // Periscope brow on the forward roof.
  box(g, graphite, -0.649, top + 0.162, -0.689, 0.672, 0.233, 0.43, 0.018);
  box(g, glass, -0.649, top + 0.181, -0.917, 0.53, 0.129, 0.044);
  box(g, paint, -0.649, top + 0.303, -0.728, 0.728, 0.052, 0.597);
  box(g, paint, -0.988, top + 0.154, -0.719, 0.045, 0.247, 0.514);
  box(g, black, -1.016, top + 0.172, -0.719, 0.024, 0.191, 0.322);
  box(g, glass, -1.035, top + 0.172, -0.719, 0.02, 0.131, 0.269);
  box(g, polished, -1.052, top + 0.252, -0.719, 0.018, 0.012, 0.278, 0);
  for (let i = 0; i < 8; i++) box(g, shadow, -0.649, top + 0.1 + i * 0.019, -0.469, 0.38, 0.011, 0.033, 0);
  stowage(g, top, end, heavy);
  rear(g, (top + 0.09) * 0.5, end - 0.054, heavy ? 2.589 : 2.09, paint);
  // A pair of insulated looms wraps around the rear left corner.
  for (const lift of [0, 0.058]) {
    rod(
      g,
      graphite,
      0.021,
      [-side - 0.08, 0.514 + lift, end - 0.441],
      [-side - 0.099, 0.425 + lift, end - 0.293],
      [-side + 0.25, 0.382 + lift, end + 0.072],
      [-side + 0.371, 0.56 + lift, end + 0.115],
      [-side + 0.517, 0.657 + lift, end + 0.107],
    );
  }
  aerial(g, side - 0.558, top + 0.05, end - 0.493, heavy ? 1.37 : 1.09);
  aerial(g, -side + 0.624, top + 0.05, end - 0.434, 0.69);
  if (heavy) {
    box(g, graphite, 0.682, top + 0.112, 0.755, 0.742, 0.11, 0.793);
    for (let j = 0; j < 11; j++) box(g, sand, 0.682, top + 0.187, 0.404 + j * 0.069, 0.714, 0.074, 0.046, 0.004);
    for (const s of [-1, 1]) {
      const x = s * (side + 0.25);
      for (let i = 0; i < 4; i++) box(g, graphite, x, 0.65 + i * 0.235, 1.372, 0.13, 0.044, 0.283, 0.009);
      rod(g, iron, 0.026, [x, 0.641, 1.211], [x, 1.788, 1.211], [x, 1.788, 1.529], [x, 0.641, 1.529]);
    }
  }
}
// Atlas is a fictional split-shoulder mount. The open central channel and
// twin raised side housings keep its silhouette distinct from the closed SP.
const oxide = coat('#725440', 0.32, 0.71);
function atlasStation(g) {
  disc(g, graphite, 0, 0.14, 0, 2.32, 0.29, 80);
  hull(g, shadow, [
    [0.2, 1.94, -1.64, 2.22, 0.52],
    [0.39, 2.16, -1.96, 2.37, 0.51],
    [0.62, 2.13, -1.94, 2.34, 0.49],
  ]);
  hull(g, olive, [
    [0.56, 1.92, -0.24, 2.23, 0.34],
    [1.69, 1.85, -0.05, 2.16, 0.43],
    [2.18, 1.54, 0.15, 1.93, 0.27],
  ]);
  // Rear heat exchanger and an elevated maintenance balcony.
  box(g, graphite, 0, 1.22, 2.17, 2.51, 0.92, 0.29, 0.068);
  for (const s of [-1, 1]) {
    box(g, black, s * 0.6, 1.24, 2.33, 1.1, 0.751, 0.055);
    for (let i = 0; i < 8; i++)
      box(g, shadow, s * 0.6, 0.936 + i * 0.087, 2.388, 1.056, 0.045, 0.142, 0.007).rotation.x = -0.32;
    box(g, oxide, s * 1.193, 1.26, 2.33, 0.086, 0.824, 0.108);
    box(g, red, s * 1.19, 0.874, 2.405, 0.084, 0.118, 0.039);
    box(g, iron, s * 1.16, 0.7, 2.424, 0.075, 0.107, 0.589);
    for (const x of [0.41, 1.244]) box(g, shadow, s * x, 1.068, 2.631, 0.047, 0.806, 0.052, 0);
  }
  box(g, shadow, 0, 0.711, 2.429, 2.586, 0.1, 0.56);
  for (const h of [1.088, 1.451]) box(g, iron, 0, h, 2.631, 2.606, 0.047, 0.052, 0);
  number(g, 3, 0, 1.942, 2.071, 1.012, 0);
  for (const s of [-1, 1]) {
    const x = s * 1.571;
    hull(
      g,
      khaki,
      [
        [0.396, 0.702, -2.025, 2.06, 0.257],
        [0.82, 0.769, -2.22, 2.242, 0.29],
        [1.48, 0.769, -2.125, 2.232, 0.27],
        [2.23, 0.59, -1.32, 1.995, 0.22],
        [2.47, 0.487, -0.884, 1.59, 0.165],
      ],
      x,
    );
    // Sandwich plates angle around the front shoulder, with a separate
    // guarded optic mounted on the forward face.
    box(g, graphite, x, 1.141, -2.192, 1.049, 0.72, 0.181, 0.043);
    box(g, olive, x, 1.158, -2.292, 0.984, 0.617, 0.111, 0.025);
    guardedLamp(g, x - s * 0.165, 1.178, -2.404, 0.172);
    for (let j = 0; j < 4; j++) {
      box(g, shadow, x + s * 0.228, 0.948 + 0.129 * j, -2.375, 0.247, 0.083, 0.072, 0.008);
      box(g, rim, x + s * 0.228, 0.976 + 0.129 * j, -2.414, 0.217, 0.013, 0.019, 0);
    }
    for (const side of [-1, 1]) {
      for (const h of [0.912, 1.387])
        disc(g, sand, x + side * 0.436, h, -2.355, 0.037, 0.046, 6).rotation.x = Math.PI / 2;
      const xx = x + side * 0.398;
      rod(g, shadow, 0.033, [xx, 1.449, -2.17], [xx, 1.615, -2.144], [xx, 2.261, -1.462], [xx, 2.373, -1.006]);
    }
    // Lines of pressed ribbing interrupt the large front slope.
    for (let j = 0; j < 4; j++)
      box(
        g,
        j === 0 ? rim : shadow,
        x,
        1.622 + j * 0.146,
        -2.007 + j * 0.157,
        0.659,
        0.062,
        0.101,
        0.008,
      ).rotation.x = 0.76;
    // Exposed outer roundels, retaining rim and captive bolts.
    for (const [dx, r, m] of [
      [2.264, 0.747, shadow],
      [2.35, 0.652, graphite],
      [2.435, 0.561, oxide],
      [2.489, 0.481, olive],
      [2.532, 0.301, graphite],
      [2.594, 0.228, rim],
    ]) {
      disc(g, m, s * dx, 1.196, -0.923, r, 0.129, 32).rotation.z = Math.PI / 2;
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      disc(
        g,
        khaki,
        2.565 * s,
        1.196 + 0.404 * Math.cos(a),
        -0.923 + 0.404 * Math.sin(a),
        0.033,
        0.054,
        6,
      ).rotation.z = Math.PI / 2;
    }
    journal(g, s, 2.657, 1.196, -0.923, 0.207);
    for (const h of [1.947, 2.041]) {
      rod(
        g,
        h < 2 ? graphite : iron,
        0.026,
        [s * 2.226, h, -1.359],
        [s * 2.364, h, -1.094],
        [s * 2.357, h, -0.429],
        [s * 2.231, h, -0.169],
      );
    }
    // Segment the long aft flank with independently tapered access covers.
    for (let i = 0; i < 2; i++) {
      const z = 0.345 + i * 0.966;
      hull(
        g,
        i === 0 ? olive : shadow,
        [
          [0.624, 0.105, z - 0.41, z + 0.41, 0.072],
          [0.814, 0.196, z - 0.463, z + 0.463, 0.057],
          [1.516, 0.196, z - 0.463, z + 0.463, 0.057],
          [2.076, 0.055, z - 0.382, z + 0.382, 0.044],
        ],
        s * 2.268,
      );
      for (const k of [-1, 1]) {
        const anchor = z + k * 0.238;
        box(g, graphite, s * 2.387, 1.761, anchor, 0.135, 0.271, 0.099, 0.009).rotation.z = s * 0.238;
        disc(g, rim, s * 2.459, 1.751, anchor, 0.036, 0.046, 6).rotation.z = Math.PI / 2;
        box(g, iron, s * 2.41, 0.763, anchor, 0.105, 0.122, 0.118, 0);
      }
      rod(
        g,
        iron,
        0.027,
        [s * 2.37, 1.883, z - 0.242],
        [s * 2.449, 1.999, z - 0.216],
        [s * 2.446, 2.004, z + 0.209],
        [s * 2.364, 1.887, z + 0.24],
      );
      // The dark gasket extends beyond the small bevel of the removable lid.
      if (i === 0) {
        box(g, black, s * 2.469, 1.168, z, 0.038, 0.619, 0.719, 0.017);
        box(g, olive, s * 2.499, 1.168, z, 0.057, 0.563, 0.673, 0.025);
        for (const dz of [-0.236, 0.236]) {
          disc(g, shadow, s * 2.529, 1.443, z + dz, 0.041, 0.181, 10).rotation.x = Math.PI / 2;
          box(g, khaki, s * 2.536, 1.384, z + dz, 0.02, 0.09, 0.097, 0.006);
          disc(g, khaki, s * 2.537, 0.948, z + dz, 0.022, 0.028, 6).rotation.z = Math.PI / 2;
        }
      }
      box(g, iron, s * 2.474, 1.533, z, 0.018, 0.031, 0.781, 0);
      box(g, graphite, s * 2.227, 2.119, z, 0.107, 0.047, 0.792, 0.011);
      box(g, shadow, s * 2.219, 2.176, z, 0.087, 0.089, 0.724, 0.012);
      for (const dz of [-0.256, 0, 0.256]) {
        disc(g, khaki, s * 2.272, 2.178, z + dz, 0.026, 0.032, 6).rotation.z = Math.PI / 2;
      }
      for (const edge of [-1, 1]) {
        box(g, iron, s * 2.46, 1.157, z + edge * 0.377, 0.036, 0.684, 0.032, 0);
        for (const y of [0.866, 1.445])
          disc(g, khaki, s * 2.494, y, z + edge * 0.377, 0.028, 0.048, 6).rotation.z = Math.PI / 2;
      }
    }
    // Raised external service case and wraparound supports on the aft face.
    box(g, shadow, x, 1.414, 2.22, 0.659, 1.125, 0.201, 0.041);
    box(g, olive, x, 1.391, 2.339, 0.616, 0.936, 0.12, 0.028);
    box(g, khaki, x, 1.883, 2.358, 0.674, 0.087, 0.218, 0.01);
    for (const side of [-1, 1]) {
      const xx = x + side * 0.211;
      box(g, graphite, xx, 1.396, 2.421, 0.063, 0.959, 0.054, 0);
      boxLatch(g, xx, 1.768, 2.457, iron);
      rod(g, iron, 0.021, [xx, 0.886, 2.189], [xx, 0.877, 2.516], [xx, 1.078, 2.516], [xx, 1.096, 2.433]);
    }
    box(g, graphite, x, 1.388, 2.412, 0.291, 0.238, 0.031, 0.007);
    for (let i = 0; i < 4; i++) box(g, rim, x, 1.314 + i * 0.052, 2.439, 0.253, 0.014, 0.018, 0);
    tiedown(g, x, 0.753, 2.257);
    box(g, black, s * 2.467, 1.156, 1.31, 0.054, 0.555, 0.626);
    for (let j = 0; j < 6; j++)
      box(g, khaki, s * 2.526, 0.945 + j * 0.086, 1.31, 0.103, 0.043, 0.58, 0).rotation.z = 0.23 * s;
    for (const u of [-1, 1]) {
      box(g, iron, s * 2.564, 1.16, 1.31 + u * 0.319, 0.053, 0.646, 0.042, 0);
      box(g, olive, s * 2.516, 1.16 + u * 0.317, 1.31, 0.142, 0.056, 0.686, 0.008);
    }
    // Split the aft chamfer with a second armored conduit and clip blocks.
    box(g, graphite, s * 2.312, 1.263, 1.876, 0.086, 1.177, 0.108, 0.017);
    for (const yy of [0.843, 1.48, 1.771]) {
      box(g, olive, s * 2.357, yy, 1.876, 0.072, 0.083, 0.157, 0.016);
      disc(g, rim, s * 2.398, yy, 1.876, 0.023, 0.028, 6).rotation.z = Math.PI / 2;
    }
    // Steel loop over the rear chamfer, anchored in two distinct saddles.
    for (const yy of [1.113, 1.762]) {
      rod(
        g,
        graphite,
        0.032,
        [s * 2.299, yy, 1.793],
        [s * 2.418, yy, 2.139],
        [s * 2.164, yy, 2.391],
        [s * 1.977, yy, 2.204],
      );
    }
    box(g, iron, s * 2.409, 1.431, 2.128, 0.042, 0.673, 0.043, 0);
    box(g, iron, s * 2.179, 1.431, 2.384, 0.042, 0.673, 0.043, 0);
    for (const offset of [-0.385, 0.385]) {
      rod(
        g,
        graphite,
        0.03,
        [x + offset, 2.443, -0.694],
        [x + offset, 2.628, -0.619],
        [x + offset, 2.632, 1.421],
        [x + offset, 2.39, 1.569],
      );
    }
    for (let i = 0; i < 8; i++) box(g, shadow, x, 2.488, 0.477 + i * 0.119, 0.632, 0.062, 0.074, 0.007);
    aerial(g, x, 2.476, 1.423, s > 0 ? 0.882 : 0.456);
    rod(
      g,
      black,
      0.035,
      [s * 2.29, 0.698, -0.622],
      [s * 2.387, 0.517, 0.377],
      [s * 2.332, 0.486, 1.712],
      [s * 1.784, 0.893, 2.256],
    );
  }
  number(g, 3, -2.531, 1.168, 0.345, 0.612);
  sensor(g, -1.571, 2.469, -0.241, olive);
  hatch(g, 0.346, 2.177, 0.88, khaki);
}
export function armor(base, head, caliber = 60) {
  const light = caliber < 50,
    heavy = caliber >= 150;
  const atlas = mountFor(caliber).name === 'Atlas';
  platform(base, light, heavy, atlas);
  if (atlas) atlasStation(head);
  else if (light) lightStation(head);
  else armoredStation(head, heavy);
  batch(base);
  batch(head);
}

export function barrelDetail(group, length, profile, caliber = 60, shape = 'taper') {
  const light = caliber < 50,
    heavy = caliber >= 150;
  const atlas = mountFor(caliber).name === 'Atlas';
  const paint = atlas ? khaki : heavy ? sand : olive;
  const radius = (atlas ? 0.235 : light ? 0.045 : heavy ? 0.136 : 0.083) + profile.r2 * 0.71;
  const bore = profile.rBore * 1.035;
  function band(z, w, r, m, b = r) {
    // Open annuli keep the axial passage clear even through overlapping collars.
    const half = w / 2;
    const front = Math.max(b, bore * 1.1);
    const back = Math.max(r, bore * 1.1);
    const bevel = Math.min(0.006, w * 0.09, (front - bore) * 0.22, (back - bore) * 0.22);
    const section = [
      [bore, -half],
      [front - bevel, -half],
      [front, -half + bevel],
      [back, half - bevel],
      [back - bevel, half],
      [bore, half],
    ];
    const points = section.map(([x, y]) => new T.Vector2(x, y));
    part(group, new T.LatheGeometry(points, 72), m, 0, 0, -z).rotation.x = Math.PI / 2;
  }
  const end = 0.6 + length;
  band(0.668, 0.972, radius * 1.82, graphite);
  if (light) {
    box(group, graphite, 0, 0.065, -0.119, 0.436, 0.318, 1.762, 0.018);
    box(group, shadow, 0, 0.251, -0.165, 0.39, 0.066, 1.461);
    for (let j = 0; j < 8; j++) box(group, iron, 0, 0.296, -0.145 - 0.068 * j, 0.252, 0.027, 0.04, 0.002);
  } else {
    const w = Math.max(0.43, radius * 1.28);
    box(group, paint, 0, 0, -0.599, w * 2, w * 1.73, 1.262, 0.132);
    for (let i = 0; i < 8; i++)
      band(1.192 + i * 0.045, 0.051, w * (0.85 - i * 0.034), i % 2 ? shadow : graphite, w * (0.836 - i * 0.037));
    band(1.54, 0.165, heavy ? radius * 1.79 : radius * 1.68, paint);
  }
  // Display skins cover the same axis span. Each section is normalized so
  // short and long barrels retain their silhouette and endpoint.
  function section(start, stop, from, to, material) {
    band(0.6 + (length * (start + stop)) / 2, length * (stop - start), radius * from, material, radius * to);
  }
  let tip = radius;
  if (shape === 'straight') {
    section(0, 1, 1.28, 1.28, paint);
    for (const k of [0.54, 0.91]) section(k, k + 0.025, 1.31, 1.31, graphite);
    section(0.94, 0.959, 1.31, 1.31, iron);
    band(end + 0.076, 0.152, radius * 1.28, graphite);
  } else if (shape === 'stepped') {
    section(0, 0.55, 1.69, 1.69, paint);
    section(0.55, 0.81, 1.32, 1.32, graphite);
    section(0.81, 1, 0.91, 0.91, iron);
    section(0.514, 0.55, 1.754, 1.754, shadow);
    section(0.766, 0.81, 1.379, 1.379, paint);
    section(0.927, 1, 1.49, 1.49, graphite);
    band(end + 0.076, 0.152, radius * 1.49, graphite);
    band(end + 0.108, 0.052, radius * 1.52, iron);
  } else if (shape === 'light') {
    section(0, 0.51, 1.13, 0.658, iron);
    section(0.51, 1, 0.658, 0.655, graphite);
    for (const k of [0.52, 0.57, 0.62]) section(k, k + 0.018, 0.818, 0.818, paint);
    tip *= 0.65;
    band(end + 0.044, 0.216, tip * 1.19, iron);
  } else {
    section(0, 1, 1.19, 1, graphite);
    if (!light) {
      section(0.25, 0.613, 1.464, 1.28, paint);
      for (let i = 0; i < 3; i++)
        band(0.6 + length * (0.32 + i * 0.12), 0.043, radius * (1.51 - i * 0.039), shadow);
    }
    if (heavy) {
      section(0.604, 0.74, 1.52, 1.52, sand);
      band(0.6 + length * 0.739, 0.089, radius * 1.55, shadow, radius * 1.16);
    }
    if (atlas) {
      for (const k of [0.31, 0.578, 0.826]) band(0.6 + length * k, 0.098, radius * 1.531, oxide);
      band(end - 0.167, 0.572, radius * 1.347, graphite);
      band(end - 0.418, 0.068, radius * 1.363, iron);
    }
    band(end - 0.258, 0.092, radius * 1.11, iron);
    band(end - 0.033, 0.337, radius * 1.28, graphite);
    band(end + 0.13, 0.044, radius * 1.295, iron);
  }
  // Visible inset at the muzzle when orbiting into the front quarter.
  part(group, new T.TorusGeometry(bore * 1.05, Math.min(0.009, bore * 0.044), 12, 96), iron, 0, 0, -end - 0.151);
  const inner = [new T.Vector2(bore, 0), new T.Vector2(bore, -end - 0.152)];
  part(group, new T.LatheGeometry(inner, 72), boreLining, 0, 0, 0).rotation.x = Math.PI / 2;
  batch(group);
}
