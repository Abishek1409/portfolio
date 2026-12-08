'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { storySpan, storyQ, sceneState, storyIndex, STORY_ENTER } = require('../js/story.js');

test('storyQ runs from the first entry to the end of the tail and clamps', () => {
  assert.equal(storyQ(0, 5), -STORY_ENTER);
  assert.ok(Math.abs(storyQ(1, 5) - (storySpan(5) - STORY_ENTER)) < 1e-9);
  assert.equal(storyQ(-3, 5), storyQ(0, 5));
  assert.equal(storyQ(9, 5), storyQ(1, 5));
});

test('a chapter is hidden before its entry, fully in at its own time, and gone after its exit', () => {
  assert.equal(sceneState(0.5, 2, 5).enter, 0);
  const atOwn = sceneState(2, 2, 5);
  assert.equal(atOwn.enter, 1);
  assert.equal(atOwn.exit, 0);
  assert.equal(sceneState(3.2, 2, 5).exit, 1);
});

test('the next chapter starts entering while the previous one leaves', () => {
  const q = 2.75;
  assert.ok(sceneState(q, 2, 5).exit > 0);
  assert.ok(sceneState(q, 3, 5).enter > 0);
});

test('the last chapter never leaves and decodes the portrait after it is in', () => {
  const end = storyQ(1, 5);
  const last = sceneState(end, 4, 5);
  assert.equal(last.exit, 0);
  assert.equal(last.enter, 1);
  assert.equal(last.decode, 1);
  assert.equal(sceneState(4, 4, 5).decode, 0);
  assert.equal(sceneState(3, 3, 5).decode, 0);
});

test('storyIndex follows the chapter on screen and stays in range', () => {
  assert.equal(storyIndex(-0.3, 5), 0);
  assert.equal(storyIndex(1.6, 5), 1);   // chapter 2 has not started to come in yet
  assert.equal(storyIndex(1.9, 5), 2);   // past the middle of the crossfade
  assert.equal(storyIndex(9, 5), 4);
});

test('the counter never points at a chapter that has not started coming in', () => {
  for (let q = -0.3; q <= 4.8; q += 0.01) {
    const i = storyIndex(q, 5);
    assert.ok(sceneState(q, i, 5).enter > 0, `q=${q.toFixed(2)} shows ${i}`);
    assert.ok(sceneState(q, i, 5).exit < 1, `q=${q.toFixed(2)} shows ${i} after it left`);
  }
});
