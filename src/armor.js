import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Display variants share the simulated pivot. None of their mesh dimensions
// participates in the flight or drive calculations.
export function turretName(caliber = 60) {
  return caliber < 50 ? 'Kestrel RWS' : caliber < 150 ? 'Jackal IFV' : 'Goliath SP';
}

// A single deterministic paint finish for all of the painted parts. Coarse
// stains are followed by scratches, grit and shallow chips in the coating.
function finish() {
  let seed = 708;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const c = document.createElement('canvas');
  c.width = c.height = 768;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e6e4df';
  ctx.fillRect(0, 0, 768, 768);
  for (let i = 0; i < 86000; i++) {
    const x = rand() * 768,
      y = rand() * 768;
    ctx.fillStyle = rand() < 0.34 ? '#fff' : '#392e21';
    if (i < 2700) {
      ctx.globalAlpha = rand() * 0.04;
      ctx.beginPath();
      ctx.ellipse(x, y, rand() * 35, rand() * 82, rand() * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = rand() * 0.48;
      ctx.fillRect(x, y, 0.3 + rand() * 1.9, i % 55 === 0 ? rand() * 38 : rand() * 2.45);
    }
  }
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
const map = finish();
function coat(color, metalness = 0.18, roughness = 0.76) {
  return new T.MeshStandardMaterial({ color, metalness, roughness, map, bumpMap: map, bumpScale: 0.002 });
}
const olive = coat('#939073'),
  khaki = coat('#b2a582'),
  sand = coat('#c1ab83'),
  shadow = coat('#535342'),
  graphite = coat('#363637', 0.65, 0.56),
  iron = coat('#858482', 0.77, 0.48),
  rim = coat('#b0ac98', 0.56, 0.5),
  black = coat('#161719', 0.21, 0.83),
  concrete = coat('#958871', 0, 0.92);
const glass = new T.MeshStandardMaterial({
  color: '#123237',
  roughness: 0.13,
  metalness: 0.31,
  emissive: '#09232a',
});
const red = new T.MeshStandardMaterial({ color: '#902812', metalness: 0.31, roughness: 0.37 });
function part(g, geo, m, x, y, z) {
  const obj = new T.Mesh(geo, m);
  obj.position.set(x, y, z);
  obj.castShadow = obj.receiveShadow = true;
  g.add(obj);
  return obj;
}
function box(g, m, x, y, z, w, h, d, r = 0.012) {
  return part(g, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
}
function disc(g, m, x, y, z, r, h, n = 36, b = r) {
  return part(g, new T.CylinderGeometry(r, b, h, n), m, x, y, z);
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
    opacity: 0.75,
    depthWrite: false,
    roughness: 0.89,
  });
}
const markings = [stencil('K-14'), stencil('J-27'), stencil('G-08')];
function number(g, id, x, y, z, w, angle = -Math.PI / 2) {
  part(g, new T.PlaneGeometry(w, w * 0.41), markings[id], x, y, z).rotation.y = angle;
}

function platform(base, light, heavy) {
  const r = light ? 1.08 : heavy ? 2.03 : 1.8;
  // A chamfered concrete emplacement with tie-down plates at the corners.
  const edge = r + 0.243,
    cut = edge * 0.52;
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
  box(g, shadow, x, y + 0.327, z, 0.43, 0.36, 0.37, 0.046);
  box(g, m, x, y + 0.34, z, 0.403, 0.36, 0.4, 0.026);
  box(g, m, x, y + 0.523, z - 0.04, 0.466, 0.038, 0.52, 0.006);
  for (const s of [-1, 1]) {
    disc(g, graphite, x + s * 0.22, y + 0.34, z, 0.115, 0.065, 32).rotation.z = Math.PI / 2;
    disc(g, iron, x + s * 0.26, y + 0.34, z, 0.09, 0.015, 28).rotation.z = Math.PI / 2;
    box(g, black, x, y + 0.35, z + s * 0.202, 0.33, 0.205, 0.046);
    box(g, glass, x, y + 0.35, z + s * 0.229, 0.282, 0.144, 0.016);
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
// Clipped glacis, tapered appliqué panels and a low roof on the IFV variant.
// The heavy housing has a long rear bustle and taller, steep-sided armor.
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
          disc(g, rim, x + s * 0.192, y, z, 0.024, 0.024, 6).rotation.z = Math.PI / 2;
        }
      const center = (lo + hi) / 2;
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
  // Periscope brow on the forward roof.
  box(g, graphite, -0.649, top + 0.162, -0.689, 0.672, 0.233, 0.43, 0.018);
  box(g, glass, -0.649, top + 0.181, -0.917, 0.53, 0.129, 0.044);
  box(g, paint, -0.649, top + 0.303, -0.728, 0.728, 0.052, 0.597);
  box(g, paint, -0.988, top + 0.154, -0.719, 0.045, 0.247, 0.514);
  for (let i = 0; i < 8; i++) box(g, shadow, -0.649, top + 0.1 + i * 0.019, -0.469, 0.38, 0.011, 0.033, 0);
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
export function armor(base, head, caliber = 60) {
  const light = caliber < 50,
    heavy = caliber >= 150;
  platform(base, light, heavy);
  if (light) lightStation(head);
  else armoredStation(head, heavy);
  batch(base);
  batch(head);
}

export function barrelDetail(group, length, profile, caliber = 60) {
  const light = caliber < 50,
    heavy = caliber >= 150;
  const paint = heavy ? sand : olive;
  const radius = (light ? 0.045 : heavy ? 0.136 : 0.083) + profile.r2 * 0.71;
  function band(z, w, r, m, b = r) {
    disc(group, m, 0, 0, -z, r, w, 44, b).rotation.x = Math.PI / 2;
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
  band(0.6 + length / 2, length, radius * 1.19, graphite, radius);
  const sleeve = length * 0.41;
  if (!light) {
    band(1.22 + sleeve / 2, sleeve, radius * 1.464, paint, radius * 1.28);
    for (let i = 0; i < 3; i++) band(1.61 + i * sleeve * 0.24, 0.043, radius * (1.51 - i * 0.039), shadow);
  }
  if (heavy) {
    band(0.6 + length * 0.672, length * 0.136, radius * 1.52, sand);
    band(0.6 + length * 0.739, 0.089, radius * 1.55, shadow, radius * 1.16);
  }
  band(end - 0.258, 0.092, radius * 1.11, iron);
  band(end - 0.033, 0.337, radius * 1.28, graphite);
  band(end + 0.13, 0.044, radius * 1.295, iron);
  band(end + 0.153, 0.012, radius * 0.886, black);
  batch(group);
}
