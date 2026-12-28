import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BoxGeometry, Mesh, Group, Vector3 } from 'three';
import { firstContact, groundCrossing } from '../src/target-contact.js';
function gate(z) {
  const group = new Group();
  for (const x of [-2, 2]) {
    const m = new Mesh(new BoxGeometry(1, 4, 0.1));
    m.position.set(x, 2, z);
    group.add(m);
  }
  return { group, bounds: new Box3().setFromObject(group) };
}
const start = new Vector3(2, 1, 10),
  end = new Vector3(2, 1, -20);
test('swept ray hits first thin surface regardless of selection or array order', () => {
  const near = gate(1),
    far = gate(-5);
  const hit = firstContact([far, near], start, end);
  assert.equal(hit.target, near);
  assert.ok(Math.abs(hit.point.z - 1.05) < 1e-6);
  assert.equal(firstContact([far, near], start, end, new Set([near])).target, far);
  assert.equal(firstContact([far], start, new Vector3(2, 1, -4)), null);
});
test('empty space between solid parts stays open', () => {
  assert.equal(firstContact([gate(0)], new Vector3(0, 1, 1), new Vector3(0, 1, -1)), null);
});
test('terrain crossing interpolates between steps on a slope', () => {
  const p = groundCrossing(new Vector3(0, 4, 0), new Vector3(8, -4, 0), (x) => x);
  assert.ok(Math.abs(p.x - 2) < 0.002);
  assert.equal(p.y, p.x);
});
