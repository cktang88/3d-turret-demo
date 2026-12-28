import * as T from 'three';

const moving = new WeakMap();
const rand = (min, max) => min + Math.random() * (max - min);
const point = new T.Vector3();
const zero = new T.Vector3();

// The parts share a common origin at build time. Store destination transforms
// around the actual part center, without moving its geometry or cut surfaces.
function animate(root, node, pivot, offset, angles, arc, duration) {
  const end = new T.Quaternion().setFromEuler(new T.Euler(...angles));
  const destination = pivot.clone().add(offset);
  // Settle the lowest remaining vertex, including cut edges, on the range.
  if (node.userData.fallen) {
    let lowest = Infinity;
    for (const child of node.children) {
      if (!child.isMesh) continue;
      const vertices = child.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++)
        lowest = Math.min(lowest, point.fromBufferAttribute(vertices, i).applyQuaternion(end).y);
    }
    if (Number.isFinite(lowest)) destination.y = point.copy(pivot).applyQuaternion(end).y - lowest;
  }
  // Interpolate the actual center, not the parent-space origin. A wheel
  // rotating off an axle should not orbit the whole vehicle.
  const start = pivot.clone().applyQuaternion(node.quaternion).add(node.position);
  if (node.userData.fallen) {
    // Constant downward acceleration up to contact. A short rebound
    // dissipates the remaining speed before friction arrests the slide.
    const launch = arc;
    const fall = Math.max(0, start.y - destination.y);
    duration = (launch + Math.sqrt(launch * launch + 19.62 * fall)) / 9.81;
    arc = (9.81 * duration * duration) / 8;
  }
  if (!moving.has(root)) moving.set(root, new Map());
  moving.get(root).set(node, {
    start,
    pivot,
    rotation: node.quaternion.clone(),
    end,
    destination,
    arc,
    duration,
    time: 0,
  });
}

export function updateVehicle(target, dt) {
  const root = target.group;
  const active = moving.get(root);
  if (!active) return;
  for (const [node, motion] of active) {
    const elapsed = (motion.time += dt);
    const fallen = node.userData.fallen;
    const rebound = fallen ? 0.16 : 0;
    const t = Math.min(1, elapsed / motion.duration);
    const ease = 1 - (1 - t) ** 2;
    const slide = fallen ? 1 - (1 - Math.min(1, elapsed / (motion.duration + rebound))) ** 1.38 : ease;
    node.position.lerpVectors(motion.start, motion.destination, slide);
    node.position.y = T.MathUtils.lerp(motion.start.y, motion.destination.y, t);
    node.position.y += motion.arc * 4 * t * (1 - t);
    if (fallen && t === 1) {
      const bounce = Math.min(1, (elapsed - motion.duration) / rebound);
      node.position.y += 0.126 * bounce * (1 - bounce);
    }
    node.quaternion.slerpQuaternions(motion.rotation, motion.end, ease);
    node.position.sub(point.copy(motion.pivot).applyQuaternion(node.quaternion));
    if (elapsed >= motion.duration + rebound) active.delete(node);
  }
  root.updateMatrixWorld(true);
  target.bounds?.setFromObject(root);
  if (!active.size) moving.delete(root);
}

// A thrown belt folds outward. Warp adjacent tread links together, so
// their edges stay matched and the simplified collision mesh follows them.
function bendLowerTrack(hull, side) {
  for (const mesh of hull.children) {
    if (!mesh.isMesh) continue;
    const geometry = mesh.geometry;
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      // The horizontal return is the only hull geometry at ground level.
      if (y > 0.115 || z * side < 1) continue;
      const fold = Math.exp(-((x - 1.84) ** 2) * 4.4);
      p.setXYZ(
        i,
        0.97 * x,
        y + 0.38 * fold + 0.065 * Math.cos(x * 3.5),
        z + side * (0.21 * Math.sin(1.6 * x) + 0.48 * fold),
      );
    }
    p.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
}
function buckle(node, side) {
  const phase = rand(-2, 2);
  for (const mesh of node.children) {
    if (!mesh.isMesh) continue;
    const geometry = mesh.geometry;
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const bend = Math.sin(1.54 * x + phase);
      const fold = Math.exp(-((x - phase) ** 2) * 2.2);
      p.setXYZ(
        i,
        0.84 * x - 0.18 * bend,
        0.51 * y + 0.11 + fold * 0.48,
        z + side * (0.51 * bend + 0.17 * Math.sin(x * 3.1) + 0.38 * fold),
      );
    }
    p.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
}

function drop(root, node, center, severity) {
  if (node.name === 'track') bendLowerTrack(node.parent, Math.sign(center.z));
  root.attach(node);
  node.userData.fallen = true;
  const side = Math.sign(center.z) || 1;
  const wheel = node.name === 'wheel';
  const track = node.name === 'track';
  const hatch = node.name === 'hatch';
  if (track) buckle(node, side);
  const z = track
    ? 1.22
    : wheel
      ? 0.73 + severity * rand(0.7, 3.2)
      : hatch
        ? 1.8 + severity * 1.3
        : 0.65 + severity * rand(0.8, 2.6);
  const offset = new T.Vector3(
    track ? 0.45 : wheel ? Math.sign(center.x || 1) * rand(0.4, 2.35) * severity : rand(-1.2, 1.2) * severity,
    -center.y,
    side * z,
  );
  // Vary the wheel axis, including a few left upright or turned over.

  const angles = track
    ? [0, side * rand(-0.22, 0.22), 0]
    : hatch
      ? [0, rand(-1, 1), -1.273]
      : wheel
        ? [
            Math.random() < 0.42 ? rand(-0.36, 0.36) : Math.sign(rand(-1, 1)) * rand(1.18, 1.57),
            rand(-0.52, 0.52),
            rand(-3, 3),
          ]
        : [-side * rand(1.2, 1.72), 0, rand(-2.6, 2.6)];
  animate(root, node, center, offset, angles, track ? 0.85 : 0.65 + severity * rand(1.1, 3.3), 0);
}

function burn(mesh, inverse, hit, severity, destroyed) {
  const { position, color } = mesh.geometry.attributes;
  if (!color) return;
  const world = new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
  const radius = 0.22 + 2.65 * severity;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(world);
    const near = 1 - T.MathUtils.smoothstep(point.distanceTo(hit), 0, radius);
    const char = destroyed ? 0.56 + 0.19 * Math.sin(point.x * 2 + point.y * 4) : 1;
    const dark = (1 - near * (0.2 + 0.55 * severity)) * char;
    const oxide = destroyed ? 0.5 + 0.5 * Math.sin(3.9 * point.x + 5.3 * point.z + point.y * 9) : 0;
    color.setXYZ(
      i,
      color.getX(i) * dark * (1 + oxide * 0.53),
      color.getY(i) * dark * (1 - oxide * 0.36),
      color.getZ(i) * dark * (1 - oxide * 0.55),
    );
  }
  color.needsUpdate = true;
}

export function damageVehicle(target, localPoint, severity, destroyed) {
  const root = target.group;
  // Subsequent rounds can still carve and scorch a wreck. Collapse only
  // happens at the transition to zero integrity, including during a salvo.
  const wreck = root.userData.wreck;
  destroyed = destroyed && !wreck;
  if (destroyed) root.userData.wreck = true;
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const nearby = [];
  const side = Math.sign(localPoint.z) || 1;
  const tank = target.kind === 'tank';
  const loss = 1 - target.hp / target.maxHp;
  root.traverse((node) => {
    if (node.isMesh) burn(node, inverse, localPoint, severity, destroyed);
    const bounds = node.userData.bounds;
    if (!bounds || node.userData.fallen || wreck || (!destroyed && severity < 0.14)) return;
    const center = bounds.getCenter(new T.Vector3());
    const distance = bounds.distanceToPoint(localPoint);
    if (node.name === 'hull') {
      const sink = destroyed ? (tank ? 0.21 : 0.29) : 0.09 * loss;
      animate(
        root,
        node,
        zero,
        new T.Vector3(0, -sink, 0),
        [side * sink * 0.38, 0, sink * 0.09],
        sink * 0.25,
        0.53,
      );
    } else if (node.name === 'turret') {
      const shift = destroyed ? 1 : loss * severity;
      if (destroyed || (severity > 0.29 && distance < 0.75))
        animate(
          root,
          node,
          center,
          new T.Vector3(0.1, -0.21, side * 0.39).multiplyScalar(shift),
          [side * shift * 0.34, -side * shift * 0.47, 0.11 * shift],
          destroyed ? (tank ? 0.36 : 0.19) + 0.53 * severity : 0.035,
          0.93,
        );
    } else if (node.name === 'gun') {
      if (destroyed || (severity > 0.23 && distance < 0.65))
        animate(root, node, new T.Vector3(-1.94, 2.15, 0), zero, [0, 0.09 * side, loss * 0.31], 0, 0.57);
    } else nearby.push({ node, center, distance });
  });
  nearby.sort((a, b) => a.distance - b.distance);
  // Limit cumulative axle failures on each side, including previous hits.
  const remaining = new Map(
    [-1, 1].map((s) => [
      s,
      nearby.filter(({ node, center }) => node.name === 'wheel' && Math.sign(center.z) === s).length,
    ]),
  );
  for (const [index, { node, center, distance }] of nearby.entries()) {
    const sameSide = Math.sign(center.z) === side;
    const loose =
      destroyed &&
      ((node.name === 'hatch' && severity > 0.25) ||
        (sameSide && node.name === 'track' && severity > 0.2) ||
        Math.random() < (sameSide ? 0.45 : 0.11) * severity);
    const threshold = node.name === 'track' ? 0.56 : node.name === 'wheel' ? 0.38 : 0.23;
    const direct =
      severity >= threshold &&
      index < Math.ceil(severity * severity * 7) &&
      distance < 0.04 + severity * 1.27;
    if (!destroyed && !direct && node.name === 'panel' && index === 0 && distance < 0.24) {
      // A glancing hit can bend the nearest plate on its mounts.
      const edge = center.clone().setY(node.userData.bounds.max.y);
      animate(root, node, edge, zero, [-side * 0.36 * loss, 0, 0.17 * loss], 0, 0.25);
    }
    if (node.name === 'wheel') {
      const s = Math.sign(center.z);
      if (remaining.get(s) <= (tank ? 5 : 2) || !(direct || loose)) {
        if (destroyed)
          animate(
            root,
            node,
            center,
            new T.Vector3(rand(-0.06, 0.06), rand(-0.08, 0.09), s * rand(0, 0.23)),
            [rand(-0.43, 0.43), rand(-0.15, 0.15), 0],
            0.06,
            0.51,
          );
        continue;
      }
      remaining.set(s, remaining.get(s) - 1);
    }
    if (loose || direct) drop(root, node, center, severity);
  }
}
