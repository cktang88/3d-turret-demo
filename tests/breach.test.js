import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { breach } from '../src/breach.js';
import { firstContact } from '../src/target-contact.js';

function walls() {
  const group = new T.Group();
  group.position.set(1000, 1, -23000);
  group.rotation.y = 0.35;
  for (const z of [0, -5]) {
    const wall = new T.Mesh(new T.BoxGeometry(8, 6, 0.25), new T.MeshStandardMaterial());
    wall.position.z = z;
    group.add(wall);
  }
  const bounds = new T.Box3().setFromObject(group);
  const point = (z, x = 0) => group.localToWorld(new T.Vector3(x, 0, z));
  const cast = (x = 0) => firstContact([{ group, bounds }], point(2, x), point(-8, x));
  return { cast, point, dir: point(-1).sub(point(0)) };
}
test('rotated near and far walls are cut, repeat ray passes through, surrounding wall remains', () => {
  const { cast, point, dir } = walls(),
    hit = cast();
  const exit = breach(hit.target, hit.point, dir, 0.45, true);
  assert.ok(exit.distanceTo(point(-5.125)) < 1e-4);
  assert.equal(cast(), null);
  assert.ok(cast(1).point.distanceTo(point(0.125, 1)) < 1e-4);
  const next = cast(0.75);
  breach(next.target, next.point, dir, 0.55, true);
  assert.equal(cast(0.75), null);
  assert.equal(cast(), null);
});
test('local breach preserves the far wall and attributes', () => {
  const { cast, point, dir } = walls(),
    hit = cast();
  assert.equal(breach(hit.target, hit.point, dir, 0.55, false), null);
  assert.ok(cast().point.distanceTo(point(-4.875)) < 1e-4);
  const attrs = hit.object.geometry.attributes;
  for (const a of Object.values(attrs)) {
    assert.equal(a.count, attrs.position.count);
    assert.ok(a.array.every(Number.isFinite));
  }
});

test('stopped impacts dent the near wall and leave a solid floor in the dent', () => {
  const { cast, dir } = walls(),
    hit = cast();
  breach(hit.target, hit.point, dir, 0.3, false, true);
  const next = cast();
  assert.ok(next);
  const depth = next.point.distanceTo(hit.point);
  assert.ok(depth > 0.01 && depth < 0.2);
});
