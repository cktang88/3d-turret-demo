import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { building } from '../src/range-buildings.js';
import { damageBuilding, updateBuilding } from '../src/building-damage.js';
import { breach } from '../src/breach.js';

for (const kind of ['tower', 'depot'])
  test(kind + ' walls retain cut geometry through another hit and settle once', (t) => {
    t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
    const group = building(kind);
    const target = { group, kind, hp: 0, maxHp: 10, bounds: new T.Box3().setFromObject(group) };
    const point = new T.Vector3(0.3, kind === 'tower' ? 11 : 4, kind === 'tower' ? 3.2 : 9.5);
    const direction = new T.Vector3(0, 0, -1);
    breach(target, point, direction, 0.6, true);
    damageBuilding(target, point, 1, true);
    const early = updateBuilding(target, 0.58);
    assert.ok(early.some((p) => p.y > 0));
    const meshes = group.children.filter((m) => m.geometry.attributes.block);
    assert.ok(meshes.length);
    const old = meshes.map((m) => m.geometry);
    breach(target, point, direction, 1.2, true);
    assert.ok(meshes.some((m, i) => m.geometry !== old[i]));
    damageBuilding(target, point, 1, true);
    const settled = updateBuilding(target, 6);
    assert.ok(settled.some((p) => p.y === 0));
    assert.equal(updateBuilding(target, 1), undefined);
    for (const m of meshes) {
      const { block, position } = m.geometry.attributes;
      assert.equal(position.count, block.count);
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(block.array.every(Number.isInteger));
    }
    if (kind === 'tower') {
      const wall = group.userData.sections.find((s) => s.level === 3 && s.face === 'east');
      const y = wall.meshes.find((m) => m.geometry.attributes.block).geometry.attributes.position;
      const heights = new Set();
      for (let j = 0; j < y.count; j++) if (y.getY(j) > 10) heights.add(y.getY(j).toFixed(1));
      assert.ok(heights.size >= 2);
    }
  });
