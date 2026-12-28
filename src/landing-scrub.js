import * as T from 'three';
import { serviceX } from './range-corridor.js';

// Reuse the corridor thorn atlas at several scales, with scanned shrubs in
// the foreground. Cells own their seeds, so nearby shots share the same grove.
export function landingScrub(height, belt, plant, rock, original) {
  const group = new T.Group();
  const tmp = new T.Object3D();
  const color = new T.Color();
  const step = 28,
    radius = 7;
  const capacity = (2 * radius + 1) ** 2 * 9;
  function batch(source, count) {
    const mesh = new T.InstancedMesh(source.geometry, source.material, count);
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  }
  const thorn = batch(belt, capacity * 3);
  const boulders = batch(rock.children[0], 64);
  const bushes = plant.children.map((mesh) => batch(mesh, 64));
  // Outside the gun's shadow frustum, project the same branch silhouettes
  // down the sun vector. Only the flat basin receives these contact shadows.
  const shade = batch(
    {
      geometry: belt.geometry,
      material: new T.MeshBasicMaterial({
        map: belt.material.map,
        color: 0x100e10,
        transparent: true,
        opacity: 0.61,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    },
    capacity,
  );
  const add = (mesh) => {
    tmp.updateMatrix();
    mesh.setMatrixAt(mesh.count, tmp.matrix);
    mesh.setColorAt(mesh.count++, color);
  };
  let cellX, cellZ;
  function populate(cx, cz) {
    cellX = cx;
    cellZ = cz;
    for (const mesh of group.children) mesh.count = 0;
    for (let i = -radius; i <= radius; i++) {
      for (let j = -radius; j <= radius; j++) {
        const u = cx + i,
          v = cz + j;
        let seed = Math.imul(u, 73856093) ^ Math.imul(v, 19349663);
        const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        const x0 = step * (u + random()),
          z0 = step * (v + random());
        const mature = random() ** 2 * 2.4;
        const near = Math.abs(i) <= 2 && Math.abs(j) <= 2;
        for (let k = 0; k < 9; k++) {
          const x = x0 + (random() - 0.5) * 31,
            z = z0 + (random() - 0.5) * 24;
          const size = random(),
            angle = random() * Math.PI;
          const width = 0.78 + random() * 0.49;
          color.setScalar(0.54 + random() * 0.61);
          if (
            Math.hypot(x, z) < 47 ||
            Math.abs(x - serviceX(z)) < 9 ||
            Math.abs(x + 0.65 * z + 48 * Math.sin(0.005 * z) - 33) < 9 ||
            Math.abs(
              x + Math.sin(0.0027 * z) * 136 + Math.sin(0.00071 * z) * 300 + Math.sin(0.011 * z) * 18 - 70,
            ) < 8
          )
            continue;
          const y = height(x, z);
          if (Math.abs(y - original(x, z)) > 0.02) continue;
          const h = k < mature ? 3.1 + size * 4.3 : 0.55 + size ** 2 * 1.65;
          tmp.position.set(x, y - 0.08, z);
          if (near && k === 6) {
            const r = (0.24 + 0.64 * size) / boulders.geometry.boundingSphere.radius;
            tmp.rotation.set(0.3, angle, 0);
            tmp.scale.set(r, r * 0.72, r);
            add(boulders);
            continue;
          }
          if (near && k >= 7) {
            tmp.rotation.set(0, angle, 0);
            tmp.scale.setScalar(h * 0.79);
            add(bushes[(k + Math.abs(u + v)) % bushes.length]);
          } else {
            tmp.scale.set(h * width, h, 1);
            for (let card = 0; card < 3; card++) {
              tmp.rotation.set(0.19, angle + (card * 2 * Math.PI) / 3, 0, 'YXZ');
              add(thorn);
            }
          }
          if (Math.abs(y) < 0.001) {
            tmp.position.y = 0.025;
            tmp.rotation.set(-Math.PI / 2, Math.atan2(19, 4), 0, 'YXZ');
            tmp.scale.set(width * h, h * 3.3, 1);
            add(shade);
          }
        }
      }
    }
    for (const mesh of group.children) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  group.visible = false;
  function update(point, camera) {
    group.visible = !!point && camera.position.distanceToSquared(point) < 4800 ** 2;
    if (!group.visible) return;
    const x = Math.floor(point.x / step),
      z = Math.floor(point.z / step);
    // Retain the same foreground meshes if the impact is across a cell edge.
    if (cellX === undefined || Math.abs(cellX - x) > 1 || Math.abs(cellZ - z) > 1) populate(x, z);
  }
  return {
    group,
    update,
    invalidate() {
      cellX = undefined;
    },
  };
}
