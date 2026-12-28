import * as T from 'three';
import { openGround } from './range-corridor.js';

// Fade each plant independently of the CPU's streaming boundary. Ordered
// coverage preserves depth testing for overlapping alpha-cutout branches.
function fading(source, end) {
  const mat = source.clone();
  mat.customProgramCacheKey = () => 'scrub-' + end;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float cover;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float reach = ${end.toFixed(1)} * (.78 + .18*instanceColor.r);
      float d = distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz);
      cover = 1. - smoothstep(.51*reach, reach, d);
      if (cover <= 0.) transformed *= 0.;
    `,
      );
    shader.fragmentShader =
      'varying float cover;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
      #include <alphatest_fragment>
      float threshold = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if (cover <= threshold) discard;
    `,
      );
  };
  return mat;
}

export function landingScrub(height, belt, plant, rock, original, disturbed) {
  const group = new T.Group();
  const tmp = new T.Object3D(),
    color = new T.Color();
  const projected = {
    geometry: belt.geometry,
    material: new T.MeshBasicMaterial({
      map: belt.material.map,
      color: 0x100e10,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  };

  // Reuse a bank of rotated branch cards and one sun projection.
  // No trigonometry or quaternion updates per card while streaming.
  const directions = Array.from({ length: 96 }, (_, i) =>
    new T.Matrix4().makeRotationFromEuler(new T.Euler(0.19, (i * Math.PI) / 64, 0, 'YXZ')),
  );
  const projection = new T.Matrix4().makeRotationFromEuler(new T.Euler(-Math.PI / 2, Math.atan2(19, 4), 0, 'YXZ'));
  function add(mesh, basis) {
    if (basis) tmp.matrix.copy(basis).scale(tmp.scale).setPosition(tmp.position);
    else tmp.updateMatrix();
    mesh.setMatrixAt(mesh.count, tmp.matrix);
    mesh.setColorAt(mesh.count++, color);
  }

  // Independent, overlapping size classes. Their combined density declines
  // with distance. Moving the cache never swaps the species at a given root.
  function layer(step, end, size, seedOffset) {
    const detail = size === 0;
    const margin = step * 1.65;
    const cells = Math.ceil((end + margin) / step) + 1;
    const capacity = (2 * cells + 1) ** 2;
    const meshes = [];
    function batch(source, n) {
      const mesh = new T.InstancedMesh(source.geometry, fading(source.material, end), capacity * n);
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.boundingSphere = new T.Sphere();
      meshes.push(mesh);
      group.add(mesh);
      return mesh;
    }
    const bushes = detail && plant.children.map((m) => batch(m, 1));
    const boulders = detail && batch(rock.children[0], 1);
    const thorn = !detail && batch(belt, size * 2);
    const shade = batch(projected, detail ? 2 : size);
    let lastX, lastZ;
    function populate(xc, zc) {
      lastX = xc;
      lastZ = zc;
      for (const mesh of meshes) mesh.count = 0;
      const cx = Math.floor(xc / step),
        cz = Math.floor(zc / step);
      for (let i = cx - cells; i <= cx + cells; i++)
        for (let j = cz - cells; j <= cz + cells; j++) {
          let seed = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ seedOffset;
          const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
          const x0 = step * (i + random()),
            z0 = step * (j + random());
          if ((x0 - xc) ** 2 + (z0 - zc) ** 2 > (end + margin + step * 0.65) ** 2) continue;
          const count = detail ? 3 : Math.ceil(random() ** 1.3 * size);
          for (let k = 0; k < count; k++) {
            const x = x0 + (random() - 0.5) * step * 1.04,
              z = z0 + (random() - 0.5) * step * 0.71;
            const variation = random(),
              angle = random() * Math.PI,
              width = 0.73 + random() * 0.58;
            color.setScalar(0.53 + random() * 0.65);
            if ((x - xc) ** 2 + (z - zc) ** 2 > (end + margin) ** 2 || !openGround(x, z)) continue;
            // The inner range is flat beyond the near pad. Skip expensive
            // relief samples here, especially while streaming during flight.
            const flat = z < -490 && z > -30350 && Math.abs(x) < -0.35 * z;
            const y = flat ? 0 : original(x, z);
            if (Math.abs(y) > 22) continue;
            if (disturbed ? disturbed(x, z, 0.38) : Math.abs(height(x, z) - y) > 0.02) continue;
            const h =
              size === 3
                ? 3.4 + variation * 4
                : !detail && k === 0
                  ? 1.6 + variation * 3.8
                  : 0.54 + variation ** 2 * 1.62;
            tmp.position.set(x, y - 0.08, z);
            if (detail && k === 2) {
              const r = (0.24 + 0.64 * variation) / boulders.geometry.boundingSphere.radius;
              tmp.rotation.set(0.3, angle, 0);
              tmp.scale.set(r, r * 0.72, r);
              add(boulders);
              continue;
            }
            if (detail) {
              tmp.rotation.set(0, angle, 0);
              tmp.scale.setScalar(h * 0.79);
              add(bushes[(k + Math.abs(i + j)) % bushes.length]);
            } else {
              tmp.scale.set(h * width, h, 1);
              const direction = Math.floor((angle * 64) / Math.PI);
              add(thorn, directions[direction]);
              add(thorn, directions[direction + 32]);
            }
            // This circle encloses the full projected card, from trunk
            // to canopy. Don't let it bridge depressions or the crater rim.
            if (flat && !disturbed?.(x - 1.615 * h, z + 0.34 * h, 1.88 * h)) {
              tmp.position.y = 0.024;
              tmp.scale.set(width * h, h * 3.3, 1);
              add(shade, projection);
            }
          }
        }
      for (const mesh of meshes) {
        mesh.boundingSphere.center.set(xc, 0, zc);
        mesh.boundingSphere.radius = end + margin + 60;
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
          if (!attr || !mesh.count) continue;
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, mesh.count * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    }
    return {
      update({ x, y, z }) {
        const visible = Math.abs(y) < end + 24;
        if (visible && (lastX === undefined || Math.hypot(x - lastX, z - lastZ) > margin)) populate(x, z);
        for (const mesh of meshes) mesh.visible = visible && mesh.count > 0;
      },
      invalidate() {
        lastX = undefined;
      },
    };
  }
  const layers = [layer(32, 124, 0, 171), layer(37, 510, 7, 319), layer(126, 1820, 3, 533)];
  return {
    group,
    update(_point, camera) {
      for (const l of layers) l.update(camera.position);
    },
    invalidate() {
      for (const l of layers) l.invalidate();
    },
  };
}
