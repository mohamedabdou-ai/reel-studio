import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as rule from '../engine/src/prepared-edit/endings.ts';
import * as gate from '../scripts/lib/endings.mjs';
import {reviewManifest} from './helpers/review-manifest.mjs';

const KEYWORD = 'قالب', HANDLE = '@example.creator';
const scene = (family, index, data = {}) => ({id: `s${index}`, family, layout: 'takeover', motion: 'quiet', fromFrame: index * 100, durationInFrames: 100, data});
const edit = (ending, families) => {
  const m = reviewManifest('scene-library-endings');
  m.source.totalFrames = 1000; m.segments = [{fromFrame: 0, toFrame: 1000}];
  m.creator = ending === null ? undefined : {displayName: 'Example', handle: HANDLE, ending: {cta: null, followCard: false, signOff: null, ...ending}};
  m.scenes = families.map((family, i) => scene(family, i, /comment/.test(family) ? {keyword: KEYWORD} : /follow/.test(family) ? {handle: HANDLE} : {}));
  return m;
};

test('the export gate and the editor read the ending rule from one file', async () => {
  for (const name of ['endingIssues', 'signoffCoverageIssues', 'tailFrameOf', 'CARTOON_ENDING']) assert.equal(gate[name], rule[name], name);
  assert.equal(typeof gate.resolveEnding, 'function');
  const source = await readFile(new URL('../engine/src/prepared-edit/endings.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from ['"][^'"]*scripts\//, 'the engine never imports the command line');
});

test('each place of the video holds the ending the profile asks for', () => {
  const both = {cta: KEYWORD, followCard: true}, list = ['intro', 'process', 'proof'];
  const slots = (ending) => list.map((_, i) => rule.endingSlot(edit(ending, list), i));
  assert.deepEqual(slots(both), [null, 'comment', 'follow']);
  assert.deepEqual(slots({cta: KEYWORD}), [null, null, 'comment']);
  assert.deepEqual(slots({followCard: true}), [null, null, 'follow']);
  assert.deepEqual(slots({}), [null, null, null]);
  assert.deepEqual(slots(null), [null, null, null], 'no creator profile, no ending');
  assert.equal(rule.endingSlot(edit(both, ['intro']), 0), 'follow', 'one scene: only the last place exists');
  assert.equal(rule.endingSlot(edit(both, list), 3, 4), 'follow', 'a scene added at the end takes the last place');
  assert.equal(rule.endingSlot(edit(both, list), 1, 4), null);
});

test('filling the slots gives an ending the gate accepts', () => {
  assert.deepEqual(rule.endingIssues(edit({cta: KEYWORD, followCard: true}, ['intro', 'comment', 'follow'])), []);
  assert.deepEqual(rule.endingIssues(edit({cta: KEYWORD, followCard: true}, ['intro', 'glide-comment', 'glide-follow'])), []);
  assert.deepEqual(rule.endingIssues(edit({cta: KEYWORD}, ['intro', 'comment'])), []);
  assert.deepEqual(rule.endingIssues(edit({followCard: true}, ['intro', 'follow'])), []);
  assert.deepEqual(rule.endingIssues(edit({}, ['intro', 'process'])), []);
  assert.equal(rule.endingIssues(edit(null, ['intro'])).length, 1);
});
