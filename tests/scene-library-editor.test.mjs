import test from 'node:test';
import assert from 'node:assert/strict';
import {getPanels, openPanel, openPanelId, panelOnScreen, registerPanel} from '../engine/src/review-editor/panels.ts';
import {LANE_ORDER, STRIP_LANES, onLanes} from '../engine/src/review-editor/shell/timeline-math.ts';
import {holdsFollow} from '../engine/src/review-editor/shell/live-project.ts';

test('one tab is open, a button in another may open it, and the row of tabs is not redrawn for that', () => {
  const off = [registerPanel({id: 'two', title: 'two', order: 2, Component: () => null}), registerPanel({id: 'one', title: 'one', order: 1, Component: () => null, timeline: 'strip'})];
  const row = getPanels();
  assert.equal(panelOnScreen(row, openPanelId()).id, 'one', 'nothing chosen yet: the first tab');
  openPanel('two');
  assert.equal(openPanelId(), 'two');
  assert.equal(panelOnScreen(getPanels(), openPanelId()).id, 'two');
  assert.equal(getPanels(), row);
  openPanel('gone');
  assert.equal(panelOnScreen(row, openPanelId()).id, 'one', 'a remembered tab that no longer exists falls back to the first');
  assert.equal(panelOnScreen(row, 'one').timeline, 'strip');
  off.forEach((remove) => remove());
  assert.equal(panelOnScreen([], 'one'), undefined);
});

test('the strip keeps the cuts and the scenes, in the order of the full timeline', () => {
  assert.deepEqual(STRIP_LANES, ['cuts', 'scenes']);
  assert.deepEqual(LANE_ORDER.filter((lane) => STRIP_LANES.includes(lane)), [...STRIP_LANES]);
});

test('a key deletes only what the timeline shows: a sound picked before the tab was opened is out of its reach', () => {
  const kinds = {scene: 'scenes', segment: 'cuts', word: 'captions', sound: 'sounds', camera: 'camera', transition: 'transitions', layoutTransition: 'transitions'};
  for (const [kind, lane] of Object.entries(kinds)) { assert.equal(onLanes({kind, index: 0}, LANE_ORDER), true, kind); assert.equal(onLanes({kind, index: 0}, STRIP_LANES), STRIP_LANES.includes(lane), kind); }
});

test('typing holds back a live update, except in a box that keeps its own words', () => {
  assert.equal(holdsFollow({tagName: 'TEXTAREA', dataset: {}}), true);
  assert.equal(holdsFollow({tagName: 'INPUT', type: 'text'}), true);
  assert.equal(holdsFollow({tagName: 'TEXTAREA', dataset: {follow: 'free'}}), false);
  assert.equal(holdsFollow({tagName: 'BUTTON', dataset: {}}), false);
  assert.equal(holdsFollow(null), false);
});
