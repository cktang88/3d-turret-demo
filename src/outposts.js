import { serviceX, stationSpacing, stationStart } from './range-corridor.js';
import * as T from 'three';

// Repeated range landmarks give the chase camera scale and parallax.
export function outposts(height) {
  const group = new T.Group();
  const instances = [],
    tmp = new T.Object3D(),
    up = new T.Vector3(0, 1, 0);
  const steel = 0x564f45,
    zinc = 0xb5a996,
    red = 0x9b4d32,
    shade = 0x272828;
  function panel(x, y, z, w, h, d, c) {
    tmp.position.set(x, y, z);
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(w, h, d);
    tmp.updateMatrix();
    instances.push([tmp.matrix.clone(), c]);
  }
  function beam(a, b, g, c) {
    const vector = b.clone().sub(a);
    tmp.position.lerpVectors(a, b, 0.5);
    tmp.scale.set(g, vector.length(), g);
    tmp.quaternion.setFromUnitVectors(up, vector.normalize());
    tmp.updateMatrix();
    instances.push([tmp.matrix.clone(), c]);
  }
  function mast(x, z, h) {
    const y = height(x, z);
    const tiers = 11;
    const corner = (i, j) => {
      const width = h * (0.079 - (0.055 * i) / tiers);
      return new T.Vector3(
        x + width * (j < 2 ? 1 : -1),
        y + (i * h) / tiers,
        z + width * ((j + 1) % 4 < 2 ? 1 : -1),
      );
    };
    for (let i = 0; i < tiers; i++) {
      const color = i > 6 && i % 2 ? red : steel;
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4;
        beam(corner(i, j), corner(i + 1, j), h * 0.009, color);
        beam(corner(i, j), corner(i, k), h * 0.005, color);
        beam(corner(i, i % 2 ? j : k), corner(i + 1, i % 2 ? k : j), h * 0.0045, color);
      }
    }
    panel(x, y + h, z, h * 0.11, h * 0.022, h * 0.11, steel);
    panel(x, y + h * 1.07, z, 0.29, h * 0.19, 0.29, red);
    panel(x - h * 0.045, y + h * 0.91, z, h * 0.047, h * 0.11, h * 0.038, zinc);
    panel(x + h * 0.06, y + h * 0.85, z, h * 0.06, h * 0.065, h * 0.028, zinc);
  }
  function shed(x, z, w, d, h, c) {
    const y = height(x, z);
    panel(x, y + h * 0.4, z, w, h * 1.2, d, c);
    panel(x, y + h, z, w + 1, 0.35, d + 1, zinc);
    panel(x, y + h * 0.38, z + d * 0.5, w * 0.44, h * 0.76, 0.3, shade);
    panel(x - w * 0.5, y + h * 0.66, z, 0.24, h * 0.27, d * 0.72, shade);
    for (let i = 0; i < 8; i++) panel(x - w * 0.51, y + h * 0.5, z + (d * (i - 3.5)) / 8, 0.25, h, 0.23, steel);
    panel(x + w * 0.2, y + h + 0.55, z + 1, 2, 0.8, 3, steel);
  }
  for (const [x, z, h] of [
    [203, -406, 44],
    [493, -196, 36],
    [688, -900, 57],
    [-413, -570, 52],
    [-830, -3410, 56],
    [840, -4950, 45],
    [-1830, -6500, 48],
    [240, -10600, 61],
    [3140, -15400, 73],
    [-3100, -21700, 48],
    [-8300, -26500, 43],
  ]) {
    mast(x, z, h);
    shed(x - 40, z + 10, 28, 19, 7, 0xb29472);
    shed(x + 45, z - 20, 17, 31, 5, 0x8c7762);
    for (let i = 0; i < 6; i++) {
      const u = x + 19 + i * 3,
        v = z + 19 + Math.sin(i) * 1.5;
      panel(u, height(u, v) + 1.5, v, 2.7, 3, 8, [steel, red, zinc][i % 3]);
    }
  }
  for (let i = 0; i < 304; i++) {
    const z = -105 - i * 96;
    const x = 83 - Math.sin(0.0027 * z) * 136 - Math.sin(0.00071 * z) * 300 - Math.sin(0.011 * z) * 18;
    const y = height(x, z);
    panel(x, y + 6.5, z, 0.38, 13, 0.38, steel);
    panel(x, y + 12, z, 5, 0.32, 0.37, steel);
  }
  // Raised black and white survey boards and red-tipped delineators.
  function board(x, z, size) {
    const y = height(x, z);
    for (const side of [-1, 1])
      panel(x + side * size * 0.34, y + size * 0.58, z, size * 0.056, size * 1.25, 0.18, steel);
    panel(x, y + size, z, size, size, 0.22, 0xe0d8bd);
    for (const side of [-1, 1])
      panel(x + side * 0.25 * size, y + size * (1 + side * 0.25), z + 0.13, size * 0.5, size * 0.5, 0.08, shade);
    panel(x, y + size * 1.55, z, size * 1.12, size * 0.09, 0.26, red);
  }
  board(14, -47, 2.2);
  board(62, -58, 2.4);
  for (let i = 0; i < 25; i++) {
    const z = -stationStart - i * stationSpacing,
      x = serviceX(z);
    if (i % 3 !== 1) mast(x - 88, z, 28 + (i % 5) * 6);
    shed(x - 46, z + 14, 19 + (i % 3) * 5, 12, 5, i % 2 ? 0x998875 : 0xb0a38d);
    if (i % 2) shed(x - 64, z - 21, 37, 15, 7, 0xa18c72);
    board(x + 17, z, 5);
    for (let j = 0; j < 12; j++) {
      const v = z + (j * stationSpacing) / 12,
        u = serviceX(v) + 10,
        y = height(u, v);
      panel(u, y + 1.3, v, 0.32, 2.8, 0.32, zinc);
      panel(u, y + 2.61, v, 0.34, 0.47, 0.34, red);
      if (j % 4 === 0) {
        const a = u - 24,
          b = height(a, v);
        panel(a, b + 4, v, 0.35, 8, 0.35, steel);
        panel(a, b + 8, v, 3, 0.24, 0.32, steel);
        panel(a + 1, b + 8.6, v, 1.2, 0.92, 2, zinc);
        panel(a + 1, b + 8.6, v + 1.1, 0.75, 0.66, 0.23, shade);
        panel(a - 1, b + 10, v, 0.12, 4, 0.12, red);
      }
    }
  }
  const boxes = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.77 }),
    instances.length,
  );
  instances.forEach(([matrix, color], i) => {
    boxes.setMatrixAt(i, matrix);
    boxes.setColorAt(i, new T.Color(color));
  });
  group.add(boxes);
  return group;
}
