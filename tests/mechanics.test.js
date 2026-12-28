import test from 'node:test';
import assert from 'node:assert/strict';
import { motorMix, loadingSequence, consumeCue } from '../src/mechanics.js';

test('both directions drive the same motor, with no idle chatter', () => {
  assert.equal(motorMix(0.0001, 0.5, 60), null);
  assert.deepEqual(motorMix(-0.2, 0.5, 60), motorMix(0.2, 0.5, 60));
  assert.ok(motorMix(0.4, 0.5, 60).rate > motorMix(0.1, 0.5, 60).rate);
  assert.ok(motorMix(0.4, 0.5, 350).rate < motorMix(0.4, 0.5, 60).rate);
});
test('heavy shell handling follows service time and locks only once', () => {
  const q = loadingSequence('cycle', 350, 'single', 30);
  assert.equal(consumeCue(q, 29), undefined);
  assert.equal(consumeCue(q, 25).name, 'hoist');
  assert.equal(consumeCue(q, 12).name, 'ram');
  assert.equal(consumeCue(q, 0).name, 'breech');
  assert.equal(consumeCue(q, 0), undefined);
  assert.equal(consumeCue(loadingSequence('reload', 155, 'single', 4), 0).name, 'breech');
});
test('belt reload and clip cycle have different cues', () => {
  assert.equal(consumeCue(loadingSequence('reload', 25, 'belt', 2), 2).name, 'ram');
  assert.equal(consumeCue(loadingSequence('cycle', 40, 'clip', 0.35), 0.1).name, 'feed');
});
