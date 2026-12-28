import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { specs } from '../src/target-specs.js';
import { vehicle } from '../src/range-vehicles.js';
import { building } from '../src/range-buildings.js';
import { damageVehicle, updateVehicle } from '../src/vehicle-damage.js';
import { damageBuilding, updateBuilding } from '../src/building-damage.js';
import { breach } from '../src/breach.js';
import { firstContact } from '../src/target-contact.js';

for (const spec of specs)
  test(spec.kind + ' has a clear through-cut and a changed silhouette after destruction', (t) => {
    t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
    const mobile = ['tank', 'carrier'].includes(spec.kind);
    const group = mobile ? vehicle(spec.kind) : building(spec.kind);
    group.rotation.y = -spec.az;
    group.position.set(spec.x, 0, spec.z);
    group.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(group);
    const target = { ...spec, group, bounds, maxHp: spec.hp, hp: 0 };
    const from = group.localToWorld(new T.Vector3(0, spec.aim, 60));
    const to = group.localToWorld(new T.Vector3(0, spec.aim, -60));
    const contact = firstContact([target], from, to);
    assert.ok(contact);
    const exit = breach(target, contact.point, to.clone().sub(from), mobile ? 0.32 : 1.1, true);
    assert.ok(exit && exit.distanceTo(contact.point) > 1);
    assert.equal(!!firstContact([target], from, to), false);
    const before = bounds.clone();
    const local = group.worldToLocal(contact.point);
    if (mobile) {
      damageVehicle(target, local, 1, true);
      updateVehicle(target, 3);
      assert.ok(group.children.some((o) => o.userData.fallen));
    } else {
      damageBuilding(target, local, 1, true);
      assert.ok(updateBuilding(target, 7)?.length);
      assert.ok(group.children.some((o) => o.name === 'broken masonry'));
    }
    bounds.setFromObject(group);
    assert.ok(!before.equals(bounds));
    assert.ok(bounds.min.toArray().concat(bounds.max.toArray()).every(Number.isFinite));
  });
