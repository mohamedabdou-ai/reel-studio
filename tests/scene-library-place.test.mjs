import test from 'node:test';
import assert from 'node:assert/strict';
import {endingAt, spotOf, stepTarget, targetAt, targetsOf} from '../engine/src/review-editor/library/target.ts';
import {libraryEdit} from './helpers/library-edits.mjs';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {parseContent} from '../engine/src/review-editor/library/content.ts';
import {memoryHolds, placeCard, restoreScene, whyNot} from '../engine/src/review-editor/library/place.ts';
import {PLACEHOLDERS} from '../engine/src/review-editor/library/placeholders.ts';
import {sceneDemoFields} from '../engine/src/review-editor/ops/demo.ts';
import {getIn} from '../engine/src/review-editor/ops/paths.ts';
import {validateManifest} from '../engine/src/review-editor/validate.ts';
import {endingIssues} from '../engine/src/prepared-edit/endings.ts';
import limits from '../engine/src/review-editor/library/limits.json' with {type: 'json'};
import {LETTER} from '../engine/src/review-editor/library/letters.ts';
import {FONT_CHOICES} from '../engine/src/styles/types.ts';
import {dialectIn} from './helpers/dialect.mjs';
import {STYLES, styleEdit} from './helpers/library-edits.mjs';

const ids = (edit) => targetsOf(edit).map((target) => target.kind === 'scene' ? target.id : `${target.from}-${target.to}`);
const BOTH = {cta: 'خطة', followCard: true};

test('targets are the scenes in order and the empty stretches of two seconds or more', () => {
  const edit = libraryEdit({scenes: [['intro', 120], ['process', 120, {after: 30}], ['statement', 120]], tail: 90});
  edit.scenes[1].fromFrame += 70; edit.scenes[2].fromFrame += 70; edit.segments[0].toFrame += 70; edit.source.totalFrames += 70;   // 120-190 empty, 310-340 empty
  assert.deepEqual(ids(edit), ['intro', '120-190', 'process', 'statement', '460-550']);
  assert.deepEqual(targetAt(edit, 10), {kind: 'scene', id: 'intro'});
  assert.deepEqual(targetAt(edit, 150), {kind: 'gap', from: 120, to: 190});
  assert.deepEqual(targetAt(edit, 10, 'process'), {kind: 'scene', id: 'process'}, 'the selected scene wins over the playhead');
  assert.deepEqual(targetAt(edit, 320), {kind: 'scene', id: 'statement'}, 'a stretch that is too short points at the next scene');
  assert.deepEqual(stepTarget(edit, {kind: 'scene', id: 'intro'}, 1), {kind: 'gap', from: 120, to: 190});
  assert.equal(stepTarget(edit, {kind: 'scene', id: 'intro'}, -1), null);
  assert.deepEqual(spotOf(edit, {kind: 'gap', from: 120, to: 190}), {index: 1, from: 120, room: 70, old: null});
  assert.equal(spotOf(edit, {kind: 'gap', from: 100, to: 190}), null, 'a gap that is no longer empty is not a place');
  assert.equal(spotOf(edit, {kind: 'scene', id: 'gone'}), null);
});

test('a scene that is the whole video, a chain and the double ending are never targets', () => {
  assert.deepEqual(ids(libraryEdit({scenes: [['intro', 600]]})), []);
  assert.equal(targetAt(libraryEdit({scenes: [['intro', 600]]}), 100), null);
  assert.deepEqual(ids(libraryEdit({scenes: [['intro', 120], ['creator-cta', 150]], ending: BOTH})), ['intro']);
  const chain = libraryEdit({scenes: [['intro', 120], ['process', 150]]}); chain.scenes[0].family = 'one-shot';
  assert.deepEqual(ids(chain), ['process']);
});

test('the place of the ending is known, whether it is there yet or not, and nothing can be added after it', () => {
  const open = libraryEdit({scenes: [['intro', 120], ['process', 120], ['proof', 120]], ending: BOTH});
  assert.deepEqual(open.scenes.map((scene) => endingAt(open, {kind: 'scene', id: scene.id})), [{slot: null, held: false}, {slot: 'comment', held: false}, {slot: 'follow', held: false}]);
  const done = libraryEdit({scenes: [['intro', 120], ['comment', 120], ['follow', 120]], ending: BOTH, tail: 90});
  assert.deepEqual(endingAt(done, {kind: 'scene', id: 'comment'}), {slot: 'comment', held: true});
  assert.deepEqual(ids(done), ['intro', 'comment', 'follow'], 'the empty stretch after a complete ending is not offered');
});

const TEXTS = ['رتّب يومك في ثلاث خطوات\nاكتب: كل المهام\nاختر: أهم ثلاث\nابدأ: بالأصعب', 'رتّب وقت العمل\nقبل: 180 دقيقة\nبعد: 10 دقائق', 'نجح 7 من 10', 'هل تستحق التجربة؟\nالسهولة: 8 من 10\nالسعر: 6 من 10', 'رتّب يومك اليوم'];
const card = (key) => CARDS.find((item) => item.key === key);
const middle = (edit) => ({kind: 'scene', id: edit.scenes[1].id});
const strip = ({scenes, ...rest}) => rest;
const crashed = (placed) => !placed.ok && placed.why.kind === 'refused' && placed.why.crash;
const say = (placed, fps) => placed.ok ? 'placed' : `${whyNot(placed.why, fps)} (${JSON.stringify(placed.why)})`;

for (const fps of [25, 30, 60]) test(`every card keeps the place, the length and the neighbours at ${fps} fps, and holds no template word`, () => {
  const used = new Set();
  for (const style of STYLES) {
    const edit = styleEdit(style, {fps, ending: BOTH});
    // The first scene is tried at 30 only: what differs there is an edge, and edges do not depend on the frame rate.
    for (const item of CARDS) for (const old of edit.scenes.slice(fps === 30 ? 0 : 1)) for (const text of TEXTS) {
      const placed = placeCard(edit, {kind: 'scene', id: old.id}, item, parseContent(text));
      if (!placed.ok) { assert.ok(!crashed(placed), `${item.key}: ${say(placed, fps)}`); assert.ok(whyNot(placed.why, fps).length > 3); assert.deepEqual(dialectIn(whyNot(placed.why, fps)), []); continue; }
      used.add(item.key);
      const index = edit.scenes.indexOf(old), now = placed.edit.scenes[index];
      assert.equal(now, placed.scene);
      assert.deepEqual([now.id, now.fromFrame, now.durationInFrames, now.family], [old.id, old.fromFrame, old.durationInFrames, item.family]);
      placed.edit.scenes.forEach((scene, i) => { if (i !== index) assert.equal(scene, edit.scenes[i], `${item.key} changed ${scene.id}`); });
      assert.deepEqual(strip(placed.edit), strip(edit));
      assert.equal(validateManifest(placed.edit).ok, true);
      const sample = sceneDemoFields(now).filter((path) => !PLACEHOLDERS.has(getIn(now.data, path.split('.'))) && !item.fixed?.includes(getIn(now.data, path.split('.'))));
      assert.deepEqual(sample, [], `${item.key} still shows template words`);
      assert.deepEqual(placed.missing.map((path) => PLACEHOLDERS.has(getIn(now.data, path.split('.')))), placed.missing.map(() => true));
      if (fps !== 30 || index !== 1) break;   // every sentence is tried in the middle at 30; elsewhere one that fits is enough
    }
  }
  assert.deepEqual(CARDS.map((item) => item.key).filter((key) => !used.has(key)), [], 'cards that no fixture could place');
});

test('a quote is numbered by the full screens before it, and the colours given to a scene stay with it', () => {
  const chapter = {ground: '#101820', accent: '#1E6470', ink: '#FFFFFF', onAccent: '#FFFFFF'};
  const edit = libraryEdit({style: 'magazine-interview', scenes: [['process', 150], ['statement', 150], ['process', 150, {chapter}], ['process', 150]]});
  const placed = edit.scenes.map((scene) => placeCard(edit, {kind: 'scene', id: scene.id}, card('chapter-quote'), parseContent(TEXTS[4])));
  assert.deepEqual(placed.map((item) => item.scene.data.chapter), ['01', '02', '02', '03']);
  assert.deepEqual(placed.map((item) => item.scene.chapter), [undefined, undefined, chapter, undefined]);
});

test('a two-second place squeezes the timed reveals instead of refusing them', () => {
  for (const fps of [25, 30, 60]) {
    const edit = libraryEdit({fps, scenes: [['intro', 4 * fps], ['process', 2 * fps], ['proof', 4 * fps]]});
    for (const [key, text] of [['checklist:blueprint', 0], ['chat-thread:bubbles', 0], ['count', 2], ['figures:counter', 2], ['proof-screen:web', 0], ['meter-receipt', 1], ['token-lens', 0], ['comment-stack', 0], ['ticket-offer', 1], ['route-stops', 0]]) {
      const placed = placeCard(edit, middle(edit), card(key), parseContent(TEXTS[text]));
      assert.ok(placed.ok, `${key} at ${fps}: ${say(placed, fps)}`);
    }
  }
});

test('a card that needs more time says exactly how much the engine needs', () => {
  const claim = 'الترتيب يوفّر الوقت\nقبل: 180 دقيقة\nبعد: 10 دقائق';
  for (const fps of [25, 30, 60]) for (const [key, style, text] of [['arabic-type:pen-write', 'paper-collage', TEXTS[0]], ['arabic-type:word-melt', 'paper-collage', TEXTS[0]], ['arabic-type:kashida-stretch', 'paper-collage', TEXTS[0]],
    ['message-board', 'paper-collage', TEXTS[0]], ['claim-proof', 'calligraphic-receipts', claim], ['chat-thread:bubbles', 'section-deck', TEXTS[0]]]) {
    const at = (frames) => { const edit = libraryEdit({style, fps, scenes: [['process', 4 * fps], ['process', frames], ['process', 4 * fps]]}); return placeCard(edit, middle(edit), card(key), parseContent(text)); };
    const short = at(Math.ceil(1.2 * fps));
    assert.ok(!short.ok && short.why.kind === 'length', `${key} at ${fps}: ${say(short, fps)}`);
    assert.equal(at(short.why.frames).ok, true, `${key} at ${fps} fits at its own figure, ${short.why.frames}`);
    assert.equal(at(short.why.frames - 1).ok, false, `${key} at ${fps} does not fit one frame below ${short.why.frames}`);
    assert.match(whyNot(short.why, fps), /^يحتاج \d+\.\d ث$/);
  }
});

test('only what blocks the new shape leaves the edges, and it is reported', () => {
  const edit = libraryEdit({style: 'liquid-glass', scenes: [['intro', 120], ['proof', 150, {camera: {move: 'dolly'}}], ['process', 150]], transitions: 'both-sides'});
  const wide = placeCard(edit, middle(edit), card('process'), parseContent(TEXTS[0])), onSpeaker = placeCard(edit, middle(edit), card('statement'), parseContent(TEXTS[4]));
  assert.ok(wide.ok, say(wide, 30)); assert.ok(onSpeaker.ok, say(onSpeaker, 30));
  assert.deepEqual(wide.removed, ['camera'], 'a full-screen card keeps both transitions');
  assert.deepEqual(onSpeaker.removed, ['camera', 'before', 'after']);
  assert.equal(onSpeaker.edit.transitions, undefined);
  for (const item of onSpeaker.taken.transitions) assert.equal(validateManifest({...onSpeaker.edit, transitions: [item]}).ok, false, `the ${item.kind} could have stayed`);
});

test('a dip shared with a neighbour, the layout move and the speaker window leave with the shape that carried them', () => {
  const dip = libraryEdit({style: 'grid-glide', scenes: [['glide-lines', 150], ['glide-lines', 150], ['glide-lines', 150]]});
  for (const [i, side] of [[0, 'exit'], [1, 'enter'], [1, 'exit'], [2, 'enter']]) dip.scenes[i].data[side] = {kind: 'dip'};
  assert.ok(validateManifest(dip).ok);
  const joined = placeCard(dip, middle(dip), card('process'), parseContent(TEXTS[0]));
  assert.ok(joined.ok, say(joined, 30));
  assert.deepEqual(joined.removed, ['join']);
  assert.deepEqual([joined.edit.scenes[0].data.exit, joined.edit.scenes[2].data.enter], [{kind: 'cut'}, {kind: 'cut'}]);
  assert.deepEqual(restoreScene(joined.edit, {id: dip.scenes[1].id, original: dip.scenes[1], placed: joined.scene, taken: joined.taken}), {edit: dip, left: []});
  const pip = libraryEdit({style: 'paper-collage', scenes: [['intro', 120], ['proof', 150], ['process', 150]]});
  const window = {windowTop: 0, windowHeight: 1920, videoWidth: 1080, videoLeft: 0, videoTop: 0};
  pip.footage = {defaultLayout: 'presenter', full: window, split: window, pip: {x: 700, y: 270, width: 260, height: 260, radius: 30, plate: {left: 0, top: -20, width: 260, height: 462}, sceneIds: ['proof', 'process']}};
  assert.ok(validateManifest(pip).ok, JSON.stringify(validateManifest(pip).issues.filter((issue) => issue.severity === 'error')));
  const out = placeCard(pip, middle(pip), card('statement'), parseContent(TEXTS[4]));
  assert.ok(out.ok, say(out, 30)); assert.deepEqual(out.removed, ['window']); assert.deepEqual(out.edit.footage.pip.sceneIds, ['process']);
  assert.deepEqual(restoreScene(out.edit, {id: 'proof', original: pip.scenes[1], placed: out.scene, taken: out.taken}).edit, pip);
});

test('going back is exact, later work elsewhere survives it, and a scene changed elsewhere is not overwritten', () => {
  for (const style of STYLES) {
    const edit = styleEdit(style, style === 'liquid-glass' || style === 'magazine-interview' ? {transitions: 'both-sides'} : {});
    for (const item of CARDS) for (const text of TEXTS.slice(0, 3)) {
      const placed = placeCard(edit, middle(edit), item, parseContent(text));
      if (!placed.ok) continue;
      const memory = {id: edit.scenes[1].id, original: edit.scenes[1], placed: placed.scene, taken: placed.taken};
      assert.deepEqual(restoreScene(placed.edit, memory), {edit, left: []}, `${style} ${item.key}`);
      const later = structuredClone(placed.edit); later.scenes.at(-1).motion = 'land';
      const back = restoreScene(later, structuredClone(memory));
      assert.equal(back.edit.scenes.at(-1).motion, 'land'); assert.deepEqual(back.edit.scenes[1], edit.scenes[1]);
      const changed = structuredClone(placed.edit); changed.scenes[1].motion = changed.scenes[1].motion === 'land' ? 'quiet' : 'land';
      assert.equal(memoryHolds(changed, memory), false); assert.equal(restoreScene(changed, memory), null);
      break;   // the way back does not read the words: one sentence that fits is enough
    }
  }
});

test('what cannot come back stays out and is named', () => {
  const edit = libraryEdit({style: 'liquid-glass', scenes: [['intro', 120], ['proof', 150], ['process', 150]], transitions: 'both-sides'});
  const placed = placeCard(edit, middle(edit), card('statement'), parseContent(TEXTS[4])), later = structuredClone(placed.edit);
  later.scenes[2] = {...later.scenes[2], family: 'statement', layout: 'presenter', data: {kicker: 'كلمة', title: 'جملة'}};
  const back = restoreScene(later, {id: 'proof', original: edit.scenes[1], placed: placed.scene, taken: placed.taken});
  assert.deepEqual(back.left, ['after']); assert.deepEqual(back.edit.transitions, [edit.transitions[0]]); assert.ok(validateManifest(back.edit).ok);
});

test('in a gap the card takes its natural length, up to the room, and leaves on the way back', () => {
  const edit = libraryEdit({scenes: [['intro', 120, {after: 200}], ['process', 120]]}), gap = {kind: 'gap', from: 120, to: 320};
  const placed = placeCard(edit, gap, card('statement'), parseContent(TEXTS[4]));
  assert.ok(placed.ok, say(placed, 30));
  assert.deepEqual([placed.scene.fromFrame, placed.scene.durationInFrames, placed.edit.scenes.length, placed.scene.id], [120, 90, 3, 'statement']);
  assert.deepEqual(restoreScene(placed.edit, {id: placed.scene.id, original: null, placed: placed.scene, taken: placed.taken}).edit, edit);
  const tight = libraryEdit({scenes: [['intro', 120, {after: 70}], ['process', 120]]}), narrow = {kind: 'gap', from: 120, to: 190};
  assert.equal(placeCard(tight, narrow, card('statement'), parseContent(TEXTS[4])).scene.durationInFrames, 70);
  assert.equal(placeCard(tight, narrow, card('message-board'), parseContent(TEXTS[0])).why.kind, 'length');
});

test('the export gate and the library agree on every ending of the profile', () => {
  for (const ending of [BOTH, {cta: 'خطة', followCard: false}, {cta: null, followCard: true}, {cta: null, followCard: false}]) for (const style of ['section-deck', 'grid-glide']) {
    let edit = libraryEdit({style, scenes: [['process', 150], ['process', 200], ['process', 200]], ending});
    const put = (index, wanted) => { const placed = placeCard(edit, {kind: 'scene', id: edit.scenes[index].id}, card((style === 'grid-glide' ? 'glide-' : '') + wanted), parseContent('تابع أفكار الترتيب')); if (placed.ok) edit = placed.edit; return placed; };
    const slots = [...(ending.cta ? ['comment'] : []), ...(ending.followCard ? ['follow'] : [])];
    for (const kind of ['comment', 'follow']) if (!slots.includes(kind)) assert.equal(put(2, kind).ok, false, `${kind} is off in the profile`);
    slots.forEach((kind, i) => { const placed = put(3 - slots.length + i, kind); assert.ok(placed.ok, `${style} ${kind}: ${say(placed, 30)}`); });
    assert.deepEqual(endingIssues(edit), []);
    if (slots.length) assert.equal(placeCard(edit, {kind: 'scene', id: edit.scenes[2].id}, card('intro'), parseContent('جملة')).why.kind, 'place', 'an ordinary card does not break a complete ending');
  }
});

test('a scene that is the whole video and a gap that shrank under two seconds are refused at the door as well', () => {
  const alone = libraryEdit({scenes: [['intro', 600]]}), tight = libraryEdit({scenes: [['intro', 120, {after: 50}], ['process', 120]]});
  assert.equal(placeCard(alone, {kind: 'scene', id: 'intro'}, card('statement'), parseContent(TEXTS[4])).why.kind, 'place');
  assert.equal(placeCard(tight, {kind: 'gap', from: 120, to: 190}, card('statement'), parseContent(TEXTS[4])).why.kind, 'place');
});

test('a refusal says what the creator can change', () => {
  const edit = libraryEdit({scenes: [['intro', 120], ['process', 120], ['proof', 120]]}), why = (key, text) => whyNot(placeCard(edit, middle(edit), card(key), parseContent(text)).why, 30);
  const numbers = limits[edit.style], measured = numbers.intro, long = 'كلمة '.repeat(40);
  try { numbers.intro = {headline: 64}; assert.equal(why('intro', long), 'يناسب حتى 64 حرفًا'); numbers.intro = {}; assert.equal(why('intro', long), 'يحتاج نصًا أقصر', 'the engine refuses it and nothing was measured'); } finally { if (measured) numbers.intro = measured; else delete numbers.intro; }
  assert.equal(why('meter-receipt', 'قارن\nقبل: 2,000,000\nبعد: 10'), 'يناسب رقمًا حتى 999,999');
  assert.equal(why('meter-receipt', 'قارن\nقبل: 3.1234\nبعد: 10'), 'يناسب حتى خانتين بعد الفاصلة');
  assert.equal(why('figures:bars', 'قارن\nأ: 3 من 5\nب: 8 من 10'), 'اكتب الرقمين من المجموع نفسه');
});

test('nothing throws, whatever is asked', () => {
  const edit = libraryEdit({scenes: [['intro', 120], ['process', 120], ['proof', 120]]});
  const strange = ['', '   ', '%', 'x'.repeat(5000), '9'.repeat(40), 'أ\n'.repeat(30), '{"a":1}', 'كلمة: '.repeat(50)];
  for (const item of CARDS) for (const text of strange) for (const target of [middle(edit), {kind: 'scene', id: 'gone'}, {kind: 'gap', from: 10, to: 20}, {kind: 'gap', from: 9000, to: 9900}]) {
    const placed = placeCard(edit, target, item, parseContent(text));
    if (!placed.ok) assert.ok(whyNot(placed.why, 30).length > 3 && !crashed(placed), `${item.key} «${text.slice(0, 20)}»: ${say(placed, 30)}`);
  }
  const broken = {...edit, captions: {...edit.captions, words: [{text: 'x', startMs: 5, endMs: 1, confidence: 1}]}};
  for (const item of CARDS) assert.doesNotThrow(() => placeCard(broken, middle(edit), item, parseContent('جملة واحدة')));
});

test('words longer than a card was measured to hold make it wait, and the line names the part that is too long and how long it may be', () => {
  const edit = styleEdit('section-deck'), measured = limits['section-deck'], text = 'ثلاث خطوات ترتب يومك\nاكتب المهام: في ورقة واحدة\nابدأ: بالأصعب\nراجع: مساءً';
  const why = (limit, choice) => { limits['section-deck'] = {...measured, process: limit}; try { return placeCard(edit, {kind: 'scene', id: 'process'}, CARDS.find((item) => item.key === 'process'), parseContent(text, choice)).why; } finally { limits['section-deck'] = measured; } };
  const says = (limit, need, line, choice) => { const got = why(limit, choice); assert.deepEqual(got, {kind: 'need', need}); assert.equal(whyNot(got, 30), line); };
  assert.equal(why({headline: 20, label: 11, detail: 13, line: 26, points: 3}), undefined, 'exactly as long as the limits');
  says({headline: 19}, {ask: 'shorter', max: 19}, 'يناسب حتى 19 حرفًا');
  says({keyword: 3}, {ask: 'shorter-word', max: 3}, 'يناسب كلمة حتى 3 أحرف', {keyword: 'خطوات'});
  says({label: 10, detail: 40}, {ask: 'shorter-point', max: 10}, 'يناسب نقاطًا حتى 10 أحرف');
  says({label: 40, detail: 12}, {ask: 'shorter-detail', max: 12}, 'يناسب شرحًا للنقطة حتى 12 حرفًا');
  says({label: 40, detail: 0}, {ask: 'no-detail'}, 'يناسب نقاطًا بلا شرح');
  says({headline: 20, line: 25}, {ask: 'shorter-point', max: 25}, 'يناسب نقاطًا حتى 25 حرفًا');
  says({points: 2}, {ask: 'fewer-points', max: 2}, 'يناسب حتى نقطتين');
  says({points: 1}, {ask: 'fewer-points', max: 1}, 'يناسب نقطة واحدة');
  for (const [max, line] of [[100, '100 حرف'], [103, '103 أحرف'], [137, '137 حرفًا']]) assert.equal(whyNot({kind: 'need', need: {ask: 'shorter', max}}, 30), `يناسب حتى ${line}`);
});

test('a font wider than the one a card was measured with holds fewer letters, and a narrower one is promised no more than was measured', () => {
  const measured = limits['kinetic-paper'], text = 'ثلاث خطوات ترتب يومك كله\nاكتب\nابدأ\nراجع', edit = styleEdit('kinetic-paper');
  const need = (fontFamily, limit) => { limits['kinetic-paper'] = {...measured, process: limit}; try { return placeCard({...edit, fontFamily}, {kind: 'scene', id: 'process'}, CARDS.find((item) => item.key === 'process'), parseContent(text)).why?.need; } finally { limits['kinetic-paper'] = measured; } };
  assert.equal(parseContent(text).headline.length, 24);
  for (const font of [undefined, 'Lalezar', 'Aref Ruqaa']) { assert.equal(need(font, {headline: 24}), undefined, font); assert.deepEqual(need(font, {headline: 23}), {ask: 'shorter', max: 23}, font); }
  const wide = need('Alexandria', {headline: 24}); assert.equal(wide.ask, 'shorter'); assert.ok(wide.max >= 13 && wide.max <= 17, `${wide.max}: Alexandria runs about one and a half times as wide as Lalezar`);
  assert.equal(need('Alexandria', {headline: 60, points: 3}), undefined, 'a number of points is not a length'); assert.deepEqual(need('Alexandria', {headline: 60, points: 2}), {ask: 'fewer-points', max: 2});
  assert.deepEqual(Object.keys(LETTER).sort(), [...FONT_CHOICES].sort(), 'every font a creator can choose has its width');
});
