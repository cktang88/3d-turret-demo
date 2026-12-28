import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { createCameraRig } from '../src/camera-rig.js';

test('aim camera starts at its requested pose and supports orbit, zoom and reset', () => {
  const camera = new PerspectiveCamera();
  const rig = createCameraRig(camera);
  const home = new Vector3(-7, 4, 14);
  const center = new Vector3(0, 1.8, 5.5);
  const settle = () => {
    for (let i = 0; i < 240; i++) rig.update(1 / 60);
  };
  rig.setAimView(home, center);
  rig.update(1 / 60);
  assert.ok(camera.position.distanceTo(home) < 1e-5);
  rig.orbit(0.65, 0);
  settle();
  assert.ok(camera.position.distanceTo(home) > 1);
  assert.ok(Math.abs(camera.position.distanceTo(center) - home.distanceTo(center)) < 1e-4);
  rig.zoomBy(0.5);
  settle();
  assert.ok(Math.abs(camera.position.distanceTo(center) - home.distanceTo(center) / 2) < 1e-4);
  rig.orbit(0, -2);
  settle();
  assert.ok(camera.position.y > 0);
  rig.setMode('aim');
  settle();
  assert.ok(camera.position.distanceTo(home) < 1e-4);
});
