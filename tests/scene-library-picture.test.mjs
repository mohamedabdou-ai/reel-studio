import test from 'node:test';
import assert from 'node:assert/strict';
import {bundleEngine, setSsrFps, setSsrFrame} from './helpers/engine-bundle.mjs';
import {DRAWN, STYLES, libraryEdit, styleEdit} from './helpers/library-edits.mjs';
import {parseContent} from '../engine/src/review-editor/library/content.ts';
import {placeCard} from '../engine/src/review-editor/library/place.ts';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {offersFor} from '../engine/src/review-editor/library/wall.ts';
import {targetsOf} from '../engine/src/review-editor/library/target.ts';
import {cropTop, lookOf, restFrame, shotOf} from '../engine/src/review-editor/library/shot.ts';
import {ON_PURPOSE, lostWords} from '../scripts/lib/library-check-judge.mjs';
import {textNodes} from './helpers/markup.mjs';

const api = await bundleEngine(`
  import React from 'react';
  import {renderToStaticMarkup} from 'react-dom/server';
  import {PreparedEdit} from './engine/src/prepared-edit/PreparedEdit';
  import {CardScene} from './engine/src/review-editor/panels/_library-picture';
  const draw = (element) => renderToStaticMarkup(element);
  export const video = (edit, plate, headGuide) => draw(<PreparedEdit edit={edit} plate={plate} plates={[]} guides={false} headGuide={headGuide}/>);
  export const card = (props) => draw(<CardScene {...props}/>);
`, {ssr: true, media: true, plateStub: true, timeline: true});
const PLATE = {src: 'plate.mp4', width: 1080, height: 1920, segments: []};
const TEXT = 'ثلاث خطوات ترتب يومك\nاكتب المهام: في المساء\nابدأ بالأهم\nراجع قبل النوم';

const videoAt = (edit, frame, guide) => { setSsrFrame(frame); return api.video(edit, PLATE, guide); };
/** The scene as the card draws it: everything inside its marked element. */
const sceneIn = (html) => {
  const from = html.indexOf('>', html.indexOf('data-card-scene')) + 1, tag = /<(\/?)div\b[^>]*>/g;
  tag.lastIndex = from;
  for (let depth = 1, found; (found = tag.exec(html));) if (!(depth += found[1] ? -1 : 1)) return html.slice(from, found.index);
};
/** Without two things that differ on purpose: generated ids, and the sunburst, which a card draws as a flat twin (the browser check compares the two). */
const plain = (html) => html.replace(/(id="|href="#|url\(#)[^")]*/g, '$1').replace(/<div[^>]*><canvas[^>]*remotion\/starburst[^>]*><\/canvas><\/div>/g, '');

const strings = (value) => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];

/** Every card that fits is drawn by the wall and by the video, at the frame it rests on; the keys come back that are not the same picture. */
const compare = (edit, target, guide) => {
  const differ = [];
  let seen = 0;
  for (const {card} of offersFor({edit, target}, new Set(DRAWN[edit.style] ?? []), {unmeasured: true})) {
    const placed = placeCard(edit, target, card, parseContent(TEXT));
    if (!placed.ok) continue;
    const {scene} = placed, look = lookOf(placed.edit, {plate: PLATE}), rest = restFrame(scene, edit.source.fps);
    setSsrFrame(rest);
    const html = api.card({shot: shotOf(placed.edit, scene, guide), look, still: null}), drawn = plain(sceneIn(html));
    assert.ok(drawn.length > 100, `${card.key} draws something`);
    assert.doesNotMatch(html, /data-solid/, `${card.key} creates a WebGL canvas`);
    const film = videoAt(placed.edit, scene.fromFrame + rest, guide);
    assert.equal(/repeating-conic-gradient/.test(html), /remotion\/starburst/.test(film), `${card.key} has rays where the video has them`);
    if (!plain(film).includes(drawn)) differ.push(card.key);
    if (card.family !== 'arabic-type' && !ON_PURPOSE.some((meant) => meant.kind === 'lost' && meant.style === edit.style && meant.card === card.key)) assert.deepEqual(lostWords(textNodes(html), strings(scene.data), TEXT), [], `${card.key} shows every word it took`);
    seen++;
  }
  assert.ok(seen >= 3, `${seen} cards compared`);
  return differ;
};

for (const style of STYLES) test(`${style}: a card is the video's own scene, at the frame it rests on`, () => {
  const edit = styleEdit(style);
  assert.deepEqual(compare(edit, targetsOf(edit)[0]), []);
});

test('a card has what its place gives the scene: section number, chapter or brand colours, font, digits, spoken words, camera, and the head to clear', () => {
  const palette = {ground: '#101820', accent: '#1E6470', ink: '#FFFFFF', onAccent: '#FFFFFF'};
  for (const [style, paint] of [['grid-glide', (edit) => { edit.scenes[1].chapter = palette; }], ['kinetic-paper', (edit) => { edit.brand = palette; }]]) {
    const edit = styleEdit(style), at = edit.scenes[1].fromFrame;
    paint(edit);
    Object.assign(edit, {digits: 'arabic-indic', fontFamily: 'Tajawal', camera: [{atFrame: 0, scale: 1, focusX: 0.5, focusY: 0.4}, {atFrame: at, scale: 1.2, focusX: 0.4, focusY: 0.3}]});
    const guide = {version: 1, sourceSha256: edit.source.sha256, method: 'blazeface', scenes: edit.scenes.map(({id}) => ({id, status: 'ok', box: {x: 300, y: 200, width: 480, height: 560}, visibleFrames: 100, reason: null}))};
    assert.deepEqual(compare(edit, targetsOf(edit)[1], guide), []);
  }
});

test('a card creates no WebGL canvas under any look, and keeps the look it stands for', () => {
  const base = styleEdit('magazine-interview'), target = targetsOf(base)[0];
  for (const look of [{kind: 'film'}, {kind: 'paper'}, {kind: 'riso'}, {kind: 'blueprint'}]) for (const key of ['intro', 'statement', 'arabic-type:letters-snap', 'arabic-type:unblur']) {
    const edit = {...base, look}, offer = offersFor({edit, target}, new Set(DRAWN['magazine-interview']), {unmeasured: true}).find((item) => item.card.key === key);
    if (!offer) continue;
    const placed = placeCard(edit, target, offer.card, parseContent('جملة واحدة واضحة'));
    if (!placed.ok) continue;
    setSsrFrame(restFrame(placed.scene, edit.source.fps));
    const html = api.card({shot: shotOf(placed.edit, placed.scene), look: lookOf(placed.edit, {plate: PLATE}), still: null});
    assert.doesNotMatch(html, /data-solid/, `${look.kind} ${key}`);
    if (look.kind === 'film') assert.match(html, /mix-blend-mode:overlay/);
    if (look.kind === 'paper') assert.match(html, /mix-blend-mode:multiply/);
  }
});

test('the creator\'s own frame stands behind the scenes that show him, framed as the video frames it', () => {
  const edit = styleEdit('kinetic-paper'), target = targetsOf(edit)[0], look = lookOf(edit, {plate: PLATE});
  const shot = (layout) => ({...shotOf(edit, {...edit.scenes[0], layout}), window: false});
  setSsrFrame(0);
  assert.match(api.card({shot: shot('split'), look, still: 'data:image/jpeg;base64,AA'}), /<img[^>]*src="data:image\/jpeg/);
  assert.doesNotMatch(api.card({shot: shot('takeover'), look, still: 'data:image/jpeg;base64,AA'}), /<img[^>]*src="data:image\/jpeg/);
  assert.ok(target);
});

test('a long page rests after its last line has come in, because a page brings it one second before the end', () => {
  const edit = libraryEdit({style: 'magazine-interview', scenes: [['process', 360]], ending: {cta: 'دليل'}, tail: 60}), target = targetsOf(edit)[0], look = lookOf(edit, {plate: PLATE});
  for (const key of ['token-lens', 'comment-stack', 'route-stops', 'meter-receipt', 'ticket-offer', 'outcome', 'data-story']) {
    const card = CARDS.find((one) => one.key === key), placed = ['وفّرت 170 دقيقة\nقبل: 180 دقيقة\nبعد: 10 دقائق', 'رتّب يومك\nاكتب المهام: في ورقة'].map((text) => placeCard(edit, target, card, parseContent(text))).find(({ok}) => ok); assert.ok(placed, key);
    const at = (frame) => { setSsrFrame(frame); return api.card({shot: shotOf(placed.edit, placed.scene), look, still: null}); }, rest = restFrame(placed.scene, edit.source.fps);
    assert.equal(at(rest), at(placed.scene.durationInFrames - 5), key);
  }
});

test('the resting frame is inside the scene, the section is counted from its place, and an edit without a plate still draws', () => {
  assert.deepEqual([[100, 30], [150, 30], [360, 30], [300, 25], [1, 30]].map(([durationInFrames, fps]) => restFrame({durationInFrames}, fps)), [80, 120, 330, 275, 0]);
  const edit = styleEdit('section-deck'), takeovers = edit.scenes.filter((scene) => scene.layout === 'takeover');
  takeovers.forEach((scene, index) => assert.equal(shotOf(edit, scene).section, index + 1));
  assert.deepEqual(lookOf(edit, {plate: null}).plate, {src: '', width: 1080, height: 1920});
  assert.ok(cropTop('magazine-interview', {family: 'intro', layout: 'split'}) > cropTop('section-deck', {family: 'intro', layout: 'split'}));
  assert.ok(cropTop('section-deck', {family: 'arabic-type', layout: 'takeover'}) > cropTop('section-deck', {family: 'intro', layout: 'takeover'}));
});
