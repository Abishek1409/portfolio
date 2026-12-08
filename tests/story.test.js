'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { storyArrive, storyCover, storyIn } = require('../js/story.js');

const VH = 800;

test('a card arrives from the bottom of the screen to its sticking point', () => {
  assert.equal(storyArrive(VH, 80, VH), 0);
  assert.equal(storyArrive(VH + 300, 80, VH), 0);
  assert.equal(storyArrive(80, 80, VH), 1);
  assert.equal(storyArrive(80, 80, VH), storyArrive(-500, 80, VH));
  assert.ok(Math.abs(storyArrive(440, 80, VH) - 0.5) < 1e-9);
});

test('a card is covered as far as the next card has arrived', () => {
  assert.equal(storyCover(VH, 92, VH), 0);
  assert.equal(storyCover(92, 92, VH), 1);
  assert.ok(storyCover(400, 92, VH) > 0 && storyCover(400, 92, VH) < 1);
});

test('the words show past 60% of the screen and hide only below 85%', () => {
  assert.equal(storyIn(VH, VH, false), false);
  assert.equal(storyIn(VH * 0.5, VH, false), true);
  assert.equal(storyIn(VH * 0.7, VH, true), true);   // between the two lines: keep what it was
  assert.equal(storyIn(VH * 0.7, VH, false), false);
  assert.equal(storyIn(VH * 0.9, VH, true), false);
});
