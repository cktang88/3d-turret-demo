import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { shellProfile } from '../src/shell-profile.js';
import { createShell } from '../src/flight-visual.js';
import { airflow } from '../src/airflow.js';

test('the five caliber families differ in silhouette and preserve the selected caliber on the stencil', () => {
  const families = [12.5, 60, 120, 155, 350].map((mm) => shellProfile('focused', mm));
  assert.equal(new Set(families.map((p) => p.name)).size, 5);
  assert.equal(new Set(families.map((p) => p.shoulder)).size, 5);
  assert.equal(new Set(families.map((p) => p.heel)).size, 5);
  assert.equal(families[0].stencil, '12.5 MM');
  assert.equal(shellProfile('focused', 355).stencil, '355 MM');
});

test('all projectile modes fit the flight camera and their wakes start at the scaled heel', () => {
  const air = airflow(new PerspectiveCamera());
  for (const mm of [12.5, 35, 90, 150, 300, 600]) {
    const focused = shellProfile('focused', mm);
    const burst = shellProfile('burst', mm);
    assert.ok(burst.aspect < focused.aspect);
    assert.notEqual(burst.shoulder, focused.shoulder);
    assert.notEqual(burst.code, focused.code);
    const dart = shellProfile('sabot', mm);
    const timed = shellProfile('airburst', mm);
    assert.ok(dart.dart && dart.heel < focused.heel);
    assert.ok(timed.airburst && timed.paint !== burst.paint);
    const modes = [focused, burst, dart, timed];
    assert.equal(new Set(modes.map((p) => p.code)).size, 4);
    for (const p of modes) {
      assert.ok(p.aspect >= 2.6 && p.aspect <= 5);
      const scale = new Vector3().setScalar(mm / 2400);
      scale.z *= p.aspect / 2.5;
      const position = new Vector3(0, 0, -1);
      air.update({ mesh: { position, scale }, pos: position, vel: new Vector3(0, 0, -400), age: 1 });
      assert.ok(Math.abs(air.uniforms.get('halfLength').value - p.aspect) < 1e-12);
    }
  }
});

test('the finned silhouette fits the same chase framing as the ceramic-capped round', (t) => {
  const ctx = new Proxy(
    { createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (obj, key) => obj[key] ?? (() => {}) },
  );
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  for (const mode of ['sabot', 'airburst']) {
    const shell = createShell(mode, 120);
    const bounds = new Box3().setFromObject(shell, true);
    assert.ok(Math.abs(bounds.min.z + 3) < 0.001 && Math.abs(bounds.max.z - 3) < 0.001);
    assert.ok(bounds.max.x < 1.21 && bounds.min.x > -1.21);
    assert.equal(shell.children.filter((c) => c.name === 'Swept vane').length, mode === 'sabot' ? 5 : 0);
    shell.traverse((child) => {
      child.geometry?.dispose();
      child.material?.dispose();
    });
  }
});
