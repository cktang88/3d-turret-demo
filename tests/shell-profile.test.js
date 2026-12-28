import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { shellProfile } from '../src/shell-profile.js';
import { airflow } from '../src/airflow.js';

test('the five caliber families differ in silhouette and preserve the selected caliber on the stencil', () => {
  const families = [12.5, 60, 120, 155, 350].map((mm) => shellProfile('focused', mm));
  assert.equal(new Set(families.map((p) => p.name)).size, 5);
  assert.equal(new Set(families.map((p) => p.shoulder)).size, 5);
  assert.equal(new Set(families.map((p) => p.heel)).size, 5);
  assert.equal(families[0].stencil, '12.5 MM');
  assert.equal(shellProfile('focused', 355).stencil, '355 MM');
});

test('both projectile modes fit the flight camera and their wakes start at the scaled heel', () => {
  const air = airflow(new PerspectiveCamera());
  for (const mm of [12.5, 35, 90, 150, 300, 600]) {
    const focused = shellProfile('focused', mm);
    const burst = shellProfile('burst', mm);
    assert.ok(burst.aspect < focused.aspect);
    assert.notEqual(burst.shoulder, focused.shoulder);
    assert.notEqual(burst.code, focused.code);
    for (const p of [focused, burst]) {
      assert.ok(p.aspect >= 2.6 && p.aspect <= 5);
      const scale = new Vector3().setScalar(mm / 2400);
      scale.z *= p.aspect / 2.5;
      const position = new Vector3(0, 0, -1);
      air.update({ mesh: { position, scale }, pos: position, vel: new Vector3(0, 0, -400), age: 1 });
      assert.ok(Math.abs(air.uniforms.get('halfLength').value - p.aspect) < 1e-12);
    }
  }
});
