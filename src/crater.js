import * as T from 'three';

// The terrain remains intact. A dark floor, steep inner wall and broken
// raised berm give the impression of depth, even from a grazing angle.
const sectors = 88;
const rings = [
  // radial distance, relief, soil color, opacity
  [0, 0, 0x171111, 1],
  [0.29, 0.008, 0x1b1411, 1],
  [0.55, 0.021, 0x261912, 1],
  [0.71, 0.085, 0x37241a, 1],
  [0.82, 0.28, 0x543424, 1],
  [0.94, 0.71, 0x896143, 1],
  [1.04, 0.62, 0x996f4c, 1],
  [1.15, 0.31, 0x705037, 1],
  [1.31, 0.1, 0x573c2b, 0.83],
  [1.53, 0.015, 0x593e2d, 0.44],
  [1.84, 0, 0x785844, 0],
];

export function createCrater(scene, height) {
  const pool = [];
  let cursor = 0;
  const soil = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    transparent: true,
    flatShading: true,
  });
  const rubble = new T.IcosahedronGeometry(1, 0);
  const dust = new T.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const tmp = new T.Object3D();
  const tint = new T.Color();

  function allocate() {
    const geometry = new T.BufferGeometry();
    const n = sectors * rings.length;
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 4), 4));
    const faces = [];
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < sectors; i++) {
        const a = j * sectors + i,
          b = j * sectors + ((i + 1) % sectors);
        if (j > 0) faces.push(a, b, a + sectors);
        faces.push(b, b + sectors, a + sectors);
      }
    }
    geometry.setIndex(faces);
    const scar = new T.Mesh(geometry, soil);
    scar.renderOrder = -1;
    const chips = new T.InstancedMesh(rubble, dust, 176);
    scar.add(chips);
    scene.add(scar);
    return { scar, chips };
  }

  function show(point, velocity, { radius, depth, stretch }) {
    const { scar, chips } = (pool[cursor] ??= allocate());
    cursor = (cursor + 1) % 8;
    scar.visible = true;
    const yaw = Math.atan2(velocity.x, velocity.z);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    scar.position.set(point.x, height(point.x, point.z), point.z);
    scar.rotation.y = yaw;
    const ground = (x, z) => height(point.x + x * c + z * s, point.z + z * c - x * s) - scar.position.y;
    let seed = Math.imul(Math.round(point.x * 100), 73856093) ^ Math.imul(Math.round(point.z * 100), 19349663);
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const { position, color } = scar.geometry.attributes;
    const offset = radius * (stretch - 1) * 0.43;
    for (let i = 0; i < sectors; i++) {
      const a = (i / sectors) * 2 * Math.PI;
      const x = Math.cos(a),
        z = Math.sin(a);
      const r = radius * (0.94 + 0.06 * Math.sin(a * 5) + 0.04 * Math.cos(a * 11) + 0.12 * random());
      const rim = depth * (0.62 + random() * 0.63) * (1 + 0.21 * Math.sin(8 * a) + 0.23 * z);
      rings.forEach(([distance, rise, shade, alpha], j) => {
        const k = j * sectors + i;
        const d = r * distance * (1 + (random() - 0.5) * (j > 7 ? 0.19 : 0.055));
        const u = d * x,
          v = offset + d * z * stretch;
        position.setXYZ(k, u, ground(u, v) + 0.035 + rim * rise * (0.77 + 0.46 * random()), v);
        tint.setHex(shade).multiplyScalar(j === 0 ? 1 : 0.57 + random() * 0.69);
        color.setXYZW(k, tint.r, tint.g, tint.b, alpha);
      });
    }
    position.needsUpdate = color.needsUpdate = true;
    scar.geometry.computeVertexNormals();
    scar.geometry.computeBoundingSphere();

    // Most displaced fragments collect against the lip, with a fan of
    // smaller pieces stretching out beyond the downrange side.
    for (let i = 0; i < chips.count; i++) {
      const a = random() * Math.PI * 2;
      const d = 1.04 + random() ** 3 * 1.96;
      const x = Math.cos(a) * d * radius;
      const z = offset + (Math.sin(a) * d + 0.37 * (d - 1)) * radius * stretch;
      const size = ((0.05 + 0.31 * random() ** 2) * depth) / d;
      tmp.position.set(x, ground(x, z) + size * 0.1, z);
      tmp.scale.set(size, size * (0.35 + random() * 0.54), size * (0.62 + random()));
      tmp.rotation.set(random(), random() * 6.28, random());
      tmp.updateMatrix();
      chips.setMatrixAt(i, tmp.matrix);
      chips.setColorAt(i, tint.setHex(0x805d43).multiplyScalar(0.34 + 0.88 * random()));
    }
    chips.instanceMatrix.needsUpdate = chips.instanceColor.needsUpdate = true;
    chips.computeBoundingSphere();
  }
  function clear() {
    for (const { scar } of pool) scar.visible = false;
    cursor = 0;
  }
  return { show, clear };
}
