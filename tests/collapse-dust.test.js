import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createBlast } from '../src/blast.js';

test('airborne collapse debris falls below the seam and ground dust outlasts loose chips', () => {
  const scene = new Scene();
  const effects = createBlast(scene);
  const chips = scene.children.find((o) => o.material?.isMeshStandardMaterial);
  const smoke = scene.children.find(
    (o) => o.material?.isShaderMaterial && !o.material.defines.GRIT && !o.material.defines.FLAME,
  );
  const wind = { x: 2, z: 0 };
  effects.collapse(new Vector3(0, 10, 0), 1, 'tower', true);
  effects.update(0.7, wind);
  assert.ok(chips.count > 0 && smoke.count > 0);
  for (let i = 0; i < chips.count; i++) {
    const y = chips.instanceMatrix.array[i * 16 + 13];
    assert.ok(y > 0 && y < 10);
  }
  for (let i = 0; i < 60; i++) effects.collapse(new Vector3(i, 0, 0), 1, 'depot', false);
  effects.update(0.24, wind);
  assert.ok(chips.count < chips.instanceMatrix.count && chips.count > 0);
  effects.update(3, wind);
  assert.equal(chips.count, 0);
  assert.ok(smoke.count > 0);
  effects.clear();
  effects.update(0.1, wind);
  assert.equal(smoke.count, 0);
});
