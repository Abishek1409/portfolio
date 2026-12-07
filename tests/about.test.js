'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { statText } = require('../js/about.js');

test('statText counts from zero to the target, padded', () => {
  assert.equal(statText(6, 0, 2, 0), '00');
  assert.equal(statText(6, 0.5, 2, 0), '03');
  assert.equal(statText(6, 1, 2, 0), '06');
  assert.equal(statText(6, 7, 2, 0), '06');
});

test('statText keeps decimals for the CGPA', () => {
  assert.equal(statText(8.32, 1, 0, 2), '8.32');
  assert.equal(statText(8.32, 0, 0, 2), '0.00');
});
