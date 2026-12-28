import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { flightShutter } from '../src/shutter.js';

test('tracking shutter can be disabled between flights and when paused', () => {
  const shutter = flightShutter(new PerspectiveCamera());
  assert.equal(shutter.pass.enabled, false);
  shutter.update({ x: 30, y: 1, z: -100 });
  assert.equal(shutter.pass.enabled, true);
  shutter.update(null);
  assert.equal(shutter.pass.enabled, false);
  shutter.pass.dispose();
});

test('the virtual exposure follows camera space and leaves simulated velocity intact', () => {
  const camera = new PerspectiveCamera(90, 2, 0.005, 400000);
  const shutter = flightShutter(camera);
  const velocity = Object.freeze({ x: 100, y: 0, z: 0 });
  shutter.update(velocity);
  const travel = shutter.pass.effects[0].uniforms.get('travel').value;
  assert.ok(Math.abs(travel.x - 0.15) < 1e-6);
  camera.rotation.y = -Math.PI / 2;
  shutter.update(velocity);
  assert.ok(Math.abs(travel.x) < 1e-6);
  assert.ok(Math.abs(travel.z + 0.6) < 1e-6);
  shutter.pass.dispose();
});
