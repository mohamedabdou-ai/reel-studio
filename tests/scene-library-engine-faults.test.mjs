import test from 'node:test';
import assert from 'node:assert/strict';
import {arabicTypeTemplateData} from '../engine/src/arabic-type/schema.ts';
import {arabicTypeMinimumSeconds} from '../engine/src/arabic-type/timing.ts';
import {KIT_TEMPLATE_FAMILIES, kitLeastFrames, kitTemplate} from '../engine/src/review-editor/ops/templates.ts';
import {secondsText} from '../engine/src/review-editor/ops/util.ts';
import {explainEnglish} from '../engine/src/review-editor/ops/explain.ts';
import {addSceneFromTemplate} from '../engine/src/review-editor/ops/scenes.ts';
import {dialectIn} from './helpers/dialect.mjs';
import {reviewManifest} from './helpers/review-manifest.mjs';
import {bundleEngine, setSsrFrame} from './helpers/engine-bundle.mjs';
import {ARABIC_SCENES} from './fixtures/arabic-scenes.mjs';
import {contrastRatio} from '../engine/src/core/chapters.ts';
import {slotBoard, SLOT} from '../engine/src/styles/magazine-interview/designs/slot-board.ts';

/** An edit whose only free room is `frames` long, right at the start. */
const gapOf = (frames, fps = 30) => {
  const m = reviewManifest('library-faults');
  m.source.fps = fps;
  m.source.totalFrames = frames + fps * 10;
  m.segments = [{fromFrame: 0, toFrame: m.source.totalFrames}];
  m.scenes = [{...m.scenes[0], fromFrame: frames, durationInFrames: fps * 10}];
  return m;
};

test('the least length of a kit template is one figure, shared by the template and the add action', () => {
  for (const fps of [24, 25, 30, 50, 60]) for (const family of KIT_TEMPLATE_FAMILIES) {
    const least = kitLeastFrames(family, fps);
    assert.equal(least, Math.ceil((family === 'arabic-type' ? arabicTypeMinimumSeconds(arabicTypeTemplateData) : 2) * fps), `${family} at ${fps}`);
    assert.equal(kitTemplate(family, fps, least).frames, least);
    assert.throws(() => kitTemplate(family, fps, least - 1), new RegExp(`at least ${least} frames`));
  }
});

test('a writing move in a gap that is too short is refused with the length it needs, and never throws', () => {
  for (const fps of [25, 30, 60]) {
    const least = kitLeastFrames('arabic-type', fps);
    for (const frames of [Math.ceil(2 * fps), least - 1]) {
      const result = addSceneFromTemplate(gapOf(frames, fps), 'arabic-type', {atFrame: 0});
      assert.equal(result.ok, false, `${frames} frames at ${fps}`);
      assert.ok(result.reason.includes(secondsText(least, fps)), result.reason);
      assert.deepEqual(dialectIn(result.reason), []);
    }
    assert.equal(addSceneFromTemplate(gapOf(least, fps), 'arabic-type', {atFrame: 0}).ok, true, `${least} frames at ${fps}`);
  }
});

test('a length asked for by hand that is too short names the length too', () => {
  const m = gapOf(300);
  const result = addSceneFromTemplate(m, 'arabic-type', {atFrame: 0, durationInFrames: 70});
  assert.equal(result.ok, false);
  assert.ok(result.reason.includes(secondsText(kitLeastFrames('arabic-type', 30), 30)), result.reason);
});

test('seconds are written in neutral Arabic and always rounded up', () => {
  assert.equal(secondsText(60, 30), 'ثانيتين');
  assert.equal(secondsText(90, 30), '3 ثوانٍ');
  assert.equal(secondsText(91, 30), '3.1 ثانية');
  assert.equal(secondsText(93, 30), '3.1 ثانية');
  assert.equal(secondsText(330, 30), '11 ثانية');
  assert.equal(secondsText(1, 30), '0.1 ثانية');
});

test('the refusal of a writing move that is too long for its scene is written in Arabic with the length', () => {
  const text = explainEnglish('hook: pen-write intro needs at least 128 frames at 30 fps');
  assert.ok(text.includes('hook') && text.includes('4.3 ثانية'), text);
  assert.deepEqual(dialectIn(text), []);
  assert.ok(explainEnglish('hook: pen-write intro needs at least 107 frames at 25 fps').includes('4.3 ثانية'));
});

const api = await bundleEngine(`
 import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
 import {CAPTION_DESIGNS} from './engine/src/styles/caption-designs';
 import {FAMILY_DESIGNS} from './engine/src/styles/family-designs';
 import {NAVY, CREAM} from './engine/src/styles/magazine-interview/system/base';
 import {MAGAZINE_CAPTION} from './engine/src/styles/magazine-interview/theme';
 export {NAVY, CREAM, MAGAZINE_CAPTION};
 const geometry = {windowTop: 0, windowHeight: 1920, videoWidth: 1080, videoLeft: 0, videoTop: 0};
 export const caption = (scene) => renderToStaticMarkup(<CAPTION_DESIGNS.magazine text="جملة للتجربة" scene={scene} center={1345}/>);
 export const page = (style, scene) => { const C = FAMILY_DESIGNS[style][scene.family]; return C ? renderToStaticMarkup(<C scene={scene} style={style} seam={1080} sectionIndex={1} words={[]} aspect={16 / 9} geometry={geometry}/>) : null; };
`, {ssr: true, media: true, timeline: true});
const fixture = (family, data) => ({...structuredClone(ARABIC_SCENES.find((scene) => scene.family === family)), ...(data ? {data} : {})});
const PAPERS = new RegExp([api.NAVY.ground, api.CREAM.ground].join('|'), 'i');

test('a magazine caption can be read on every full-screen page the style draws', () => {
  setSsrFrame(100);
  let pages = 0;
  for (const scene of ARABIC_SCENES.filter((item) => item.layout === 'takeover')) {
    const html = api.page('magazine-interview', scene);
    const ground = html?.match(PAPERS)?.[0];
    if (!ground) continue;
    const ink = api.caption(scene).match(/color:(#[0-9a-f]{6});white-space/i)[1];
    assert.ok(contrastRatio(ink, ground) >= 7, `${scene.id}: caption ${ink} on ${ground}`);
    pages++;
  }
  assert.ok(pages >= 18, `only ${pages} pages were compared`);
});

const {MAGAZINE_CAPTION} = api;
const boardBottom = (board) => board.top + board.height;
const TITLES = [[0, 0], [145.6, 56], [283.2, 56], [361.92, 56], [424, 56]];
/** The released lines of figures.tsx, in their order, so a float that moves by one bit is seen. */
const releasedBoard = ({digits, widest, title, gap, unit}) => {
  const cell = Math.min(300, Math.floor(950 / digits)), size = Math.min(480, Math.floor(100 * cell * 0.8 / widest));
  const row = Math.round(size * 1.02), window = Math.round(row * 1.28), height = 44 + window + (unit ? 104 : 0);
  const titleTop = 296 + Math.max(0, 1150 - 296 - title - gap - height) * 0.45;
  return {cell, size, row, window, height, titleTop, top: titleTop + title + gap};
};
test('the number board never reaches the caption rule, and one that ended above it is exactly the released one', () => {
  let same = 0, smaller = 0;
  for (const digits of [1, 2, 3, 4, 5, 6]) for (const widest of [54.3, 62]) for (const [title, gap] of TITLES) for (const unit of [false, true]) {
    const page = {digits, widest, title, gap, unit}, board = slotBoard(page), old = releasedBoard(page), name = JSON.stringify(page);
    if (boardBottom(old) <= MAGAZINE_CAPTION.takeoverTop) { assert.deepEqual(board, old, name); same++; continue; }
    assert.ok(boardBottom(board) <= MAGAZINE_CAPTION.takeoverTop - 28, `${name}: ${boardBottom(board)}`);
    assert.ok(board.size < old.size && board.size >= 200, `${name}: ${board.size}`);
    assert.equal(board.top, SLOT.top + title + gap); smaller++;
  }
  assert.ok(same >= 60 && smaller >= 10, `${same} the same, ${smaller} smaller`);
});
test('the unit under the drawn board ends above the caption rule', () => {
  setSsrFrame(100);
  const html = api.page('magazine-interview', {...fixture('figures'), data: {variant: 'slot', value: 12, label: 'عدد الساعات التي يوفرها الترتيب الجيد للمونتاج في كل أسبوع', unit: 'ساعة'}});
  const top = Number(html.slice(0, html.indexOf('ساعة</div>')).match(/position:absolute;top:([\d.]+)px;(?:right|left):[\d.]+px;width:[\d.]+px;direction/g).at(-1).match(/top:([\d.]+)/)[1]);
  assert.ok(top + 70 <= MAGAZINE_CAPTION.takeoverTop - 28, `the unit starts at ${top}`);
});

const missing = (title, count = 3) => ({...fixture('checklist'), data: {kicker: 'قائمة', title, variant: 'missing',
  items: Array.from({length: count}, (_, i) => ({label: `النقطة ${i + 1}`, detail: 'التفصيل', atFrame: 10 + i * 10}))}});
const slips = (html) => [...html.matchAll(/data-paper-id="miss-\d"[^>]*top:([\d.-]+)px[^>]*height:([\d.]+)px/g)].map((hit) => ({top: Number(hit[1]), height: Number(hit[2])}));
/** Each title line is a nowrap block that starts at the headline's font size. */
const titleLines = (html) => [...html.matchAll(/position:relative;height:([\d.]+)px;line-height:[\d.]+px;font-size:([\d.]+)px/g)].map((hit) => ({box: Number(hit[1]), size: Number(hit[2])}));

test('a long title of the paper-collage missing list takes two lines and pushes the slips down', () => {
  setSsrFrame(150);
  const short = api.page('paper-collage', missing('ينقصها ثلاثة')), long = api.page('paper-collage', missing('ثلاثة أشياء تنقص فيديوهاتك الآن'));
  assert.equal(titleLines(short).length, 1);
  assert.equal(titleLines(long).length, 2);
  // A title that stands inside its 950 px column on one line keeps it: nothing was cut there, so nothing changes.
  assert.equal(titleLines(api.page('paper-collage', missing('تنقصها ثلاثة أشياء'))).length, 1);
  assert.ok(titleLines(long).every((line) => line.size >= 96));
  assert.ok(slips(long)[0].top > slips(short)[0].top);
  // The sizes of a slip belong to the layout, never to its entrance: while the slips come in, no size is drawn that is not there at rest.
  for (const count of [3, 5]) {
    const sizes = (frame) => { setSsrFrame(frame); return new Set([...api.page('paper-collage', missing('ثلاثة أشياء تنقص فيديوهاتك الآن', count)).matchAll(/(?:font-size|line-height):[\d.]+px/g)].map((hit) => hit[0])); };
    const rest = sizes(150);
    for (const frame of [20, 24, 30]) assert.deepEqual([...sizes(frame)].filter((size) => !rest.has(size)), [], `${count} slips at frame ${frame}`);
  }
  for (const count of [1, 2, 3, 4, 5]) {
    const list = slips(api.page('paper-collage', missing('ثلاثة أشياء تنقص فيديوهاتك الآن', count)));
    assert.equal(list.length, count);
    assert.ok(list.at(-1).top + list.at(-1).height <= 1152, `${count} slips end at ${list.at(-1).top + list.at(-1).height}`);
    for (let i = 1; i < count; i++) assert.ok(list[i].top - list[i - 1].top >= list[i].height - 4, `${count} slips: number ${i + 1} covers the one above it`);
  }
});
