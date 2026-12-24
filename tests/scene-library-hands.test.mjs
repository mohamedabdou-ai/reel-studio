import test from 'node:test';
import assert from 'node:assert/strict';
import {createHands} from '../engine/src/review-editor/library/hands.ts';
import {createSession} from '../engine/src/review-editor/library/session.ts';
import {restFrame} from '../engine/src/review-editor/library/shot.ts';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {createEditorStore} from '../engine/src/review-editor/store.ts';
import {libraryEdit} from './helpers/library-edits.mjs';

const TEXT = 'رتّب يومك من المساء\nاكتب المهام\nابدأ بالأهم\nراجع قبل النوم';
const cardNamed = (key) => CARDS.find((card) => card.key === key) ?? assert.fail(`no card ${key}`);
/** The real store and session, a player that only counts, and a director that writes down what it was told. */
function open({scenes = [['intro', 150], ['process', 150, {after: 90}], ['proof', 180]], later = (run) => run()} = {}) {
  const store = createEditorStore(libraryEdit({scenes})), session = createSession(store), told = [], listeners = new Set();
  let playing = false;
  const set = (value) => { if (playing !== value) { playing = value; for (const listener of [...listeners]) listener(); } };
  const bus = {play: () => set(true), pause: () => set(false), isPlaying: () => playing, subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); }};
  const hands = createHands({store, session, director: {stop: () => told.push('stop'), hover: (key) => told.push(key)}, bus, later});
  session.open(); session.write({text: TEXT});
  return {store, session, hands, bus, told, head: () => store.getSnapshot().playhead, edit: () => store.getSnapshot().manifest};
}

test('a click puts the card in the video, ends the tour and plays the scene once', () => {
  const {hands, told, bus, store, head, edit} = open(), before = edit();
  assert.equal(hands.use(cardNamed('statement')), null);
  assert.equal(edit().scenes[0].family, 'statement'); assert.notEqual(edit(), before); assert.ok(told.includes('stop'));
  assert.equal(head(), 0); assert.equal(bus.isPlaying(), true);
  store.setPlayhead(restFrame(edit().scenes[0], 30)); assert.equal(bus.isPlaying(), false, 'it rests on the settled frame');
});

test('a card that cannot be used says why and moves nothing', () => {
  const {hands, session, bus, edit} = open(), before = edit();
  session.write({text: 'رتّب يومك'});
  assert.equal(hands.use(cardNamed('process')).kind, 'need');
  assert.equal(edit(), before); assert.equal(bus.isPlaying(), false);
});

test('the way back stops the preview on the scene that came back, even in the middle of playing the new one', () => {
  const {hands, store, bus, edit, head} = open(), before = edit();
  hands.use(cardNamed('statement')); store.setPlayhead(40); assert.equal(bus.isPlaying(), true);
  assert.deepEqual(hands.back(), []);
  assert.deepEqual(edit(), before); assert.equal(bus.isPlaying(), false); assert.equal(head(), restFrame(before.scenes[0], 30));
  store.setPlayhead(300); assert.equal(head(), 300, 'nobody watches the player any more');
  assert.equal(hands.back(), null, 'nothing is left to take back');
});

test('the way back taken before the preview started leaves it standing', () => {
  const waiting = [], {hands, bus, edit, head} = open({later: (run) => waiting.push(run)});
  hands.use(cardNamed('statement')); hands.back(); for (const run of waiting) run();
  assert.equal(bus.isPlaying(), false); assert.equal(head(), restFrame(edit().scenes[0], 30));
});

test('the tour ends before the video changes, and again with the way back; without a way back nothing moves', () => {
  const {hands, store, told, bus, head} = open(), seen = []; store.subscribe(() => seen.push(told.length));
  hands.use(cardNamed('statement')); assert.equal(seen[0], 1, 'one stop was told before the first change');
  told.length = 0; hands.back(); assert.ok(told.includes('stop'));
  store.seek(40); bus.play(); told.length = 0; assert.equal(hands.back(), null); assert.deepEqual([told, head(), bus.isPlaying()], [[], 40, true]);
});

test('taking back an added scene shows the gap it left from its first frame', () => {
  const {hands, session, store, edit, head} = open(), before = edit();
  store.seek(320); session.open(); session.aim({kind: 'gap', from: 300, to: 390}); session.write({text: TEXT});
  assert.equal(hands.use(cardNamed('statement')), null); assert.equal(edit().scenes.length, 4);
  hands.back(); assert.deepEqual(edit().scenes, before.scenes); assert.equal(head(), 300);
});

test('the arrows show each place at rest and stop a preview that was playing', () => {
  const {hands, session, bus, head} = open();
  bus.play(); hands.step(1);
  assert.deepEqual(session.getState().target, {kind: 'scene', id: 'process'}); assert.equal(head(), 150 + 120); assert.equal(bus.isPlaying(), false);
  hands.step(1); assert.equal(session.getState().target.kind, 'gap'); assert.equal(head(), 300);
  hands.step(-1); hands.step(-1); assert.equal(head(), 120);
  bus.play(); hands.step(-1); assert.equal(head(), 120); assert.equal(bus.isPlaying(), true, 'there is nothing before the first place, so nothing happens');
});

test('the pointer wins over the keyboard, and leaving a card only clears that card', () => {
  const {hands, told} = open();
  hands.point('a', 'keys', true); hands.point('b', 'mouse', true); hands.point('c', 'mouse', true); hands.point('b', 'mouse', false); hands.point('c', 'mouse', false); hands.point('a', 'keys', false);
  assert.deepEqual(told, ['a', 'b', 'c', 'c', 'a', null]);
});

test('playing the preview ends the tour until the tab is closed', () => {
  const {hands, told, bus} = open();
  bus.play(); assert.deepEqual(told, ['stop']); bus.pause(); assert.deepEqual(told, ['stop']);
  hands.close(); bus.play(); assert.deepEqual(told, ['stop']);
});

test('closing the tab in the middle of a scene still lets the preview rest', () => {
  const {hands, store, bus, edit} = open();
  hands.use(cardNamed('statement')); hands.close(); assert.equal(bus.isPlaying(), true);
  store.setPlayhead(restFrame(edit().scenes[0], 30)); assert.equal(bus.isPlaying(), false);
});
