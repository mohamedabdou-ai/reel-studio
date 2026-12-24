import test from 'node:test';
import assert from 'node:assert/strict';
import {TOUR, nextStart, playOf, quietTour, tour} from '../engine/src/review-editor/library/tour.ts';

const run = (events, state = quietTour) => events.reduce(tour, state);
const playing = (state, keys) => keys.filter((key) => playOf(state, key) === 'tour');
const KEYS = ['a', 'b', 'c', 'd', 'e'];
const start = (now = 0) => run([{type: 'wall', keys: KEYS}, {type: 'settled', now}]);

test('the first three start half a second apart, in wall order, and never more than three move', () => {
  let s = start();
  assert.deepEqual(playing(s, KEYS), ['a']); assert.equal(nextStart(s), 500);
  s = tour(s, {type: 'tick', now: 500}); assert.deepEqual(playing(s, KEYS), ['a', 'b']);
  s = tour(s, {type: 'tick', now: 1000}); assert.deepEqual(playing(s, KEYS), ['a', 'b', 'c']);
  s = tour(s, {type: 'tick', now: 5000}); assert.deepEqual(playing(s, KEYS), ['a', 'b', 'c']); assert.equal(nextStart(s), null);
});

test('a card that ends, scrolls away or folds gives its place to the next, and tours once per text', () => {
  let s = run([{type: 'tick', now: 500}, {type: 'tick', now: 1000}, {type: 'ended', key: 'a'}, {type: 'tick', now: 4000}], start());
  assert.deepEqual(playing(s, KEYS), ['b', 'c', 'd']); assert.equal(playOf(s, 'a'), 'rest');
  s = run([{type: 'wall', keys: ['a', 'c', 'd', 'e']}, {type: 'tick', now: 4600}], s);
  assert.deepEqual(playing(s, KEYS), ['c', 'd', 'e'], 'b scrolled away');
  s = run([{type: 'wall', keys: KEYS}, {type: 'ended', key: 'c'}, {type: 'ended', key: 'd'}, {type: 'ended', key: 'e'}, {type: 'tick', now: 9000}], s);
  assert.deepEqual(playing(s, KEYS), [], 'every card toured once');
  s = run([{type: 'typed'}, {type: 'settled', now: 10000}], s); assert.deepEqual(playing(s, KEYS), ['a'], 'new words start a new tour');
});

test('a card that scrolls into view later joins the tour', () => {
  let s = run([{type: 'wall', keys: ['a']}, {type: 'settled', now: 0}, {type: 'ended', key: 'a'}]);
  s = run([{type: 'wall', keys: ['a', 'z']}, {type: 'tick', now: 3000}], s); assert.deepEqual(playing(s, ['a', 'z']), ['z']);
});

test('pointing at a card loops it and leaves two places for the tour', () => {
  let s = run([{type: 'tick', now: 500}, {type: 'tick', now: 1000}, {type: 'hover', key: 'e'}], start());
  assert.equal(playOf(s, 'e'), 'loop'); assert.equal(playing(s, KEYS).length, TOUR.besideHover);
  s = tour(s, {type: 'hover', key: null}); assert.equal(playOf(s, 'e'), 'rest');
  s = tour(s, {type: 'tick', now: 3000}); assert.deepEqual(playing(s, KEYS), ['a', 'b', 'c'], 'the card that made room plays next');
});

test('a frozen card is let go when its new words are drawn', () => {
  let s = tour(tour(start(), {type: 'tick', now: 500}), {type: 'typed'});
  s = tour(s, {type: 'drawn', key: 'a'}); assert.deepEqual(KEYS.map((key) => playOf(s, key)), ['rest', 'frozen', 'rest', 'rest', 'rest']);
  assert.equal(tour(s, {type: 'drawn', key: 'a'}), s, 'nothing changes for a card that is not frozen');
});

test('with the same words the tour goes on where it stood: what plays plays on, what has played rests', () => {
  let s = run([{type: 'tick', now: 500}, {type: 'ended', key: 'a'}, {type: 'settled', now: 600, same: true}], start());
  assert.deepEqual(playing(s, KEYS), ['b'], 'the half second between two starts still holds');
  s = tour(s, {type: 'tick', now: 1000}); assert.deepEqual(playing(s, KEYS), ['b', 'c']);
  s = run([{type: 'stop'}, {type: 'settled', now: 5000, same: true}], s); assert.deepEqual(playing(s, KEYS), ['d'], 'after a click, a filter lets in only what has not had its turn');
});

test('a key press freezes what moves until the new words land; a click or the preview ends it', () => {
  let s = tour(tour(start(), {type: 'tick', now: 500}), {type: 'typed'});
  assert.deepEqual(KEYS.map((key) => playOf(s, key)), ['frozen', 'frozen', 'rest', 'rest', 'rest']); assert.equal(nextStart(s), null);
  s = tour(s, {type: 'settled', now: 2000}); assert.deepEqual(playing(s, KEYS), ['a']); assert.equal(playOf(s, 'b'), 'rest');
  s = tour(s, {type: 'stop'}); assert.ok(KEYS.every((key) => playOf(s, key) === 'rest'));
  assert.deepEqual(playing(tour(s, {type: 'tick', now: 9000}), KEYS), []);
});
