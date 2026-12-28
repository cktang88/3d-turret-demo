import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCrater } from '../src/crater.js';
const style = { radius: 3, stretch: 1.3, depth: 1 };
const velocity = { x: 0, z: 1 };
function fixture() {
  const land = new T.Group();
  for (const x of [-128, 128]) {
    const geo = new T.PlaneGeometry(256, 256, 4, 4);
    geo.rotateX(-Math.PI / 2);
    geo.translate(x, 0, 0);
    geo.setAttribute('sunMask', new T.Float32BufferAttribute(new Array(25).fill(1), 1));
    land.add(new T.Mesh(geo, new T.MeshBasicMaterial()));
  }
  const ground = createCrater(land, () => 0);
  const hit = (x, z) => ground.show({ x, z }, velocity, style);
  function rendered(x, z) {
    const ray = new T.Raycaster(new T.Vector3(x, 100, z), new T.Vector3(0, -1, 0));
    const hits = ray.intersectObject(land);
    assert.ok(hits.length);
    return hits[0].point.y;
  }
  return { ground, hit, land, rendered };
}

test('overlap deepens a crater and reset restores original meshes', () => {
  const { hit, ground, land, rendered } = fixture();
  const original = land.children[0].geometry;
  hit(-12, 5);
  const floor = ground.height(-12, 5);
  assert.ok(floor < -0.9);
  assert.ok(ground.height(-9, 5) > 0);
  hit(-12, 5);
  assert.ok(ground.height(-12, 5) < floor);
  assert.ok(rendered(-12, 5) < floor);
  ground.clear();
  assert.equal(ground.count, 0);
  assert.equal(land.children[0].geometry, original);
  assert.equal(ground.height(-12, 5), 0);
  assert.ok(Math.abs(rendered(-12, 5)) < 1e-5);
});
test('long volleys retain all earlier ground hits including those in a common coarse cell', () => {
  const { ground, hit, rendered } = fixture();
  for (let i = 0; i < 20; i++) hit(-100 + i * 10, 18);
  assert.equal(ground.count, 20);
  for (let i = 0; i < 20; i++) {
    const x = -100 + i * 10;
    assert.ok(ground.height(x, 18) < -0.9);
    assert.ok(rendered(x, 18) < -0.9);
  }
});
test('visible geometry and contact agree across tile edges and irregular overlapping footprints', () => {
  const { ground, hit, rendered } = fixture();
  hit(0, 0);
  ground.show({ x: 1, z: 0.5 }, { x: 4, z: -3 }, { radius: 1.4, depth: 0.45, stretch: 2 });
  for (const x of [-3, -1, -0.001, 0, 0.001, 0.8, 1, 3]) {
    for (const z of [-3, -0.5, 0, 0.83, 3]) {
      assert.ok(Math.abs(ground.height(x, z) - rendered(x, z)) < 1e-5);
    }
  }
});

test('disturbance queries include shadows crossing a cell boundary and clear on reset', () => {
  const { ground, hit } = fixture();
  hit(63, -64);
  assert.equal(ground.disturbed(65, -64), true);
  assert.equal(ground.disturbed(73, -64), false);
  assert.equal(ground.disturbed(73, -64, 10), true);
  ground.clear();
  assert.equal(ground.disturbed(63, -64), false);
});
