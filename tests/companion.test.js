'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cmpStage, cmpSwap, cmpRandom, CMP_HOLD } = require('../js/companion.js');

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

test('cmpSwap shrinks the old model away, then pops the new one in and settles at full size', () => {
  assert.deepEqual(cmpSwap(0), { which: 0, scale: 1, spin: 0 });
  const out = cmpSwap(0.25);
  assert.equal(out.which, 0);
  assert.ok(out.scale > 0 && out.scale < 1);
  assert.equal(cmpSwap(0.4999).which, 0);
  assert.ok(cmpSwap(0.4999).scale < 0.01);
  assert.equal(cmpSwap(0.5).which, 1);
  assert.ok(cmpSwap(0.5).scale < 0.01);
  assert.ok(cmpSwap(0.85).scale > 1);          // overshoot
  const end = cmpSwap(1);
  assert.equal(end.which, 1);
  assert.ok(Math.abs(end.scale - 1) < 1e-9);
  assert.ok(Math.abs(end.spin) < 1e-9);
});
