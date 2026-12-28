import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { buckleRoof } from '../src/roof-failure.js';
import { breach } from '../src/breach.js';

function fixture(kind) {
  const group = new T.Group();
  const mesh = new T.Mesh(new T.BoxGeometry(6, 0.2, 5).toNonIndexed(), new T.MeshStandardMaterial());
  group.add(mesh);
  const bounds = new T.Box3().setFromObject(group);
  const fold = buckleRoof({ bounds, meshes: [mesh] }, kind, new T.Vector3(), 7);
  return { group, bounds, mesh, fold };
}

for (const kind of ['hangar', 'depot', 'bunker']) {
  test(kind + ' roof folds along an inserted crease independent of frame rate', () => {
    const direct = fixture(kind);
    const animated = fixture(kind);
    direct.fold(1);
    for (let i = 1; i <= 60; i++) animated.fold(i / 60);
    const { position, uv } = animated.mesh.geometry.attributes;
    assert.ok(position.count > 36);
    assert.equal(uv.count, position.count);
    assert.ok(animated.mesh.geometry.boundingBox.min.y < -0.5);
    const reference = direct.mesh.geometry.attributes.position.array;
    assert.ok(position.array.every((v, i) => Math.abs(v - reference[i]) < 0.00001));
    const last = position.array.slice();
    animated.fold(1);
    assert.deepEqual(position.array, last);
  });
}

test('a mid-collapse opening remains open as the roof finishes folding', () => {
  const target = fixture('hangar');
  target.fold(0.4);
  target.bounds.setFromObject(target.group);
  const ray = new T.Raycaster(new T.Vector3(0, 4, 0), new T.Vector3(0, -1, 0));
  const contact = ray.intersectObject(target.group)[0];
  assert.ok(breach(target, contact.point, ray.ray.direction, 0.8, true));
  assert.equal(ray.intersectObject(target.group).length, 0);
  const cut = target.mesh.geometry;
  target.fold(1);
  assert.equal(target.mesh.geometry, cut);
  assert.equal(ray.intersectObject(target.group).length, 0);
  assert.ok(cut.attributes.color.count === cut.attributes.position.count);
});
