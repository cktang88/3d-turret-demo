import * as T from 'three';

const moving = new WeakMap();
const rand = (min, max) => min + Math.random() * (max - min);
const point = new T.Vector3();
const zero = new T.Vector3();

// The parts share a common origin at build time. Store destination transforms
// around the actual part center, without moving its geometry or cut surfaces.
function animate(root, node, pivot, offset, angles, arc, duration) {
  const end = new T.Quaternion().setFromEuler(new T.Euler(...angles));
  const destination = pivot.clone().add(offset).sub(point.copy(pivot).applyQuaternion(end));
  // Settle the lowest remaining vertex, including cut edges, on the range.
  if (node.userData.fallen) {
    let lowest = Infinity;
    for (const child of node.children) {
      if (!child.isMesh) continue;
      const vertices = child.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++)
        lowest = Math.min(lowest, point.fromBufferAttribute(vertices, i).applyQuaternion(end).y);
    }
    if (Number.isFinite(lowest)) destination.y = -lowest;
  }
  if (!moving.has(root)) moving.set(root, new Map());
  moving.get(root).set(node, {
    start: node.position.clone(),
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
    const t = Math.min(1, (motion.time += dt) / motion.duration);
    const ease = 1 - (1 - t) ** 2;
    node.position.lerpVectors(motion.start, motion.destination, ease);
    node.position.y = T.MathUtils.lerp(motion.start.y, motion.destination.y, t);
    node.position.y += motion.arc * 4 * t * (1 - t);
    node.quaternion.slerpQuaternions(motion.rotation, motion.end, ease);
    if (t === 1) active.delete(node);
  }
  root.updateMatrixWorld(true);
  target.bounds?.setFromObject(root);
  if (!active.size) moving.delete(root);
}

function drop(root, node, center, severity) {
  root.attach(node);
  node.userData.fallen = true;
  const side = Math.sign(center.z) || 1;
  const wheel = node.name === 'wheel';
  const track = node.name === 'track';
  const hatch = node.name === 'hatch';
  const z = track ? 1.1 : rand(1.1, 2.1) + severity * 1.6;
  const offset = new T.Vector3(track ? 0.45 : rand(-1.2, 1.2), -center.y, side * z);
  // Wheels land hub up. The loose belt slumps across the ground beside them.

  const angles = track
    ? [-side * 1.39, 0, side * 0.04]
    : hatch
      ? [0, rand(-1, 1), -1.273]
      : [-side * (wheel ? 1.57 : rand(1.2, 1.72)), 0, rand(-2.6, 2.6)];
  animate(root, node, center, offset, angles, track ? 0.13 : rand(0.45, 1.6), rand(0.58, 1.19));
}

function burn(mesh, inverse, hit, severity, destroyed) {
  const { position, color } = mesh.geometry.attributes;
  if (!color) return;
  const world = new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
  const radius = 0.7 + 2.4 * severity;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(world);
    const near = 1 - T.MathUtils.smoothstep(point.distanceTo(hit), 0, radius);
    const char = destroyed ? 0.16 + 0.09 * Math.sin(point.x * 5 + point.y * 4) : 1;
    const dark = (1 - near * 0.88) * char;
    color.setXYZ(i, color.getX(i) * dark, color.getY(i) * dark, color.getZ(i) * dark);
  }
  color.needsUpdate = true;
}

export function damageVehicle(target, localPoint, severity, destroyed) {
  const root = target.group;
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const nearby = [];
  const side = Math.sign(localPoint.z) || 1;
  const tank = target.kind === 'tank';
  const loss = 1 - target.hp / target.maxHp;
  root.traverse((node) => {
    if (node.isMesh) burn(node, inverse, localPoint, severity, destroyed);
    const bounds = node.userData.bounds;
    if (!bounds || node.userData.fallen) return;
    const center = bounds.getCenter(new T.Vector3());
    const distance = bounds.distanceToPoint(localPoint);
    if (node.name === 'hull') {
      const sink = destroyed ? 0.34 : 0.09 * loss;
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
      if (destroyed || distance < 1)
        animate(
          root,
          node,
          center,
          new T.Vector3(0.1, -0.21, side * 0.39).multiplyScalar(loss),
          [side * loss * 0.34, -side * loss * 0.47, 0.11 * loss],
          destroyed ? (tank ? 1.2 : 0.6) : 0.12,
          0.93,
        );
    } else if (node.name === 'gun') {
      if (destroyed || distance < 0.9)
        animate(root, node, new T.Vector3(-1.94, 2.15, 0), zero, [0, 0.09 * side, loss * 0.31], 0, 0.57);
    } else nearby.push({ node, center, distance });
  });
  nearby.sort((a, b) => a.distance - b.distance);
  for (const [index, { node, center, distance }] of nearby.entries()) {
    const sameSide = Math.sign(center.z) === side;
    const loose =
      destroyed &&
      (node.name === 'hatch' ||
        (sameSide && node.name === 'track') ||
        Math.random() < (sameSide ? 0.62 : 0.23));
    if (loose || (index < 1 + Math.floor(severity * 6) && distance < 0.69 + severity * 1.7))
      drop(root, node, center, severity);
  }
}
