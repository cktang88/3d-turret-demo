import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoil } from '../src/recoil.js';
function travel(c, mode = 'focused') {
  const r = createRecoil();
  r.fire(c, 4, mode);
  return r.step(0.05);
}
test('visual travel responds to caliber and selected round', () => {
  assert.ok(travel(30) < travel(60));
  assert.ok(travel(60) < travel(155));
  assert.ok(travel(60, 'burst') < travel(60));
});
test('recoil retains residual movement and settles independently of frame rate', () => {
  const a = createRecoil(),
    b = createRecoil();
  a.fire(60, 4, 'focused');
  b.fire(60, 4, 'focused');
  for (let i = 0; i < 6; i++) a.step(1 / 60);
  assert.ok(Math.abs(a.step(0) - b.step(0.1)) < 1e-7);
  a.fire(60, 4, 'focused');
  assert.ok(a.step(0.05) > travel(60));
  assert.ok(a.step(3) < 1e-6);
  a.reset();
  assert.equal(a.step(0), 0);
});
