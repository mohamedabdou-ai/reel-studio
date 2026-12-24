import test from 'node:test';
import assert from 'node:assert/strict';
import {parseContent} from '../engine/src/review-editor/library/content.ts';
import {sampleOf} from '../engine/src/review-editor/library/sample.ts';
import {shotOf} from '../engine/src/review-editor/library/shot.ts';
import {entryFor, offersFor} from '../engine/src/review-editor/library/wall.ts';
import {validateManifest} from '../engine/src/review-editor/validate.ts';
import {DRAWN, STYLES, styleEdit} from './helpers/library-edits.mjs';

const waiting = (edit, text, options) => {
  const base = {edit, target: {kind: 'scene', id: edit.scenes[1].id}}, content = parseContent(text);
  return offersFor(base, DRAWN[edit.style] ?? new Set(), options).map((offer) => entryFor(base, content, offer, null)).filter((entry) => entry.state === 'waiting').map((entry) => ({entry, sample: sampleOf(base, entry, content)}));
};

test('a card that waits for other words shows its shape with neutral example words', () => {
  for (const style of STYLES) for (const options of [{}, {font: 'Alexandria'}]) for (const text of ['جملة واحدة واضحة', 'جملة طويلة\nأولًا\nثانيًا\nثالثًا\nرابعًا\nخامسًا\nسادسًا\nسابعًا']) {
    const edit = styleEdit(style, options), before = structuredClone(edit), all = waiting(edit, text, {unmeasured: true});
    assert.ok(all.length > 5, `${style}: ${all.length} cards wait`);
    assert.deepEqual(all.filter(({sample}) => !sample).map(({entry}) => entry.card.key), [], `${style} ${options.font ?? ''} has a card with no picture`);
    for (const {entry, sample} of all) { assert.ok(validateManifest(sample.edit).ok, entry.card.key); assert.equal(sample.scene.family, entry.card.family); assert.ok(!JSON.stringify(sample.scene.data).includes('جملة'), 'none of his words'); }
    assert.deepEqual(edit, before);
  }
});

test('a card that only lacks time shows the creator\'s own words', () => {
  const edit = styleEdit('section-deck'); edit.scenes[1].durationInFrames = 60; delete edit.transitions; delete edit.layoutTransitions;
  const short = waiting(edit, 'رتّب يومك\nاكتب المهام\nابدأ بالأهم\nراجع قبل النوم', {unmeasured: true}).filter(({entry}) => entry.placed.why.kind === 'length');
  assert.ok(short.length > 3);
  for (const {entry, sample} of short) if (sample) assert.match(JSON.stringify(sample.scene.data), /يومك|المهام/, entry.card.key);
});

test('an ending and a card made of the recorded words have none: the reason alone stands in their place', () => {
  const edit = styleEdit('section-deck', {ending: {cta: null, followCard: true}}), base = {edit, target: {kind: 'scene', id: edit.scenes.at(-1).id}}, content = parseContent('جملة');
  const entry = (family) => ({...offersFor(base, DRAWN['section-deck'], {unmeasured: true}).find(({card}) => card.family === family), placed: {ok: false, why: {kind: 'need', need: {ask: 'account'}}}, state: 'waiting', current: false, same: false});
  assert.equal(sampleOf(base, entry('follow'), content), null); assert.equal(sampleOf(base, entry('kinetic-text'), content), null);
});

test('only a scene that shows the recorded words carries them, so a caption edit draws no other card again', () => {
  const edit = styleEdit('section-deck'), spoken = {...edit.scenes[1], family: 'kinetic-text', data: {sourceIndices: [1, 2]}};
  assert.deepEqual(shotOf(edit, edit.scenes[0]).words, []);
  assert.deepEqual(shotOf(edit, spoken).words.map((word) => word.sourceIndex), [1, 2]);
});
