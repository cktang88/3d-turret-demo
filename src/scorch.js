import * as T from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

// Clip soot to the struck triangles. Keep decals outside the collision tree.
export function scorchMarks(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'),
    pixels = ctx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const x = (i % 128) - 64,
      y = Math.floor(i / 128) - 64;
    const a = Math.atan2(y, x),
      r = Math.hypot(x, y) / (52 + 5 * Math.sin(a * 11) + 4 * Math.sin(a * 29));
    const chip = Math.random();
    const value = r < 0.21 ? 5 : r < 0.31 ? 80 + 140 * chip : 23 + 26 * chip;
    const opacity = (1 - T.MathUtils.smoothstep(r, 0.2, 1)) * (r < 0.31 ? 1 : 0.38 + chip * 0.62);
    pixels.data.set([value, value * 0.84, value * 0.7, 255 * opacity], 4 * i);
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const marks = new T.Group();
  scene.add(marks);
  function removeFirst() {
    const mesh = marks.children[0];
    marks.remove(mesh);
    mesh.geometry.dispose();
  }
  return {
    add({ object, point, normal }, size) {
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), normal);
      const decal = new DecalGeometry(
        object,
        point,
        new T.Euler().setFromQuaternion(q),
        new T.Vector3(size, size, size * 0.4),
      );
      decal.translate(normal.x * 0.008, normal.y * 0.008, normal.z * 0.008);
      marks.add(new T.Mesh(decal, material));
      if (marks.children.length > 128) removeFirst();
    },
    clear() {
      while (marks.children.length) removeFirst();
    },
  };
}
