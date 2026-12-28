import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createBlast } from '../src/blast.js';
import { impactStyle } from '../src/impact-style.js';

test('soil fan falls out before smoke disperses and a solid target never emits soil', () => {
  const scene = new Scene(),
    blast = createBlast(scene);
  const layers = scene.children.filter((o) => o.material?.isShaderMaterial);
  const dirt = layers.find((o) => o.material.defines.GRIT);
  const smoke = layers.find((o) => !o.material.defines.GRIT && !o.material.defines.FLAME);
  const vel = new Vector3(5, -480, 0);
  const style = impactStyle(155, 'burst', vel);
  const wind = { x: 2, z: 1 };
  blast.impact(new Vector3(), 0, vel, style);
  blast.update(0.8, wind);
  assert.ok(dirt.count > 200);
  blast.update(7.7, wind);
  assert.equal(dirt.count, 0);
  assert.ok(smoke.count > 0);
  blast.update(25, wind);
  assert.equal(smoke.count, 0);
  blast.impact(new Vector3(), 0, vel, { ...style, surface: true });
  blast.update(0.8, wind);
  assert.equal(dirt.count, 0);
  assert.ok(smoke.count > 0);
  blast.clear();
  assert.ok(layers.every((o) => o.count === 0));
});
