import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveBuild, driveElev, gravityMoment, inertiaBreakdown } from '../src/ballistics.js';
import { stepService } from '../src/service-clock.js';
import { crackSamples } from '../src/audio.js';
import { turretName } from '../src/mount.js';

test('Atlas lifts the long 350 mm while keeping finite motor limits', () => {
  const build = deriveBuild(350, 8, 8, 8);
  assert.equal(turretName(350), 'Atlas');
  assert.equal(turretName(155), 'Goliath SP');
  assert.equal(build.elevStalled, false);
  assert.ok(build.elevationDrive.alpha0 > 0);
  assert.ok(driveElev(build.inertiaElev, gravityMoment(8, 350, 0)).stalled);
  assert.ok(inertiaBreakdown(350, 8, 8).items.some((item) => item.name.includes('Atlas')));
  assert.ok(deriveBuild(600, 8, 8, 8).elevStalled);
});
test('fast service matches ordinary elapsed service time, completes once and returns to 1x', () => {
  const state = { cycle: 30, reload: 40, temp: 100, fastService: true, build: { coolRate: 0.13 } };
  const slow = { ...state, fastService: false };
  assert.equal(stepService(state, 1), true);
  assert.equal(stepService(slow, 60), true);
  assert.equal(state.temp, slow.temp);
  assert.equal(state.cycle, 0);
  assert.equal(stepService(state, 13), false);
  assert.equal(state.temp, 0);
  assert.equal(state.fastService, false);
});
test('flyby crack decays without clipping', () => {
  const samples = crackSamples(48000);
  assert.ok(samples.every((n) => Math.abs(n) < 1));
  assert.ok(samples.slice(0, 480).some((n) => n > 0.4));
  assert.ok(samples.slice(-480).every((n) => Math.abs(n) < 0.001));
});
