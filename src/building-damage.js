import { crumbleWall } from './wall-failure.js';
import { buckleRoof } from './roof-failure.js';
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

// Expose ragged masonry at the surviving edges of a failed bay.
function fracture(group, sections, section, center, seed) {
  const side = section.face === 'east' || section.face === 'west';
  const axis = side ? 'z' : 'x';
  for (const sign of [-1, 1]) {
    const neighbor = sections.find((s) => {
      if (s.face !== section.face || s === section) return false;
      const delta = s.bounds.getCenter(new T.Vector3())[axis] - center[axis];
      return sign * delta > 2 && sign * delta < 6.5;
    });
    if (!neighbor) continue;
    const seam = Math.round((center[axis] + sign * 2.4) / (side ? 4.75 : 4.84)) * (side ? 4.75 : 4.84);
    const chunks = [];
    for (let row = 0; row < 42; row++) {
      const k = row + seed * 47 + sign;
      const length = 0.13 + noise(k) * 0.32 + 0.8 * Math.pow(Math.sin(row * 0.12 + seed), 6);
      const brick = new T.BoxGeometry(length, 0.165, 0.35 + noise(k + 43) * 0.16);
      brick.rotateZ((noise(k + 6) - 0.5) * 0.19);
      const coord = seam - sign * (length * 0.5 - 0.09);
      if (side) brick.rotateY(Math.PI * 0.5);
      brick.translate(
        side ? Math.sign(center.x) * 14.76 : coord,
        1.13 + row * 0.17,
        side ? coord : Math.sign(center.z) * 9.25,
      );
      chunks.push(brick);
    }
    const edge = new T.Mesh(
      mergeGeometries(chunks),
      new T.MeshStandardMaterial({ color: 0x85442c, roughness: 1 }),
    );
    edge.castShadow = edge.receiveShadow = true;
    edge.position.copy(neighbor.meshes[0].position);
    edge.quaternion.copy(neighbor.meshes[0].quaternion);
    group.add(edge);
    neighbor.meshes.push(edge);
  }
}

// The bounds include ladders and gutters. Use the actual low point of the
// rotated geometry so a thin sheet cannot stop in mid-air on an empty corner.
function groundHeight(section, center, rotation) {
  const up = new T.Vector3(0, 1, 0).applyQuaternion(rotation.clone().invert());
  let lowest = Infinity;
  for (const mesh of section.meshes) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      lowest = Math.min(lowest, up.x * p.getX(i) + up.y * p.getY(i) + up.z * p.getZ(i));
    }
  }
  return Number.isFinite(lowest) ? center.dot(up) - lowest : 0;
}

function pose(section, part, t) {
  const angle = part.rotation.clone().slerp(part.endRotation, t);
  // The cap tips as a unit. Its leading edges crumple only on touchdown.
  if (part.landing) angle.slerp(part.landing, T.MathUtils.smoothstep(t, 0.75, 1));
  const offset = part.start.clone().lerp(part.end, t).sub(part.center.clone().applyQuaternion(angle));
  if (part.hinge) {
    // Rotate the observation deck as one assembly until the shaft shears off.
    const arc = part.hinge.clone().sub(part.hinge.clone().applyQuaternion(angle));
    arc.y -= 4 * t;
    const release = T.MathUtils.smoothstep(t, 0.23, 1);
    offset.lerp(arc, 1 - release);
  }
  for (const mesh of section.meshes) {
    if (part.walls.has(mesh)) continue;
    mesh.quaternion.copy(angle);
    mesh.position.copy(offset);
    // A sheet over the roller door peels away when the door hits the pad.
    // Rotate around its own centre so it cannot stand on edge like a wall.
    if (part.drop && mesh.material.userData.awning) {
      const u = T.MathUtils.smoothstep(t, 0.44, 1);
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      if (g.boundingBox.isEmpty()) continue;
      const c = g.boundingBox.getCenter(new T.Vector3());
      const world = c.clone().applyQuaternion(angle).add(offset);
      world.y = T.MathUtils.lerp(world.y, world.z > 11.5 ? 0.28 : 1.31, u);
      mesh.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(0.17, 0.31, 0.08)), u);
      mesh.position.copy(world).sub(c.applyQuaternion(mesh.quaternion));
    }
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
  const hangar = target.kind === 'hangar';
  const depot = target.kind === 'depot';
  if ((depot || hangar) && !state.shaded) {
    state.shaded = true;
    for (const mesh of group.children) {
      if (!mesh.isMesh) continue;
      const geo = mesh.geometry,
        p = geo.attributes.position,
        n = geo.attributes.normal;
      const colors = new Float32Array(3 * p.count);
      for (let j = 0; j < p.count; j++) {
        const inside = p.getX(j) * n.getX(j) + p.getZ(j) * n.getZ(j) < -7 || (p.getY(j) > 7 && n.getY(j) < -0.8);
        for (let k = 0; k < 3; k++)
          colors[3 * j + k] = (inside ? 0.31 : 1) * (geo.attributes.color?.getComponent(j, k) ?? 1);
      }
      geo.setAttribute('color', new T.BufferAttribute(colors, 3));
      mesh.material.vertexColors = true;
      mesh.material.needsUpdate = true;
    }
  }
  const fatal = destroyed && !state.cleared;
  const pivot = new T.Vector3();
  const awayX = localPoint.x < 0 ? 1 : -1;
  const awayZ = localPoint.z < 0 ? 1 : -1;
  const breakLevel = clamp(Math.floor(localPoint.y / 3.2), 2, 3);
  const hinge = tower && fatal ? new T.Vector3(awayX * 3.1, 3.18 * breakLevel, 0) : null;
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
    if (prior >= 1 || (!fatal && reach <= 0)) continue;
    // Long drainpipes span multiple storeys, unlike their parent bay.
    if (fatal && tower && size.y > 12) {
      for (const piece of section.meshes) {
        const g = piece.geometry,
          p = g.attributes.position;
        for (let j = 0; j < p.count; j++) {
          if (p.getY(j) > 12) p.setY(j, hinge.y + 0.7);
        }
        p.needsUpdate = true;
        g.computeBoundingBox();
        g.computeBoundingSphere();
      }
      size.y = hinge.y + 0.7;
      center.y = size.y * 0.5;
    }
    // Keep the buttresses beyond the failed span. Further impacts can still
    // damage surviving sections even after the target is cleared.
    if (bunker && horizontal > 5.05 && distance > 1.6) continue;
    if (
      tower &&
      section.level < breakLevel &&
      !(fatal && roof && section.level === breakLevel - 1) &&
      (fatal || roof || distance > 1.35)
    )
      continue;
    if (tower && !fatal && !state.cleared && section.level < 5 && distance > 1.4) continue;

    if (fatal && depot) {
      const back = center.z * awayZ > 6;
      const wing = center.x * awayX > 11 && center.z * awayZ > 0;
      if (((back && center.x * awayX > -3) || wing) && prior < 0.21) continue;
    }
    const corner = hangar && fatal && center.x * awayX > 17 && center.z * awayZ > 10;
    if (corner && !roof && size.y > 5) {
      continue;
    }
    const contribution = severity * (distance > radius ? 0.78 : 1.65) * reach;
    const loss = fatal ? 1 : Math.min(1, prior + contribution);
    state.loss.set(section, loss);
    if (loss < 0.08) continue;
    const drop = loss >= 0.47 + noise(i) * 0.22 || fatal;
    if (drop) state.loss.set(section, 1);
    if (depot && drop && !roof && size.y > 5) fracture(group, sections, section, center, i);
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
    if (hangar && roof && drop) {
      euler.x *= 1.55;
      euler.z += (noise(i + 18) - 0.5) * 1.28;
      if (corner) euler.set(-Math.sign(center.z) * 1.02, 0.07, 0.11);
      if (noise(i + 12) > 0.82 || corner) {
        const ribs = [];
        for (const x of [-1.7, 1.7]) {
          for (let j = 0; j < 5; j++) {
            const rib = new T.BoxGeometry(0.16, 0.23, 2.06);
            rib.rotateX(-0.135 * j);
            rib.translate(center.x + x, center.y + 0.135 * j * j, center.z - 2 + 2 * j);
            ribs.push(rib);
          }
        }
        const frame = new T.Mesh(
          mergeGeometries(ribs),
          new T.MeshStandardMaterial({ color: 0x4a3b30, roughness: 0.76, metalness: 0.42 }),
        );
        frame.castShadow = frame.receiveShadow = true;
        group.add(frame);
        section.meshes.push(frame);
      }
    }
    if (depot && roof && !drop) euler.x += Math.sign(center.z) * reach * 0.36;
    const deck = hinge && section.level >= 4 && drop;
    if (deck) {
      euler.set(
        0.16 * awayZ + (noise(i) - 0.5) * 0.22,
        0.18 * awayZ * awayX,
        -awayX * (1.22 + 0.46 * noise(i + 8)),
      );
    } else if (bunker && drop && roof) {
      euler.set(Math.sign(center.z) * (0.52 + 0.25 * noise(i)), 0.09, 0.18 * Math.sign(center.x));
    } else if (depot && drop && roof) {
      euler.x *= 1.64;
      euler.z += (noise(i + 23) - 0.5) * 0.96;
    }
    const endRotation = new T.Quaternion().setFromEuler(euler);
    const cabin = deck && section.level >= 6;
    const landing = cabin
      ? new T.Quaternion().setFromEuler(
          new T.Euler(
            euler.x + (noise(i + 17) - 0.5) * 1.32,
            euler.y + (noise(i + 3) - 0.5) * 0.92,
            euler.z - awayX * (0.48 + noise(i) * 0.94),
          ),
        )
      : null;
    if (drop) {
      end.x += toppling ? fall * size.y * 0.36 : (noise(i + 1) - 0.5) * 2;
      end.z += !toppling && !isSlab ? fall * size.y * 0.36 : (noise(i + 6) - 0.5) * 2;
      if (deck) {
        end.copy(center).sub(hinge).applyQuaternion(endRotation).add(hinge);
        end.x += awayX * (1.6 + noise(i) * 1.8);
        end.z += awayZ * (noise(i) - 0.5) * 2.7;
      }
      const onPad = depot
        ? Math.abs(end.x) < 15 && Math.abs(end.z) < 9.6
        : bunker
          ? Math.abs(end.x) < 9 && Math.abs(end.z) < 7
          : tower
            ? Math.abs(end.x) < 4 && Math.abs(end.z) < 4
            : false;
      const ground = onPad ? foundation : 0.04;
      const bottom = groundHeight(section, center, landing ?? endRotation);
      const crush = roof ? 0.38 : 0.54;
      end.y = ground + bottom * (1 - crush * noise(i + 3));
      if (cabin) end.y = Math.min(end.y, 1.05 + 0.56 * noise(i));
      if (depot && !roof) end.y = Math.min(end.y, ground + 0.53);
      if (bunker) end.y = Math.min(end.y, ground + 1.12);
      if (hangar && roof && corner) end.y = Math.max(end.y, 3.85);
      end.y = Math.min(end.y, start.y - 0.12);
    } else {
      // A damaged bay bends toward the hit until its remaining supports fail.
      pivot.copy(center).sub(localPoint).setY(0).normalize();
      end.addScaledVector(pivot, amount * 0.58);
      end.y -= Math.min(0.36 * size.y + 0.5, center.y * 0.52) * amount;
    }
    const width = clamp(Math.max(size.x, size.z) * 0.84, 1.3, 5.8);
    const delay = deck
      ? 0.19 + 0.025 * (section.level - 4)
      : fatal
        ? distance * 0.018 + noise(i) * 0.18 + (roof ? 0.34 : 0)
        : Math.min(0.19, distance * 0.038);
    const time = deck
      ? 1.93 + 0.035 * (section.level - 4)
      : drop
        ? 0.36 + Math.sqrt(Math.max(0, start.y - end.y) * 0.122)
        : 0.37;
    const height = Math.min(1.84, width * 0.39);
    const walls = new Map();
    if (drop && !deck)
      for (const piece of section.meshes) {
        if (piece.geometry.attributes.block) walls.set(piece, crumbleWall(piece, tower, 3.2 * breakLevel, noise));
      }
    state.active.set(section, {
      walls,
      landing,
      buckle: drop && roof && (!tower || cabin) ? buckleRoof(section, target.kind, center, i) : null,
      hinge: deck ? hinge : null,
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
  if (destroyed) state.cleared = true;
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
    if (part.drop && !part.sheared && t >= 0.12) {
      part.sheared = true;
      if (part.width > 2) (dust ??= []).push(part.start.clone().lerp(part.end, 0.12));
    }
    if (part.landing && !part.touch && t >= 0.9) {
      part.touch = true;
      const hit = part.end.clone().setY(0);
      hit.x += Math.sign(hit.x) * 2.1;
      (dust ??= []).push(hit);
    }
    part.buckle?.(part.landing ? T.MathUtils.smoothstep(t, 0.86, 1) : t);
    if (!part.heap) for (const animate of part.walls.values()) animate(t);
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
