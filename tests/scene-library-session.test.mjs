import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditorStore} from '../engine/src/review-editor/store.ts';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {createSession} from '../engine/src/review-editor/library/session.ts';
import {setMotion} from '../engine/src/review-editor/ops/index.ts';
import {libraryEdit} from './helpers/library-edits.mjs';

const card = (key) => CARDS.find((item) => item.key === key);
const TEXT = 'رتّب يومك في ثلاث خطوات\nاكتب: كل المهام\nاختر: أهم ثلاث\nابدأ: بالأصعب';
const open = ({text = TEXT, ...options} = {}) => {
  const edit = libraryEdit({style: 'liquid-glass', scenes: [['intro', 150], ['proof', 200, {camera: {move: 'dolly'}}], ['process', 200]], transitions: 'both-sides', ...options});
  const store = createEditorStore(edit), session = createSession(store);
  if (edit.scenes[1]) store.select({kind: 'scene', id: edit.scenes[1].id}); session.open(); if (text) session.write({text});
  return {edit, store, session, now: () => store.getSnapshot().manifest, click: () => session.getState().click};
};
const other = (store, id) => store.apply(setMotion(store.getSnapshot().manifest, id, 'land').manifest, 'حركة', {coalesce: false});

test('a click is one undo step, two quick clicks are two, and undo returns the exact edit', () => {
  const {edit, store, session, now} = open();
  assert.ok(session.use(card('statement')).ok); const first = now();
  assert.ok(session.use(card('checklist:blueprint')).ok);
  store.undo(); assert.equal(now(), first); store.undo(); assert.equal(now(), edit); assert.equal(store.getSnapshot().canUndo, false);
});

test('a click that would change nothing leaves no undo step', () => {
  const {store, session, now} = open();
  session.use(card('statement')); const once = now();
  assert.ok(session.use(card('statement')).ok); assert.equal(now(), once); store.undo(); assert.equal(store.getSnapshot().canUndo, false);
});

test('trying card after card starts from the original scene, so what one click removed is back for the next', () => {
  const {edit, session, now, click} = open();
  assert.deepEqual(session.use(card('statement')).removed, ['camera', 'before', 'after']); assert.equal(now().transitions, undefined);
  assert.deepEqual(session.use(card('process')).removed, ['camera']); assert.deepEqual(now().transitions, edit.transitions);
  assert.deepEqual(click().original, edit.scenes[1]); assert.deepEqual(session.base().edit, edit);
  assert.deepEqual(session.back(), []); assert.deepEqual(now(), edit);
});

test('going back is one undoable edit and keeps later work elsewhere', () => {
  const {edit, store, session, now} = open();
  session.use(card('statement')); other(store, edit.scenes[2].id);
  assert.deepEqual(session.back(), []); assert.deepEqual(now().scenes[1], edit.scenes[1]); assert.equal(now().scenes[2].motion, 'land');
  store.undo(); assert.equal(now().scenes[1].family, 'statement');
});

test('the way back follows undo and redo', () => {
  const {edit, store, session, now, click} = open();
  session.use(card('statement')); session.use(card('process'));
  store.undo(); assert.equal(click().placed.family, 'statement'); assert.deepEqual(click().original, edit.scenes[1]);
  store.undo(); assert.equal(click(), null); assert.equal(session.back(), null); assert.equal(now(), edit);
  store.redo(); store.redo(); assert.equal(click().placed.family, 'process');
  assert.deepEqual(session.back(), []); assert.deepEqual(now(), edit); assert.equal(click(), null);
  store.undo(); assert.equal(now().scenes[1].family, 'process'); assert.deepEqual(session.base().edit, edit, 'going back was undone, and it is offered again');
});

test('identical cards on different history steps each restore their own original and edges', () => {
  const {edit, store, session, now} = open();
  assert.ok(session.use(card('statement')).ok); const first = now();
  other(store, 'proof'); const changed = now();
  assert.ok(session.use(card('statement')).ok); assert.deepEqual(now(), first);
  store.undo(); store.undo(); assert.equal(now(), first);
  store.redo(); store.redo(); assert.deepEqual(session.back(), []); assert.deepEqual(now(), changed);
  store.undo(); store.undo(); store.undo(); assert.equal(now(), first);
  assert.deepEqual(session.back(), []);
  assert.equal(now().scenes[1].family, 'proof'); assert.deepEqual(now(), edit);
});

test('the original is forgotten when another edit is loaded, and set aside while that scene stands changed', () => {
  const outside = open(); outside.session.use(card('statement')); outside.store.replace(structuredClone(outside.now())); assert.equal(outside.click(), null);
  const edited = open(); edited.session.use(card('statement')); other(edited.store, edited.edit.scenes[1].id); assert.equal(edited.click(), null); assert.equal(edited.session.back(), null);
  const changed = edited.now().scenes[1]; assert.ok(edited.session.use(card('process')).ok); assert.deepEqual(edited.click().original, changed, 'the next click starts from the scene as it stands');
  edited.store.undo(); edited.store.undo(); assert.deepEqual(edited.click().original, edited.edit.scenes[1], 'the change was undone');
});

test('each scene keeps its own words and its own original while the creator walks between scenes', () => {
  const {edit, session, click} = open();
  session.use(card('statement'));
  session.step(1); assert.equal(session.getState().target.id, edit.scenes[2].id); assert.match(session.getState().draft.text, /^ثلاث خطوات\n/); assert.equal(click(), null);
  session.write({text: 'جملة أخرى'}); session.step(-1);
  assert.equal(session.getState().draft.text, TEXT); assert.deepEqual(click().original, edit.scenes[1]);
  session.step(1); assert.equal(session.getState().draft.text, 'جملة أخرى');
});

test('the target follows the selected scene, and an edit from outside keeps the target and the text while the scene is there', () => {
  const {edit, store, session} = open();
  store.select({kind: 'scene', id: edit.scenes[2].id}); assert.equal(session.getState().target.id, edit.scenes[2].id);
  session.write({text: 'نص يُكتب الآن'}); store.replace(structuredClone(edit)); store.select(null);
  assert.equal(session.getState().target.id, edit.scenes[2].id); assert.equal(session.getState().draft.text, 'نص يُكتب الآن');
  const without = structuredClone(edit); without.scenes.pop(); delete without.transitions; store.replace(without); store.select(null);
  assert.notEqual(session.getState().target?.id, edit.scenes[2].id); assert.equal(session.getState().draft.text, 'نص يُكتب الآن', 'the words stay in the box');
});

test('a gap that stops being a gap of its own is followed to the free stretch it became part of, and the arrows go on', () => {
  const {store, session, now} = open({scenes: [['intro', 150, {after: 180}], ['process', 200]], transitions: undefined});
  session.aim({kind: 'gap', from: 150, to: 330}); session.write({text: TEXT}); assert.ok(session.use(card('statement')).ok);
  session.step(1); assert.deepEqual(session.getState().target, {kind: 'gap', from: now().scenes[1].fromFrame + now().scenes[1].durationInFrames, to: 330});
  store.undo(); assert.deepEqual(session.getState().target, {kind: 'gap', from: 150, to: 330}); assert.equal(session.getState().draft.text, TEXT, 'the words written for that stretch');
  assert.ok(session.use(card('process')).ok); store.undo(); session.step(-1); assert.deepEqual(session.getState().target, {kind: 'scene', id: now().scenes[0].id});
});

test('going back after the scene before it was deleted lands on the free stretch as it is now', () => {
  const {store, session, now} = open({scenes: [['intro', 150, {after: 180}], ['process', 200]], transitions: undefined});
  session.aim({kind: 'gap', from: 150, to: 330}); session.write({text: TEXT}); assert.ok(session.use(card('statement')).ok);
  const later = structuredClone(now()); later.scenes.shift(); store.apply(later, 'حذف', {coalesce: false});
  assert.ok(session.use(card('process')).ok); assert.equal(now().scenes[0].fromFrame, 150, 'the next card stays where the first one stands');
  assert.deepEqual(session.back(), []); assert.deepEqual(session.getState().target, {kind: 'gap', from: 0, to: 330}); assert.equal(session.getState().draft.text, TEXT); assert.ok(session.use(card('statement')).ok);
});

test('a card that fills the whole of a short video can still be exchanged for another', () => {
  const {store, session, now} = open({scenes: [], tail: 90, transitions: undefined, text: null});
  session.aim({kind: 'gap', from: 0, to: 90}); session.write({text: 'رتّب يومك اليوم'}); assert.ok(session.use(card('statement')).ok); assert.equal(now().scenes[0].durationInFrames, 90);
  store.apply({...now(), purpose: 'review'}, 'غرض', {coalesce: false}); const next = session.use(card('intro')); assert.ok(next.ok); assert.equal(now().scenes.length, 1); assert.deepEqual(session.back(), []); assert.equal(now().scenes.length, 0);
});

test('a target that stays where it is says how long it is now', () => {
  const {store, session, now} = open({scenes: [['intro', 150, {after: 180}], ['process', 200]], transitions: undefined});
  session.aim({kind: 'gap', from: 150, to: 330}); const later = structuredClone(now()); later.scenes[1].fromFrame = 300; store.apply(later, 'نقل', {coalesce: false});
  assert.deepEqual(session.getState().target, {kind: 'gap', from: 150, to: 300});
});

const WRITTEN = {scenes: [['intro', 150], ['statement', 200], ['process', 200]], transitions: undefined};
const titled = (edit, at, title) => { const next = structuredClone(edit); next.scenes[at].data.title = title; return next; };
const box = (session) => session.getState().draft.text;

test('while nothing was typed the box says what the scene says, whoever writes it', () => {
  const {edit, store, session, now} = open({...WRITTEN, text: null}), first = box(session), form = (title) => store.apply(titled(now(), 1, title), 'عنوان', {coalesce: false});
  form('عنوان من النموذج'); assert.equal(box(session), 'عنوان من النموذج'); store.undo(); assert.equal(box(session), first);
  store.replace(titled(edit, 1, 'عنوان من المساعد')); assert.equal(box(session), 'عنوان من المساعد');
  assert.ok(session.use(card('intro')).ok); assert.equal(now().scenes[1].data.title, 'عنوان من المساعد', 'a card never puts older words over newer ones');
  const without = open({...WRITTEN, text: null}); without.store.select(null); without.store.setPlayhead(400); const next = structuredClone(without.edit); next.scenes.splice(1, 1); without.store.replace(next);
  assert.equal(without.session.getState().target.id, edit.scenes[2].id); assert.match(box(without.session), /^ثلاث خطوات\n/, 'nor the words of a scene that left over the next one');
});

test('words a card already put in the video follow a later change of that line, and the lines it does not draw stay', () => {
  const {store, session, now} = open(WRITTEN), rest = TEXT.split('\n').slice(1).join('\n');
  session.use(card('statement')); store.apply(titled(now(), 1, 'عنوان بعد التعديل'), 'عنوان', {coalesce: false}); assert.equal(box(session), `عنوان بعد التعديل\n${rest}`);
  session.use(card('process')); assert.equal(now().scenes[1].data.title, 'عنوان بعد التعديل'); store.undo(); assert.equal(box(session), `عنوان بعد التعديل\n${rest}`);
  store.undo(); assert.equal(box(session), TEXT, 'the change of the title was undone'); store.undo(); assert.equal(box(session), TEXT, 'undoing his own click changes the scene, not the box'); store.redo(); assert.equal(box(session), TEXT);
});

test('a list typed with marks follows as well, and keeps its marks while nothing in it changed', () => {
  const {store, session, now} = open(WRITTEN), typed = 'رتّب يومك\n1- اكتب: كل المهام\n2- اختر: أهم ثلاث\n3- ابدأ: بالأصعب';
  session.write({text: typed}); session.use(card('process')); const next = structuredClone(now()); next.scenes[1].data.steps[1].detail = 'أهم مهمتين'; next.scenes[2].motion = 'land';
  other(store, now().scenes[2].id); assert.equal(box(session), typed); store.apply({...now(), scenes: next.scenes}, 'خطوة', {coalesce: false});
  assert.equal(box(session), 'رتّب يومك\nاكتب: كل المهام\nاختر: أهم مهمتين\nابدأ: بالأصعب');
});

test('words a card already put in the video give way when that scene is written anew', () => {
  const {store, session, now} = open(WRITTEN), anew = (family, data) => { const next = structuredClone(now()); Object.assign(next.scenes[1], {family, data}); return next; }, process = libraryEdit(WRITTEN).scenes[2];
  session.use(card('statement')); store.replace(anew('process', process.data)); assert.match(box(session), /^ثلاث خطوات\n/, 'four new lines instead of the one that was drawn');
  const intro = open(WRITTEN); intro.session.use(card('intro')); const next = structuredClone(intro.now()); next.scenes[1].data.subtitle = 'سطر جديد'; intro.store.apply(next, 'سطر', {coalesce: false});
  assert.equal(box(intro.session), 'رتّب يومك في ثلاث خطوات\nسطر جديد'); intro.store.undo(); assert.equal(box(intro.session), TEXT, 'undoing the change brings his own words back'); intro.store.undo(); intro.store.redo();
  assert.equal(box(intro.session), TEXT); assert.ok(intro.session.use(card('process')).ok);
});

/** A card drew these words, and then one of its fields was changed in the scene's own form. */
const changed = (key, field, change, {choice, text = TEXT} = {}) => {
  const at = open({...WRITTEN, text}), next = () => structuredClone(at.now()); if (choice) at.session.write({choice}); assert.ok(at.session.use(card(key)).ok, key);
  const form = (name, value) => { const edit = next(); edit.scenes[1].data[name] = typeof value === 'function' ? value(edit.scenes[1].data[name]) : value; at.store.apply(edit, 'نموذج', {coalesce: false}); };
  form(field, change); return {...at, form};
};

test('a card that drew only part of a line: the words changed there go back where they stand, and the rest of what he typed stays', () => {
  const intro = changed('intro', 'subtitle', 'اكتب · اختر · انطلق'), after = 'رتّب يومك في ثلاث خطوات\nاكتب: كل المهام\nاختر: أهم ثلاث\nانطلق: بالأصعب';
  assert.equal(box(intro.session), after); intro.form('subtitle', 'دوّن · اختر · انطلق'); assert.equal(box(intro.session), after.replace('اكتب', 'دوّن'), 'one label after the other');
  assert.ok(intro.session.use(card('process')).ok); assert.deepEqual(intro.now().scenes[1].data.steps[2], {title: 'انطلق', detail: 'بالأصعب'}, 'the next card draws the new word with his own detail');
  intro.store.undo(); intro.store.undo(); assert.equal(box(intro.session), after); intro.store.undo(); assert.equal(box(intro.session), TEXT); intro.store.undo(); assert.equal(box(intro.session), TEXT);
  const [, ...points] = TEXT.split('\n'), lead = (session) => { const [headline, ...rest] = box(session).split('\n'); assert.deepEqual(rest, points); return headline; };
  const word = changed('arabic-type:unblur', 'text', 'أربع خطوات'); assert.equal(lead(word.session), 'رتّب يومك في أربع خطوات'); word.store.undo(); assert.equal(box(word.session), TEXT);
  const two = changed('arabic-type:word-melt', 'to', 'خمس دقائق'); assert.equal(two.now().scenes[1].data.text, 'رتّب'); assert.equal(lead(two.session), 'رتّب يومك في خمس دقائق');
  assert.equal(lead(changed('arabic-type:word-melt', 'to', (to) => `${to} سهلة`).session), 'رتّب يومك في ثلاث خطوات سهلة');
  const twice = changed('arabic-type:unblur', 'text', 'فكرة', {text: 'خطوة بعد خطوة، كل يوم', choice: {keyword: 'خطوة'}}); assert.equal(box(twice.session), 'خطوة بعد فكرة، كل يوم', 'a word said twice was picked at its last place'); assert.equal(twice.session.getState().draft.choice.keyword, 'فكرة');
  const spaced = changed('intro', 'subtitle', 'دوّن · اختر · ابدأ', {text: 'رتّب يومك\nاكتب : كل المهام\nاختر:أهم ثلاث\n- ابدأ: بالأصعب'}); assert.equal(box(spaced.session), 'رتّب يومك\nدوّن : كل المهام\nاختر:أهم ثلاث\nابدأ: بالأصعب', 'however he set the colon');
  const same = changed('intro', 'subtitle', 'دوّن · اكتب · ابدأ', {text: 'خطة اليوم\nاكتب: كل المهام\nاكتب: أهم ثلاث\nابدأ: بالأصعب'}); assert.equal(box(same.session), 'خطة اليوم\nدوّن: كل المهام\nاكتب: أهم ثلاث\nابدأ: بالأصعب', 'two points under one label');
});

test('the word he picked is still the picked one after it was changed in the scene', () => {
  const {session} = changed('arabic-type:unblur', 'text', 'أسبوعك', {choice: {keyword: 'يومك'}});
  assert.equal(box(session).split('\n')[0], 'رتّب أسبوعك في ثلاث خطوات'); assert.equal(session.getState().draft.choice.keyword, 'أسبوعك');
});

test('a point taken out of a card that shows labels alone leaves the box, and the others keep their details', () => {
  const {store, session} = changed('intro', 'subtitle', 'اكتب · ابدأ');
  assert.equal(box(session), 'رتّب يومك في ثلاث خطوات\nاكتب: كل المهام\nابدأ: بالأصعب'); store.undo(); assert.equal(box(session), TEXT);
});

test('the source he writes on a receipt is not a point of his, and moves nothing in the box', () => {
  const at = open({...WRITTEN, style: 'calligraphic-receipts'}); assert.ok(at.session.use(card('intro')).ok);
  const next = structuredClone(at.now()); next.scenes[1].data.subtitle = 'تقرير الجمعية 2025'; at.store.apply(next, 'المصدر', {coalesce: false}); assert.equal(box(at.session), TEXT);
});

test('a scene written anew never has its words mixed with his', () => {
  const {session, store, now} = open(WRITTEN), anew = (change) => { const next = structuredClone(now()); change(next.scenes[1]); store.replace(next); };
  session.use(card('arabic-type:unblur')); const statement = libraryEdit(WRITTEN).scenes[1]; anew((scene) => Object.assign(scene, {family: 'statement', data: {...statement.data, title: 'جملة كتبها المساعد'}}));
  assert.equal(box(session), 'جملة كتبها المساعد', 'one line for one line, and another scene');
  const intro = open(WRITTEN); intro.session.use(card('intro')); const next = structuredClone(intro.now()); next.scenes[1].data.subtitle = 'خطّط · نفّذ · راجع'; intro.store.replace(next);
  assert.equal(box(intro.session), 'رتّب يومك في ثلاث خطوات\nخطّط\nنفّذ\nراجع', 'three new labels at once are three new points');
});

test('no card lets a word he typed leave the box because another one was changed in the scene', () => {
  const texts = (value, path = []) => (typeof value === 'string' ? [[path, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, inner]) => texts(inner, [...path, key])) : []), words = (text) => text.split(/[\s:·]+/).filter(Boolean);
  let drawn = 0;
  for (const {key} of CARDS) {
    const first = open(WRITTEN); if (!first.session.use(card(key)).ok) continue; drawn += 1;
    for (const [path, value] of texts(first.now().scenes[1].data)) {
      const {store, session, now} = open(WRITTEN); session.use(card(key)); const next = structuredClone(now()), held = path.slice(0, -1).reduce((data, part) => data[part], next.scenes[1].data);
      held[path.at(-1)] = `${value} جديد`; store.apply(next, 'نموذج', {coalesce: false}); const left = words(box(session)), at = `${key} ${path.join('.')}`;
      assert.deepEqual(words(TEXT).filter((word) => !left.includes(word)), [], at); store.undo(); assert.equal(box(session), TEXT, at);
    }
  }
  assert.ok(drawn > 20, `${drawn} cards`);
});

test('words that are typed and not used yet are never replaced', () => {
  const {edit, store, session, now} = open(WRITTEN);
  store.apply(titled(now(), 1, 'عنوان من النموذج'), 'عنوان', {coalesce: false}); assert.equal(box(session), TEXT); store.replace(titled(edit, 1, 'عنوان من المساعد')); assert.equal(box(session), TEXT);
  session.step(1); session.write({text: 'كلام كُتب لمشهد آخر'}); session.step(-1); store.replace(titled(now(), 2, 'خطوات جديدة')); session.step(1); assert.equal(box(session), 'كلام كُتب لمشهد آخر');
});

test('words left without their scene never cover the words another scene was given', () => {
  const {edit, store, session} = open();
  session.step(1); session.write({text: 'كلام المشهد الأخير'}); session.step(-1); session.write({text: 'كلام المشهد الأوسط'}); store.select(null); store.setPlayhead(400);
  const without = structuredClone(edit); without.scenes.splice(1, 1); delete without.transitions; store.replace(without);
  assert.equal(session.getState().target.id, edit.scenes[2].id); assert.equal(session.getState().draft.text, 'كلام المشهد الأخير');
});

test('words that stood in a scene go with it, and words that stand nowhere else stay in the box', () => {
  const gone = (use, playhead) => { const at = open(WRITTEN); if (use) assert.ok(at.session.use(card(use)).ok); at.store.select(null); at.store.setPlayhead(playhead); const next = structuredClone(at.now()); next.scenes.splice(1, 1); at.store.apply(next, 'حذف', {coalesce: false}); return at; };
  const drawn = gone('process', 400); assert.equal(drawn.session.getState().target.id, drawn.edit.scenes[2].id); assert.match(box(drawn.session), /^ثلاث خطوات\n/, 'the next scene says its own words');
  drawn.store.undo(); assert.equal(drawn.session.getState().target.kind, 'scene'); drawn.session.aim({kind: 'scene', id: drawn.edit.scenes[1].id}); assert.equal(box(drawn.session), TEXT);
  for (const use of [null, 'intro', 'statement']) { const typed = gone(use, 400); assert.equal(typed.session.getState().target.id, typed.edit.scenes[2].id); assert.equal(box(typed.session), TEXT, use ? `${use} drew only a part of them` : 'no card drew them'); }
  const place = gone('process', 200); assert.equal(place.session.getState().target.kind, 'gap'); assert.equal(box(place.session), TEXT, 'the place it left is still the place of its words');
});

test('opening the tab aims at the named scene, the selected one, else at the playhead', () => {
  const {edit, store, session} = open();
  store.select({kind: 'scene', id: edit.scenes[0].id}); session.open(); assert.equal(session.getState().target.id, edit.scenes[0].id);
  store.select(null); store.setPlayhead(400); session.open(); assert.equal(session.getState().target.id, edit.scenes[2].id);
});

test('a hand seek follows the playhead without a scene selection and leaves each draft in its place', () => {
  const {edit, store, session, now} = open({scenes: [['intro', 150, {after: 180}], ['process', 200]], transitions: undefined, text: null});
  store.select(null); session.open(); session.write({text: 'عنوان البداية'});
  store.setPlayhead(201); assert.equal(session.getState().target.id, 'intro', 'playback does not move the target');
  store.seek(201); assert.deepEqual(session.getState().target, {kind: 'gap', from: 150, to: 330});
  session.write({text: 'مكان فارغ'}); store.seek(400); assert.equal(session.getState().target.id, 'process');
  store.select({kind: 'scene', id: 'intro'}); store.seek(201);
  assert.equal(session.getState().target.id, 'intro'); assert.equal(box(session), 'عنوان البداية');
  store.select(null); store.seek(210); assert.equal(box(session), 'مكان فارغ');
  assert.ok(session.use(card('statement')).ok);
  assert.equal(now().scenes[1].fromFrame, 150); assert.deepEqual([now().scenes[0], now().scenes[2]], edit.scenes);
});

test('a card in a gap becomes the target, the next card replaces it, and going back leaves the gap', () => {
  const {edit, store, session, now, click} = open({scenes: [['intro', 150, {after: 180}], ['process', 200]], transitions: undefined});
  session.aim({kind: 'gap', from: 150, to: 330}); session.write({text: TEXT});
  const first = session.use(card('statement')); assert.ok(first.ok);
  assert.deepEqual(session.getState().target, {kind: 'scene', id: first.scene.id}); assert.equal(click().original, null); assert.deepEqual(store.getSnapshot().selection, {kind: 'scene', id: first.scene.id});
  const second = session.use(card('checklist:blueprint')); assert.ok(second.ok);
  assert.deepEqual([second.scene.id, second.scene.fromFrame, now().scenes.length], [first.scene.id, 150, 3]);
  assert.deepEqual(session.back(), []); assert.deepEqual(now(), edit); assert.deepEqual(session.getState().target, {kind: 'gap', from: 150, to: 330}); assert.equal(session.getState().draft.text, TEXT);
});

test('undoing a card in a gap returns to the gap with the words, and redoing it returns to the card and its way back', () => {
  const {edit, store, session, now, click} = open({scenes: [['intro', 150, {after: 180}], ['process', 200]], transitions: undefined}), gap = {kind: 'gap', from: 150, to: 330};
  session.aim(gap); session.write({text: TEXT}); const placed = session.use(card('statement')); assert.ok(placed.ok); session.write({text: `${TEXT}\nراجع: في المساء`});
  store.undo(); assert.equal(now(), edit); assert.deepEqual(session.getState().target, gap); assert.match(session.getState().draft.text, /راجع: في المساء$/); assert.equal(click(), null);
  store.redo(); assert.deepEqual(session.getState().target, {kind: 'scene', id: placed.scene.id}); assert.equal(click().original, null);
  assert.deepEqual(session.back(), []); assert.deepEqual(now(), edit); assert.deepEqual(session.getState().target, gap);
});

test('the bar names what left, warns about sounds inside the scene, and can be closed', () => {
  const {edit, store, session, click} = open();
  store.replace({...structuredClone(edit), sounds: [{atFrame: 200, recipe: 'tap', gain: 1}]});
  session.use(card('statement'));
  assert.deepEqual(click().removed, ['camera', 'before', 'after']); assert.equal(click().sounds, true); assert.equal(click().shown, true);
  session.closeBar(); assert.equal(click().shown, false); assert.ok(session.back());
});

test('redo and reopening keep the way back for a card that filled the entire gap of a short video', () => {
  const {store, session, now, click} = open({scenes: [], tail: 90, transitions: undefined, text: 'رتّب يومك'});
  const added = session.use(card('statement')); assert.ok(added.ok);
  store.undo(); store.redo();
  assert.deepEqual(session.getState().target, {kind: 'scene', id: added.scene.id}); assert.equal(click().original, null);
  session.open(); assert.equal(session.getState().target.id, added.scene.id); assert.equal(click().shown, true);
  assert.deepEqual(session.back(), []); assert.equal(now().scenes.length, 0); assert.equal(box(session), 'رتّب يومك');
});

test('restoring a Grid Glide scene cuts only the dip whose neighbour can no longer join it', () => {
  const {edit, store, session, now} = open({style: 'grid-glide', scenes: [['glide-lines', 150], ['glide-lines', 150], ['glide-lines', 150]], transitions: undefined});
  const joined = structuredClone(edit);
  for (const [i, side] of [[0, 'exit'], [1, 'enter'], [1, 'exit'], [2, 'enter']]) joined.scenes[i].data[side] = {kind: 'dip'};
  store.replace(joined);
  assert.ok(session.use(card('process')).ok);
  session.step(1); session.write({text: TEXT}); assert.ok(session.use(card('process')).ok);
  const neighbour = now().scenes[2]; session.step(-1);
  assert.deepEqual(session.back(), ['join']);
  const expected = structuredClone(joined.scenes[1]); expected.data.exit = {kind: 'cut'};
  assert.deepEqual(now().scenes, [joined.scenes[0], expected, neighbour]);
  store.undo(); assert.equal(now().scenes[1].family, 'process'); assert.deepEqual(session.back(), ['join']);
});

test('a second card on a scene remembers every edge the first one took, also while a neighbour is another scene', () => {
  const {edit, store, session, now} = open({style: 'grid-glide', scenes: [['glide-lines', 150], ['glide-lines', 150], ['glide-lines', 150]], transitions: undefined});
  const joined = structuredClone(edit);
  for (const [i, side] of [[0, 'exit'], [1, 'enter'], [1, 'exit'], [2, 'enter']]) joined.scenes[i].data[side] = {kind: 'dip'};
  const start = () => { store.replace(joined); store.select({kind: 'scene', id: joined.scenes[1].id}); session.write({text: TEXT}); assert.ok(session.use(card('process')).ok);
    session.step(1); session.write({text: TEXT}); assert.ok(session.use(card('process')).ok); session.step(-1); assert.ok(session.use(card('statement')).ok); };
  start(); const neighbour = now().scenes[2];
  assert.deepEqual(session.back(), ['join'], 'the way back still leads to the scene');
  const expected = structuredClone(joined.scenes[1]); expected.data.exit = {kind: 'cut'};
  assert.deepEqual(now().scenes, [joined.scenes[0], expected, neighbour]);
  start(); session.step(1); assert.ok(session.back()); session.step(-1);
  assert.deepEqual(session.back(), [], 'with the neighbour back, both halves come back'); assert.deepEqual(now(), joined);
});
