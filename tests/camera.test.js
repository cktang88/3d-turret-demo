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

function project(camera, point) {
  camera.updateMatrixWorld();
  return point.clone().project(camera);
}

test('accelerated chase keeps the shell in frame and cuts directly back to the turret', () => {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 400000);
  const rig = createCameraRig(camera);
  const home = new Vector3(-7, 4, 14);
  rig.setAimView(home, new Vector3(0, 1.8, 5.5));
  rig.setMode('follow');
  for (let i = 0; i <= 70; i++) {
    const t = i / 70;
    const pos = new Vector3(-3000 * t, 6000 * t * (1 - t), -25000 * t);
    const vel = new Vector3(-55, 150 - 300 * t, -460);
    rig.update(0.1, { pos, vel, age: t * 7 });
    const p = project(camera, pos);
    assert.ok(Math.abs(p.x) < 0.2 && Math.abs(p.y) < 0.2 && p.z < 1);
    assert.ok(camera.position.distanceTo(pos) < 30);
  }
  rig.setMode('aim');
  rig.update(1 / 60);
  assert.ok(camera.position.distanceTo(home) < 1e-5);
});

test('impact holds the plume above the dock and does not follow changes to the retired shell', () => {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 400000);
  const rig = createCameraRig(camera);
  const center = new Vector3(-1200, 0, -5100);
  const pos = center.clone();
  rig.setMode('impact', { pos, vel: new Vector3(-35, -30, -200) });
  pos.set(0, 0, 0);
  for (let i = 0; i < 90; i++) {
    rig.update(1 / 30, null);
    assert.ok(project(camera, center).y > -0.42);
    assert.ok(project(camera, center.clone().setY(48)).y < 0.85);
  }
});

test('overview fits the complete trajectory for either direction and after portrait resize', () => {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 400000);
  const rig = createCameraRig(camera);
  for (const dx of [-6500, 6500]) {
    const points = Array.from({ length: 101 }, (_, i) => {
      const t = i / 100;
      return new Vector3(dx * t, 9600 * t * (1 - t), -16000 * t);
    });
    rig.setMode('plot');
    rig.setPlot(points);
    for (const aspect of [16 / 9, 9 / 19, 2.4]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      for (let i = 0; i < 120; i++) rig.update(1 / 60, { points });
      for (const point of points) {
        const p = project(camera, point);
        assert.ok(Math.abs(p.x) < 0.88 && p.y > -0.33 && p.y < 0.53 && p.z < 1);
      }
      assert.ok(project(camera, points[0]).x < project(camera, points.at(-1)).x);
    }
  }
});

test('heavy muzzle sweep frames both ends of the round in landscape and portrait', () => {
  for (const aspect of [16 / 9, 0.55]) {
    const camera = new PerspectiveCamera(47, aspect, 0.005, 400000);
    const rig = createCameraRig(camera);
    rig.setMode('follow');
    const scale = 350 / 2400;
    const vel = new Vector3(0, 0, -900);
    let previous;
    for (let frame = 0; frame <= 120; frame++) {
      const exitAge = 0.21 + frame / 60;
      const pos = new Vector3(0, 2, -exitAge * 1.75);
      rig.update(1 / 60, { pos, vel, scale, exitAge });
      for (const end of [-1, 1]) {
        const screen = project(camera, pos.clone().add(new Vector3(0, 0, end * 4.11 * scale)));
        assert.ok(Math.max(Math.abs(screen.x), Math.abs(screen.y)) < 0.95);
      }
      const relative = camera.position.clone().sub(pos);
      if (previous) assert.ok(previous.angleTo(relative) < 0.04);
      else assert.ok(relative.z < 0);
      previous = relative;
    }
    assert.ok(previous.z > 0);
  }
});
