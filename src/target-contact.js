import { Box3, Raycaster, Vector3 } from 'three';
const ray = new Raycaster(),
  sweep = new Box3(),
  end = new Vector3();
// One test per integration step. Bounds only reject impossible contacts.
export function firstContact(targets, from, to, passed) {
  const { origin, direction } = ray.ray;
  origin.copy(from);
  direction.copy(to).sub(origin);
  ray.far = direction.length();
  if (!ray.far) return null;
  direction.normalize();
  sweep.makeEmpty().expandByPoint(origin).expandByPoint(end.copy(to));
  let result = null;
  for (const target of targets) {
    if (passed?.has(target) || !sweep.intersectsBox(target.bounds)) continue;
    const hit = ray.intersectObject(target.group, true)[0];
    if (!hit) continue;
    ray.far = hit.distance;
    result = {
      target,
      object: hit.object,
      point: hit.point,
      normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld),
    };
  }
  return result;
}
// Resolve ground before a structure when both fall within a single step.
export function groundCrossing(start, end, height) {
  if (end.y > height(end.x, end.z)) return null;
  const point = new Vector3();
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 13; i++) {
    const mid = (lo + hi) / 2;
    point.lerpVectors(start, end, mid);
    if (point.y > height(point.x, point.z)) lo = mid;
    else hi = mid;
  }
  point.lerpVectors(start, end, hi);
  point.y = height(point.x, point.z);
  return point;
}
