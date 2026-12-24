import test from 'node:test';
import assert from 'node:assert/strict';
import {LIBRARY_TEXT, amountLabel, clickLine, countText, leftLine, noShapes, targetLine} from '../engine/src/review-editor/panels/library-text.ts';
import {numbersIn} from '../engine/src/review-editor/library/content.ts';
import {EDGE_AR} from '../engine/src/review-editor/library/place.ts';
import {dialectIn} from './helpers/dialect.mjs';
import {libraryEdit} from './helpers/library-edits.mjs';

const edit = libraryEdit({scenes: [['intro', 125], ['process', 120, {after: 90}], ['proof', 180]]}), click = (more) => ({id: 'process', original: edit.scenes[1], placed: edit.scenes[1], taken: null, text: '', removed: [], sounds: false, shown: true, ...more});

test('the target says which scene is replaced, or where a new one goes', () => {
  assert.deepEqual(targetLine(edit, {kind: 'scene', id: 'process'}), {title: 'تبديل المشهد 2 من 3', time: '0:04 – 0:08', note: null});
  assert.deepEqual(targetLine(edit, {kind: 'gap', from: 245, to: 335}), {title: 'إضافة هنا', time: '0:08 – 0:11', note: null});
  const own = {...edit, scenes: [{...edit.scenes[0], family: 'project-scene'}, ...edit.scenes.slice(1)]};
  assert.equal(targetLine(own, {kind: 'scene', id: 'intro'}).note, 'مشهد خاص بهذا الفيديو');
  // A scene shorter than the clock's second still shows a start and an end.
  assert.equal(targetLine({...edit, scenes: [{...edit.scenes[0], fromFrame: 40, durationInFrames: 75}]}, {kind: 'scene', id: 'intro'}).time, '0:01 – 0:04');
});

test('the bar after a click says what was done and what left with the old scene', () => {
  assert.equal(clickLine(edit, click()), 'تم تبديل المشهد 2');
  assert.equal(clickLine(edit, click({removed: ['before']})), 'تم تبديل المشهد 2 · أزلنا الانتقال قبله');
  assert.equal(clickLine(edit, click({removed: ['camera', 'before'], sounds: true})), 'تم تبديل المشهد 2 · أزلنا حركة الكاميرا داخله والانتقال قبله · راجع المؤثرات داخله');
  assert.equal(clickLine(edit, click({original: null})), 'تمت إضافة المشهد 2');
});

test('going back names what could not come back with the scene', () => {
  assert.equal(leftLine([]), null);
  assert.equal(leftLine(['after', 'join']), 'رجع المشهد. تعذّر إرجاع الانتقال بعده والربط مع المشهد المجاور لأن ما حوله تغيّر.');
});

test('counts read as Arabic says them', () => {
  assert.deepEqual([1, 2, 3, 10, 11, 25].map((n) => countText(n, 'ready')), ['شكل جاهز', 'شكلان جاهزان', '3 أشكال جاهزة', '10 أشكال جاهزة', '11 شكلًا جاهزًا', '25 شكلًا جاهزًا']);
  assert.deepEqual([1, 2, 5, 12].map((n) => countText(n, 'points')), ['نقطة واحدة', 'نقطتان', '5 نقاط', '12 نقطة']);
});

test('a number is named as it was typed, with what it counts, once', () => {
  const labels = (text) => numbersIn(text).map(amountLabel);
  assert.deepEqual(labels('من 180 دقيقة إلى 10 دقائق'), ['180 دقيقة', '10 دقائق']);
  assert.deepEqual(labels('خصم 50% ونجح 7 من 10'), ['50%', '7 من 10']);
  assert.deepEqual(labels('نمت 3 ساعات ونصف'), ['3 ساعات ونصف']);
  assert.deepEqual(labels('كسبت 5 من 10 ساعات في 2026'), ['5 من 10 ساعات', '2026']);
  assert.deepEqual(['وصلنا 50 ألف متابع', 'خدمنا 500+ عميل', 'خصم 20 في المية', 'كسبت $500', 'التقييم 9 على 10'].flatMap(labels), ['50 ألف متابع', '500+ عميل', '20 في المية', '$500', '9 على 10']);
});

test('every new string is neutral Arabic', () => {
  const strings = [...Object.values(LIBRARY_TEXT), ...Object.values(EDGE_AR), leftLine(['before']), clickLine(edit, click({removed: ['layout'], sounds: true})), countText(3, 'ready'), noShapes(0), noShapes(1)];
  assert.ok(strings.length > 20); for (const text of strings) { assert.match(text, /\p{Script=Arabic}/u); assert.deepEqual(dialectIn(text), [], text); assert.doesNotMatch(text, /[؟!]{2}|\.\.\./, text); }
});

test('a meaning the style has no shape for never denies the general shapes that stand below the line', () => {
  assert.equal(noShapes(0), 'لا توجد أشكال من هذا النوع لهذا المشهد');
  assert.equal(noShapes(16), 'لا توجد أشكال مصمّمة لستايلك من هذا النوع');
});
