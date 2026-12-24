import test from 'node:test';
import assert from 'node:assert/strict';
import {ASK, PLACEHOLDERS, placeholderFields} from '../engine/src/review-editor/library/placeholders.ts';
import {TEMPLATE_DATA, deliverySampleFields, sceneDemoFields} from '../engine/src/review-editor/ops/demo.ts';
import {validateManifest} from '../engine/src/review-editor/validate.ts';
import {assertNoSampleText} from '../scripts/lib/editor-director.mjs';
import {ARABIC_SCENES} from './fixtures/arabic-scenes.mjs';
import {dialectIn} from './helpers/dialect.mjs';
import {reviewManifest} from './helpers/review-manifest.mjs';

const process = ARABIC_SCENES.find((scene) => scene.family === 'process');
const editWith = (scene) => {
  const m = reviewManifest('scene-library-placeholders');
  m.source.totalFrames = 400; m.segments = [{fromFrame: 0, toFrame: 400}];
  m.scenes = [scene]; m.purpose = 'delivery'; m.captions.status = 'reviewed'; m.captions.reviewer = 'Reviewed';
  return m;
};
const sample = (m) => validateManifest(m).issues.filter((issue) => issue.code === 'delivery:sample-text');

test('every placeholder tells the creator what to write, in neutral Arabic', () => {
  assert.ok(PLACEHOLDERS.size >= 10);
  assert.deepEqual([...PLACEHOLDERS].sort(), [...new Set(Object.values(ASK).flat())].sort());
  for (const phrase of PLACEHOLDERS) { assert.ok(phrase.startsWith('اكتب '), phrase); assert.deepEqual(dialectIn(phrase), []); }
});

test('a placeholder is found at any depth, and only when it is the whole field', () => {
  const [phrase] = PLACEHOLDERS;
  assert.deepEqual(placeholderFields({title: 'عنوان', steps: [{title: 'أول', detail: phrase}, {title: ` ${phrase} `, detail: 'ثان'}]}), ['steps.0.detail', 'steps.1.title']);
  assert.deepEqual(placeholderFields({title: `${phrase} في أول سطر`, note: 'اكتب أول جملة ثم سجّل'}), [], 'the creator may start a sentence with the same word');
  assert.deepEqual(placeholderFields(null), []);
});

test('a placeholder left in a family that had no sample check blocks the export in the editor and on the command line', () => {
  const left = structuredClone(process);
  left.data.steps[2] = {title: ASK.point[2], detail: ASK.detail};
  const m = editWith(left);
  assert.equal(sample(m).length, 1);
  assert.match(sample(m)[0].detail, /data\.steps\.2\.title, data\.steps\.2\.detail/);
  assert.throws(() => assertNoSampleText(m), /process still holds the template words at data\.steps\.2\.title/);
  assert.deepEqual(sceneDemoFields(left).filter((path) => path.startsWith('steps.2')), ['steps.2.title', 'steps.2.detail'], 'the scene card marks the fields');
  assert.deepEqual(sample(editWith(process)), []);
  assert.doesNotThrow(() => assertNoSampleText(editWith(process)));
});

test('a field that is both a template line and a library line is named once', () => {
  const list = structuredClone(ARABIC_SCENES.find((scene) => scene.family === 'checklist'));
  list.data.items[1].detail = ASK.detail;
  const found = sample(editWith(list));
  assert.equal(found.length, 1);
  assert.equal(found[0].detail.split('data.items.1.detail').length, 2);
});

test('the editor and the command line refuse the same scenes', () => {
  for (const family of ['verdict', 'claim-proof', 'layered-speaker', 'checklist', 'cutout-card', 'process', 'intro']) {
    const scene = {id: family, family, layout: 'takeover', motion: 'quiet', fromFrame: 0, durationInFrames: 400, data: structuredClone(TEMPLATE_DATA[family])}, m = editWith(scene);
    const refused = (() => { try { assertNoSampleText(m); return false; } catch { return true; } })();
    assert.equal(refused, deliverySampleFields(scene).length > 0, family);
    if (family === 'verdict') assert.equal(sample({...m, style: 'magazine-interview'}).length, 1, 'the editor says so before the export does');
  }
  assert.equal(deliverySampleFields({family: 'intro', data: TEMPLATE_DATA.intro}).length, 0, 'the gallery scenes keep their released rule');
});

test('a word the creator shares with the template is his own once the line beside it is', () => {
  const left = (family, change = {}) => sceneDemoFields({family, data: {...structuredClone(TEMPLATE_DATA[family]), ...change}});
  const rows = [{label: 'السهولة', value: 7, outOf: 10, atFrame: 24}, {label: 'السعر', value: 6, outOf: 10, atFrame: 36}];
  assert.deepEqual(left('claim-proof'), ['claim.0', 'claim.1', 'claim.2', 'rows.0.label', 'rows.1.label', 'diff.label', 'unit', 'note']);
  const receipt = {claim: ['الترتيب', 'يوفّر', 'الوقت'], note: 'قياس أسبوع', rows: [{label: 'قبل', value: 180}, {label: 'بعد', value: 10}], diff: {label: 'الفرق', value: 170}};
  const asked = {question: 'هل تستحق التجربة؟', verdict: 'تستحق'};
  assert.ok(left('claim-proof', {...receipt, note: TEMPLATE_DATA['claim-proof'].note}).includes('rows.0.label'), 'the note still calls the numbers an example');
  assert.ok(left('claim-proof', {...receipt, claim: TEMPLATE_DATA['claim-proof'].claim}).includes('claim.1'), 'the whole sample sentence is still there');
  assert.deepEqual(left('claim-proof', receipt), []);
  assert.ok(left('verdict', {rows, question: asked.question}).includes('rows.0.label'));
  assert.deepEqual(left('verdict', {rows, ...asked}), []);
  // The numbers of the template are an example too: a sentence of his own above them does not make them his, and neither do other cue frames.
  const later = TEMPLATE_DATA.verdict.rows.map((row) => ({...row, atFrame: row.atFrame + 6}));
  for (const [family, own] of [['claim-proof', {claim: receipt.claim, note: receipt.note}], ['verdict', asked], ['verdict', {...asked, rows: later}]]) {
    assert.ok(deliverySampleFields({family, data: {...structuredClone(TEMPLATE_DATA[family]), ...own}}).includes('rows.0.label'), `${family}: the table is still the one of the template`);
  }
  // Neither does turning the rows around, a space after a label or a new name over the same numbers: what is on screen is still the example.
  const table = (family, change) => { const data = structuredClone(TEMPLATE_DATA[family]); change(data); return deliverySampleFields({family, data: {...data, ...(family === 'verdict' ? asked : {claim: receipt.claim, note: receipt.note})}}); };
  assert.deepEqual(table('verdict', (data) => data.rows.pop()), [], 'he took a row out, and these two are what a review says'); assert.ok(table('verdict', (data) => data.rows.reverse()).length); assert.ok(table('claim-proof', (data) => { data.rows[0].label += ' '; }).length); assert.ok(table('claim-proof', (data) => data.rows.reverse()).length);
  assert.ok(table('claim-proof', (data) => { data.rows[0].label = 'قبل الترتيب'; }).length, 'a new name over the same numbers');
  assert.deepEqual(table('claim-proof', (data) => { data.rows[0].value = 45; data.diff.value = 30; }), [], 'numbers of his own make the table his');
  assert.deepEqual(left('layered-speaker', {words: [{place: 'behind', text: 'الفرق', atFrame: 6}, {place: 'right', text: 'كبير', atFrame: 30}]}), []);
  assert.deepEqual(left('layered-speaker'), ['words.0.text', 'words.1.text', 'words.2.text']);
  assert.deepEqual([left('chapter-quote').includes('chapter'), left('kinetic-text').filter((path) => ['lang', 'enter'].includes(path))], [false, []]);
});
