import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { airflow } from '../src/airflow.js';
import { PHYS } from '../src/sim/constants.js';
import { flightShutter } from '../src/shutter.js';

function round(mach, altitude = 0) {
  const position = new Vector3(0, altitude, -1);
  return {
    age: 2,
    vel: new Vector3().copy(PHYS.WIND).add(new Vector3(0, 0, -mach * PHYS.SOUND)),
    pos: position,
    mesh: { position, scale: new Vector3(0.025, 0.025, 0.03425) },
  };
}
test('shock disappears at Mach one but the turbulent wake remains', () => {
  const air = airflow(new PerspectiveCamera());
  const flow = air.uniforms.get('flow').value;
  air.update(round(2));
  assert.equal(flow.y, 1);
  assert.equal(flow.z, 0.5);
  air.update(round(1));
  assert.equal(flow.y, 0);
  assert.ok(flow.x > 0);
  air.update(round(0));
  assert.equal(flow.x, 0);
});
test('the wake uses air-relative speed and fades with atmospheric density', () => {
  const air = airflow(new PerspectiveCamera());
  const flow = air.uniforms.get('flow').value;
  const shot = round(1.5, PHYS.RHO_SCALE_HEIGHT);
  shot.vel.x += PHYS.SOUND;
  air.update(shot);
  assert.ok(Math.abs(flow.x - Math.exp(-1)) < 1e-6);
  assert.ok(air.uniforms.get('wakeAxis').value.x < 0);
  air.update(null);
  assert.equal(flow.x, 0);
});
test('pausing holds the air pattern while cancelling shutter motion', () => {
  const shutter = flightShutter(new PerspectiveCamera());
  const shot = round(1.5);
  shutter.update(shot.vel, shot);
  const values = shutter.pass.effects[0].uniforms;
  const frozen = values.get('flow').value.clone();
  shutter.update(null, shot);
  assert.equal(shutter.pass.enabled, true);
  assert.deepEqual(values.get('flow').value, frozen);
  assert.equal(values.get('travel').value.length(), 0);
  shutter.update(null, null);
  assert.equal(shutter.pass.enabled, false);
  shutter.pass.dispose();
});
