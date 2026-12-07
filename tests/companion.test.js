'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cmpStage, cmpRandom, cmpSphere, cmpPick, CMP_HOLD } = require('../js/companion.js');

test('cmpStage holds the first shape before the first stop and the last after the last', () => {
  const stops = [100, 200, 300];
  assert.deepEqual(cmpStage(0, stops), { index: 0, morph: 0 });
  assert.deepEqual(cmpStage(999, stops), { index: 2, morph: 0 });
});

test('cmpStage holds a shape for the first part of a gap, then morphs to the next', () => {
  const stops = [0, 100];
  assert.equal(cmpStage(CMP_HOLD * 100 - 1, stops).morph, 0);
  const mid = cmpStage(75, stops);
  assert.equal(mid.index, 0);
  assert.ok(mid.morph > 0 && mid.morph < 1);
  assert.ok(cmpStage(99.9, stops).morph > 0.99);
  assert.deepEqual(cmpStage(100, stops), { index: 1, morph: 0 });
});

test('cmpRandom repeats for the same seed and stays in [0, 1)', () => {
  const a = cmpRandom(7);
  const b = cmpRandom(7);
  for (let i = 0; i < 50; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});

test('cmpSphere puts every point on the sphere', () => {
  cmpSphere(200, 0.8).forEach(([x, y, z]) => {
    assert.ok(Math.abs(Math.hypot(x, y, z) - 0.8) < 1e-9);
  });
});

test('cmpPick returns exactly the requested count, repeating short lists', () => {
  assert.equal(cmpPick([1, 2, 3], 10).length, 10);
  assert.deepEqual(cmpPick([1, 2, 3, 4], 2), [1, 3]);
  assert.deepEqual(cmpPick([], 5), []);
});
