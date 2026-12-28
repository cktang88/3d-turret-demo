import test from 'node:test';
import assert from 'node:assert/strict';
import { impactStyle } from '../src/impact-style.js';

test('glancing and steep impacts produce different ground marks and dirt throw', () => {
  const steep = impactStyle(155, 'focused', { x: 0, y: -400, z: 0 });
  const flat = impactStyle(155, 'focused', { x: 400, y: 0, z: 0 });
  assert.equal(steep.angle, 90);
  assert.equal(flat.angle, 0);
  assert.ok(steep.depth > flat.depth && steep.drift < flat.drift && steep.stretch < flat.stretch);
  const hillside = impactStyle(155, 'focused', { x: 400, y: 0, z: 0 }, { x: -0.6, y: 0.8, z: 0 });
  assert.ok(hillside.angle > flat.angle && hillside.angle < steep.angle);
});

test('shot speed, bore and mode change the plume without unbounded effects', () => {
  const style = (caliber, speed, mode = 'focused') => impactStyle(caliber, mode, { x: 0, y: -speed, z: 0 });
  const small = style(25, 280),
    medium = style(60, 280),
    fast = style(60, 640),
    heavy = style(350, 640),
    burst = style(350, 640, 'burst');
  assert.ok(small.scale < medium.scale && medium.scale < fast.scale && fast.scale < heavy.scale);
  assert.ok(small.duration < heavy.duration && heavy.depth > burst.depth && heavy.fire < burst.fire);
  for (const effect of [style(12.5, 0), style(600, 2000, 'burst')]) {
    assert.ok(Object.values(effect).every(Number.isFinite));
    assert.ok(effect.scale > 0 && effect.scale < 3 && effect.radius <= 14);
  }
});

test('comparison grid keeps each successive bore visually distinct', () => {
  for (const [angle, speed] of [
    [12, 320],
    [72, 320],
    [72, 660],
  ]) {
    const radians = (angle * Math.PI) / 180;
    const velocity = { x: speed * Math.cos(radians), y: -speed * Math.sin(radians), z: 0 };
    for (const mode of ['focused', 'burst']) {
      let previous = { scale: 0, radius: 0 };
      for (const bore of [50, 100, 200, 300, 500]) {
        const style = impactStyle(bore, mode, velocity);
        assert.ok(style.scale > previous.scale && style.radius > previous.radius, mode + ' ' + bore);
        previous = style;
      }
    }
  }
});
