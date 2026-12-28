import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustAim } from '../src/aim-input.js';
function aim() {
  return { driveYaw: { omegaMax: 1 }, driveElev: { omegaMax: 1 }, manualYaw: 0, manualPitch: 0 };
}
test('taps advance one degree on either axis without waiting for a frame', () => {
  const s = aim();
  for (const key of ['KeyA', 'KeyW']) {
    adjustAim(s, key, 0, 0);
    adjustAim(s, key, 0, 0.18);
  }
  assert.equal(s.manualYaw, Math.PI / 180);
  assert.equal(s.manualPitch, s.manualYaw);
  adjustAim(s, 'KeyD', 0, 0);
  adjustAim(s, 'KeyS', 0, 0);
  assert.equal(s.manualYaw, 0);
  assert.equal(s.manualPitch, 0);
});
test('hold accelerates and yields the same travel at different frame rates', () => {
  const a = aim(),
    b = aim();
  adjustAim(a, 'KeyA', 0, 0.5);
  const early = a.manualYaw;
  adjustAim(a, 'KeyA', 0.5, 0.5);
  assert.ok(a.manualYaw > early * 3);
  for (let i = 0; i < 120; i++) adjustAim(b, 'KeyA', i / 120, 1 / 120);
  assert.ok(Math.abs(a.manualYaw - b.manualYaw) < 1e-12);
  adjustAim(a, 'KeyS', 0, 5);
  assert.equal(a.manualPitch, -0.05);
});
