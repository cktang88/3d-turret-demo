import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const states = new WeakMap();
const rubbleStone = new T.IcosahedronGeometry(0.6, 0);
const steelPlate = new T.BoxGeometry().toNonIndexed();
const clamp = T.MathUtils.clamp;

// A stable irregular fracture field for each bay, independent of frame rate.
function noise(seed) {
  const f = Math.sin(seed * 17.31 + 4.3) * 19406;
  return f - Math.floor(f);
}

function mound(group, center, width, height, seed) {
  const chunks = [];
  const brick = group.name === 'depot';
  const color = new T.Color();
  const matrix = new T.Matrix4();
  const point = new T.Vector3(),
    scale = new T.Vector3(),
    spin = new T.Quaternion();
  for (let i = 0; i < 34; i++) {
    const key = seed * 97 + i * 13;
    const r = Math.sqrt(noise(key));
    const a = i * 2.4 + seed;
    const span = width * (0.036 + 0.18 * (1 - r) + 0.065 * noise(key + 1));
    const beam = i % 14 === 0;
    const plate = i % 5 === 0;
    const geo = (beam || plate ? steelPlate : rubbleStone).clone();
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    color.set(beam ? 0x493f37 : brick && i % 3 ? 0x984c32 : 0xb2a08b).multiplyScalar(0.3 + 0.7 * noise(key + 2));
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j),
        z = pos.getZ(j);
      const f = beam ? 1 : 1 + 0.23 * Math.sin(12 * x + 25 * y - 14 * z + key);
      pos.setXYZ(j, x * f, y * f, z * f);
      color.toArray(colors, j * 3);
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    point.set(
      Math.cos(a) * r * width * 0.75,
      Math.max(0.03, height * (1 - r) * 0.72 - span * 0.14),
      Math.sin(a) * r * width * 0.68,
    );
    scale.set(span * (beam ? 4 : 1.32), beam ? 0.12 : plate ? span * 0.27 : span, beam ? 0.17 : span);
    spin.setFromEuler(new T.Euler(noise(key + 3) * 2, a, (noise(key + 4) - 0.5) * (beam ? 0.76 : 1.8)));
    geo.applyMatrix4(matrix.compose(point, spin, scale));
    geo.computeVertexNormals();
    chunks.push(geo);
  }
  const debris = new T.Mesh(
    mergeGeometries(chunks),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  );
  debris.position.copy(center);
  debris.position.y = -height * 1.9;
  debris.castShadow = debris.receiveShadow = true;
  debris.name = 'broken masonry';
  group.add(debris);
  return debris;
}

function pose(section, part, t) {
  const angle = part.rotation.clone().slerp(part.endRotation, t);
  const offset = part.start.clone().lerp(part.end, t).sub(part.center.clone().applyQuaternion(angle));
  for (const mesh of section.meshes) {
    mesh.quaternion.copy(angle);
    mesh.position.copy(offset);
  }
}

export function damageBuilding(target, localPoint, severity, destroyed) {
  const group = target.group;
  const sections = group.userData.sections;
  if (!sections) return;
  let state = states.get(group);
  if (!state) {
    state = { active: new Map(), loss: new Map() };
    states.set(group, state);
  }
  const tower = target.kind === 'tower';
  const bunker = target.kind === 'bunker';
  const damage = clamp(1 - target.hp / target.maxHp, 0, 1);
  const foundation = { tower: 0.84, hangar: 0.06, depot: 1.04, bunker: 0.56 }[target.kind];
  const radius = (bunker ? 2.3 : tower ? 3.6 : 6.1) * (0.6 + severity * 1.55 + damage * 0.52);
  const pivot = new T.Vector3();
  for (const [i, section] of sections.entries()) {
    if (section.role === 'foundation') continue;
    const roof = section.role === 'roof';
    const center = section.bounds.getCenter(new T.Vector3());
    const size = section.bounds.getSize(new T.Vector3());
    const distance = section.bounds.distanceToPoint(localPoint);
    const horizontal = Math.hypot(center.x - localPoint.x, center.z - localPoint.z);
    const support = roof && !tower && localPoint.y < center.y ? Math.max(0, horizontal - 2.7) : Infinity;
    const reach = Math.max(0, 1 - Math.min(distance, support) / radius);
    const prior = state.loss.get(section) || 0;
    if (prior >= 1 || (!destroyed && reach <= 0)) continue;
    const contribution = severity * (distance > radius ? 0.78 : 1.65) * reach;
    const loss = destroyed ? 1 : Math.min(1, prior + contribution);
    state.loss.set(section, loss);
    if (loss < 0.08) continue;
    const drop = loss >= 0.47 + noise(i) * 0.22 || destroyed;
    if (drop) state.loss.set(section, 1);
    const mesh = section.meshes[0];
    const start = center.clone().applyQuaternion(mesh.quaternion).add(mesh.position);
    const end = center.clone();
    const rotation = mesh.quaternion.clone();
    const toppling = section.face === 'east' || section.face === 'west';
    const dir = section.face === 'west' || section.face === 'north' ? -1 : 1;
    const amount = drop ? 1 : loss * loss * 0.68;
    const fall = (noise(i + 5) > 0.52 ? -1 : 1) * dir * amount;
    const isSlab = roof || size.y < 0.9;
    const angle = isSlab ? 0.24 + 0.24 * noise(i + 3) : 1.14 + 0.36 * noise(i + 7);
    const euler = new T.Euler(
      !toppling ? angle * fall : (noise(i + 2) - 0.5) * amount * 0.33,
      (noise(i + 9) - 0.5) * amount * 0.48,
      toppling ? -angle * fall : (noise(i + 4) - 0.5) * amount * 0.4,
    );
    const endRotation = new T.Quaternion().setFromEuler(euler);
    if (drop) {
      end.x += toppling ? fall * size.y * 0.36 : (noise(i + 1) - 0.5) * 2;
      end.z += !toppling && !isSlab ? fall * size.y * 0.36 : (noise(i + 6) - 0.5) * 2;
      if (tower) {
        const lean = center.y * 0.28;
        end.x += lean;
        end.z -= lean * 0.5;
      }
      end.y =
        foundation +
        (isSlab ? 0.73 : 0.24) +
        noise(i + 8) * (bunker ? 0.42 : 1.17) +
        (tower ? center.y * 0.06 : 0);
    } else {
      // A damaged bay bends toward the hit until its remaining supports fail.
      pivot.copy(center).sub(localPoint).setY(0).normalize();
      end.addScaledVector(pivot, amount * 0.58);
      end.y -= Math.min(0.36 * size.y + 0.5, center.y * 0.52) * amount;
    }
    const width = clamp(Math.max(size.x, size.z) * 0.84, 1.3, 5.8);
    const delay = destroyed
      ? distance * 0.018 + noise(i) * 0.18 + (roof ? 0.34 : 0)
      : Math.min(0.19, distance * 0.038);
    const time = drop ? 0.36 + Math.sqrt(Math.max(0, start.y - end.y) * 0.122) : 0.37;
    const height = Math.min(1.84, width * 0.39);
    state.active.set(section, {
      start,
      end,
      center,
      rotation,
      endRotation,
      time,
      age: -delay,
      drop,
      height,
      width,
      index: i,
    });
  }
}

export function updateBuilding(target, dt) {
  const group = target.group;
  const state = states.get(group);
  if (!state?.active.size) return;
  let dust;
  for (const [section, part] of state.active) {
    part.age += dt;
    if (part.age <= 0) continue;
    const t = clamp(part.age / part.time, 0, 1);
    const progress = part.drop ? t * t : t * (2 - t);
    pose(section, part, progress);
    if (t < 1) continue;
    if (part.drop) {
      if (!part.heap) {
        const foot = part.end.clone();
        foot.y = 0;
        part.heap = mound(group, foot, part.width, part.height, part.index);
        (dust ??= []).push(foot);
      }
      const settle = clamp((part.age - part.time) / 0.32, 0, 1);
      part.heap.position.y = -part.height * 1.9 * (1 - settle) ** 2;
      if (settle < 1) continue;
    }
    state.active.delete(section);
  }
  group.updateMatrixWorld(true);
  target.bounds?.setFromObject(group);
  return dust;
}
