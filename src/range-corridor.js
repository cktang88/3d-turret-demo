import * as T from 'three';

// The same centerline and station spacing are used by the ground shader.
export const serviceX = (z) => 0.24 * z - 186 + 52 * Math.sin(z * 0.003);
export const stationSpacing = 1180;
export const stationStart = 490;

// Sparse desert thorn trees. Two intersecting cards share an alpha-tested
// branch atlas. Variation in crown width, color and angle breaks up rows.
export function scrubBelt(height) {
  let seed = 38103;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  function fork(x, y, a, size, level) {
    const u = x + Math.sin(a) * size,
      v = y - Math.cos(a) * size;
    ctx.strokeStyle = '#554437';
    ctx.lineWidth = 0.85 + level * level * 0.39;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
    if (level > 0) {
      for (const sign of [-1, 1])
        fork(u, v, a * 0.78 + sign * (0.1 + random() * 0.86), size * (0.65 + 0.19 * random()), level - 1);
    }
    if (level <= 2)
      for (let i = 0; i < 19; i++) {
        const dy = random() * 48 - 24;
        ctx.fillStyle = dy > 7 ? '#535035' : random() < 0.48 ? '#898152' : '#a3965f';
        ctx.fillRect(u + random() * 72 - 36, v + dy, 2 + random() * 7, 1 + random() * 6);
      }
  }
  for (let j = -2; j <= 2; j++) fork(256, 384, j * 0.56, 66 + 22 * random(), 6);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const geometry = new T.PlaneGeometry(1.333, 1).translate(0, 0.5, 0);
  const material = new T.MeshLambertMaterial({ map, alphaTest: 0.38, side: T.DoubleSide });
  const trees = new T.InstancedMesh(geometry, material, 10400);
  const tmp = new T.Object3D(),
    tint = new T.Color();
  let count = 0;
  for (let i = 0; i < 780; i++) {
    const z = i < 54 ? random() * 330 - 274 : -random() * 29500;
    const x = i < 54 ? random() * 430 - 168 : serviceX(z) + (random() - 0.5) * 1550;
    for (let j = 0; j < 6; j++) {
      const u = x + random() * 65 - 32,
        v = z + random() * 33 - 16;
      if (
        Math.hypot(u, v) < 47 ||
        Math.abs(u - serviceX(v)) < 13 ||
        Math.abs(u + 0.65 * v + 48 * Math.sin(0.005 * v) - 33) < 10
      )
        continue;
      const h = 0.87 + random() ** 2 * 2.7;
      tmp.position.set(u, height(u, v) - 0.16, v);
      tmp.rotation.y = random() * Math.PI;
      tmp.scale.set(h * (0.8 + random() * 0.65), h, 1);
      tint.setScalar(0.65 + random() * 0.62);
      for (let k = 0; k < 2; k++) {
        tmp.rotation.y += Math.PI / 2;
        tmp.updateMatrix();
        trees.setMatrixAt(count, tmp.matrix);
        trees.setColorAt(count++, tint);
      }
    }
  }
  trees.count = count;
  return trees;
}
