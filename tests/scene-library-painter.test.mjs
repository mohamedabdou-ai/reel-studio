import test from 'node:test';
import assert from 'node:assert/strict';
import {createPainter} from '../engine/src/review-editor/library/painter.ts';
import {playOnce} from '../engine/src/review-editor/shell/play-once.ts';
import {createEditorStore} from '../engine/src/review-editor/store.ts';
import {reviewManifest} from './helpers/review-manifest.mjs';

const wants = (entries) => new Map(Object.entries(entries));
const drain = (painter) => { const drawn = []; for (let key = painter.next(); key !== null; key = painter.next()) { painter.draw(key); drawn.push(key); } return drawn; };

test('cards on screen are drawn one by one in wall order, the others when they arrive', () => {
  const painter = createPainter((a, b) => a.text === b.text);
  painter.see(new Set(['c', 'a']));
  painter.want(wants({a: {text: '1'}, b: {text: '1'}, c: {text: '1'}}), ['a', 'b', 'c']);
  assert.equal(painter.shown('a'), null);
  assert.equal(painter.fresh('a'), false); assert.deepEqual(drain(painter), ['a', 'c']); assert.equal(painter.fresh('a'), true); assert.equal(painter.fresh('b'), false);
  painter.see(new Set(['b', 'c']));
  assert.deepEqual(drain(painter), ['b']);
});

test('a card whose picture did not change is not drawn again and keeps the same object', () => {
  const painter = createPainter((a, b) => a.text === b.text), first = {text: '1'};
  painter.see(new Set(['a', 'b']));
  painter.want(wants({a: first, b: {text: '1'}}), ['a', 'b']); drain(painter);
  painter.want(wants({a: {text: '1'}, b: {text: '2'}}), ['b', 'a']);
  assert.deepEqual(drain(painter), ['b']);
  assert.equal(painter.shown('a'), first);
});

test('a card that folds keeps its last picture, and new words that come back to the old ones ask for nothing', () => {
  const painter = createPainter((a, b) => a.text === b.text);
  painter.see(new Set(['a']));
  painter.want(wants({a: {text: '1'}}), ['a']); drain(painter);
  painter.want(wants({a: {text: '2'}}), ['a']); assert.equal(painter.fresh('a'), false, 'its words are the old ones'); painter.want(wants({a: {text: '1'}}), ['a']);
  assert.equal(painter.next(), null);
  painter.want(new Map(), []);
  assert.deepEqual(painter.shown('a'), {text: '1'});
  let told = 0; const off = painter.subscribe(() => told++);
  painter.want(wants({a: {text: '3'}}), ['a']); assert.equal(told, 0, 'wanting is not drawing');
  painter.draw('a'); assert.equal(told, 1); off();
});

test('a picture that failed is forgotten, so the same card starts from nothing with its next words', () => {
  const painter = createPainter((a, b) => a.text === b.text);
  painter.see(new Set(['a'])); painter.want(wants({a: {text: '1'}}), ['a']); drain(painter);
  painter.drop('a'); assert.equal(painter.shown('a'), null); assert.equal(painter.fresh('a'), false); assert.equal(painter.next(), null, 'and it is not tried again by itself');
  painter.want(wants({a: {text: '2'}}), ['a']); assert.equal(painter.shown('a'), null); assert.deepEqual(drain(painter), ['a']);
});

const bus = () => { let playing = false; const listeners = new Set(), log = []; const set = (value) => { if (playing === value) return; playing = value; for (const l of [...listeners]) l(); };
  return {log, play: () => { log.push('play'); set(true); }, pause: () => { log.push('pause'); set(false); }, isPlaying: () => playing, subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); }}; };
const editor = () => { const m = reviewManifest('play-once'); m.source.totalFrames = 600; m.segments = [{fromFrame: 0, toFrame: 600}]; return createEditorStore(m); };
const now = (run) => run();

test('the preview jumps to the scene, plays it once and rests', () => {
  const store = editor(), player = bus();
  playOnce(store, player, {from: 100, to: 180}, now);
  assert.equal(store.getSnapshot().playhead, 100); assert.deepEqual(player.log, ['play']);
  store.setPlayhead(150); assert.deepEqual(player.log, ['play']);
  store.setPlayhead(181); assert.deepEqual(player.log, ['play', 'pause']);
  player.play(); store.setPlayhead(300); assert.deepEqual(player.log, ['play', 'pause', 'play'], 'playing on by hand is left alone');
});

test('a preview that is already playing rests on the settled frame too', () => {
  const store = editor(), player = bus(); player.play();
  playOnce(store, player, {from: 100, to: 180}, now);
  assert.equal(store.getSnapshot().playhead, 100); assert.equal(player.isPlaying(), true);
  store.setPlayhead(181); assert.equal(player.isPlaying(), false);
});

test('a pause by hand, a jump elsewhere or another scene ends it', () => {
  for (const leave of [(store, player) => player.pause(), (store) => store.seek(20)]) {
    const store = editor(), player = bus();
    playOnce(store, player, {from: 100, to: 180}, now);
    leave(store, player); const before = player.log.length;
    player.play(); store.setPlayhead(200); assert.equal(player.log.length, before + 1, 'nobody pauses it any more');
  }
  const store = editor(), player = bus(), waiting = [];
  const stop = playOnce(store, player, {from: 100, to: 180}, (run) => waiting.push(run));
  stop(); waiting.forEach((run) => run()); assert.deepEqual(player.log, [], 'cancelled before it began');
});
