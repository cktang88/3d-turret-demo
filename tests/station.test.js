import test from 'node:test';
import assert from 'node:assert/strict';
import { automatic, capacity, feedOptions, presets, stationWarning } from '../src/station.js';

test('each workshop preset selects a supported feed', () => {
  for (const { bore, feed } of presets) assert.ok(feedOptions(bore)[feed]);
  assert.ok(automatic('belt'));
  assert.ok(automatic('clip'));
  assert.ok(!automatic('semi'));
  assert.equal(capacity('clip'), 4);
  assert.equal(capacity('belt'), 100);
  assert.equal(feedOptions(60).belt, undefined);
  assert.equal(feedOptions(350).auto, undefined);
});
test('warnings distinguish manual fallback from a locked elevation drive', () => {
  const state = { rounds: 4, build: { recoilRatio: 1 }, outKey: 'test', aim: null };
  const warning = () => stationWarning(state, 80, 0.45);
  assert.equal(warning()[0], 'Target out of range');
  state.build.elevStalled = true;
  assert.equal(warning()[0], 'Elevation overload');
  state.manual = true;
  assert.equal(warning(), null);
  state.temp = 85;
  assert.equal(warning()[0], 'Barrel overheated');
  state.paused = true;
  assert.equal(warning()[0], 'Paused');
});
