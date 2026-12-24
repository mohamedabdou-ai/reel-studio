import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createDirector, PACE} from '../engine/src/review-editor/library/director.ts';
import {createSession} from '../engine/src/review-editor/library/session.ts';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {createEditorStore} from '../engine/src/review-editor/store.ts';
import {bundleEngine} from './helpers/engine-bundle.mjs';
import {handClock} from './helpers/library-clock.mjs';
import {DRAWN, libraryEdit, styleEdit} from './helpers/library-edits.mjs';

const PROJECT = {plate: {src: 'plate.mp4', width: 1080, height: 1920, segments: []}, staticFiles: [], clips: []};
const TEXT = 'ثلاث خطوات ترتب يومك\nاكتب المهام\nابدأ بالأهم\nراجع قبل النوم';
let tab;
test.before(async () => {
  tab = await bundleEngine("export {createElement} from 'react';\nexport {renderToStaticMarkup} from 'react-dom/server';\nexport {LibraryView} from './engine/src/review-editor/panels/library';\nexport {ScenesPanel} from './engine/src/review-editor/panels/scenes.tsx';\nexport {EditorStoreProvider, createEditorStore} from './engine/src/review-editor/store.ts';\nexport {getPanels} from './engine/src/review-editor/panels.ts';\nexport {openLibrary, pageClock} from './engine/src/review-editor/panels/_library-session';",
    {ssr: true, media: true, sourceOverrides: {'engine/src/review-editor/panels/library.css': ''}});
});

/** The tab as the browser would show it first, in any state its session and director can be in. */
function open({edit = styleEdit('magazine-interview'), text, wait = PACE.quiet} = {}) {
  const store = createEditorStore(edit), session = createSession(store), clock = handClock();
  const director = createDirector({store, session, families: (style) => DRAWN[style] ?? new Set(), clock, calm: () => true});
  director.project(PROJECT); session.open(); if (text !== undefined) session.write({text}); clock.go(wait);
  const hands = {use: () => null, back: () => null, step: () => {}, point: () => {}, close: () => {}};
  const html = () => tab.renderToStaticMarkup(tab.createElement(tab.LibraryView, {project: PROJECT, store, session, director, hands}));
  return {store, session, director, clock, html, use: (key) => session.use(CARDS.find((card) => card.key === key))};
}
const card = (html, key) => new RegExp(`<button[^>]*data-card="${key}"[^>]*>.*?</button>`).exec(html)?.[0] ?? '';
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const listed = (html) => [...html.matchAll(/<button[^>]*data-card="([^"]+)"[^>]*>/g)].filter(([tag]) => !/ hidden=""/.test(tag)).map(([, key]) => key);

test('the library is the second tab, over the short timeline', () => {
  const panel = tab.getPanels().find(({id}) => id === 'library');
  assert.equal(panel.title, 'مكتبة المشاهد'); assert.equal(panel.order, 5); assert.equal(panel.timeline, 'strip');
});

test('it opens on the words of the scene, says which scene is replaced, and lists the shapes in their sections', () => {
  const {html, director} = open(), page = html(), {entries} = director.getState().wall;
  assert.match(page, /<textarea[^>]*data-follow="free"[^>]*>[^<]*\p{Script=Arabic}/u);
  assert.match(words(page), /تبديل المشهد 1 من 3 0:00 – 0:05/);
  assert.match(page, /<button[^>]*aria-label="المشهد السابق"[^>]*disabled/); assert.doesNotMatch(page, /<button[^>]*aria-label="المشهد التالي"[^>]*disabled/);
  assert.match(words(page), /مصمّمة لستايلك \d+ (شكلًا جاهزًا|أشكال جاهزة)/); assert.match(words(page), /كلمتك تتحرك/);
  assert.deepEqual([...page.matchAll(/data-card="([^"]+)"/g)].map(([, key]) => key).sort(), entries.map((entry) => entry.card.key).sort());
  assert.deepEqual(listed(page), entries.filter((entry) => entry.state !== 'waiting').map((entry) => entry.card.key), 'cards that wait are folded');
});

test('a card says what a click does with it', () => {
  const {html, director} = open({text: TEXT}), page = html(), of = (test) => director.getState().wall.entries.find(test).card.key;
  const ready = card(page, of((entry) => entry.state === 'ready' && !entry.current)); assert.match(ready, /aria-disabled="false"/); assert.match(ready, /استخدمه هنا/);
  const gap = card(page, of((entry) => entry.state === 'gap')); assert.match(gap, /ينقصه سطر/); assert.match(gap, /aria-disabled="false"/);
  const waiting = card(page, of((entry) => entry.state === 'waiting')); assert.match(waiting, /aria-disabled="true"/); assert.match(waiting, /class="lb-ask">[^<]*\p{Script=Arabic}/u); assert.doesNotMatch(waiting, /استخدمه هنا/);
});

test('the shape in the video is marked, and is not offered again while it says the same', () => {
  const {html, use, session} = open({text: TEXT}); assert.equal(use('process').ok, true);
  const mine = card(html(), 'process'); assert.match(mine, /✓ في الفيديو/); assert.match(mine, /aria-disabled="true"/); assert.match(mine, /class="lb-card gap current"/); assert.match(mine, /ينقصه سطر/, 'its details are still to be written');
  assert.doesNotMatch(card(html(), 'statement'), /في الفيديو/); assert.ok(session.getState().click);
});

test('the words understood can be corrected: the main word, the number, and one that reads two ways', () => {
  const {html, session} = open({text: 'السعر 1.500 جنيه بدل 40 جنيه'}), pressed = () => [...html().matchAll(/<button[^>]*aria-pressed="true"[^>]*>(.*?)<\/button>/g)].map(([, inside]) => words(inside));
  assert.match(words(html()), /اكتب « 1\.500 » بوضوح: 1500 أو 1\.5/); assert.ok(pressed().includes('40 جنيه'), pressed().join('|'));
  session.write({text: 'رتّبت 12 مهمة في 3 أيام', choice: {number: '3', keyword: 'مهمة'}});
  assert.ok(pressed().includes('3 أيام') && pressed().includes('مهمة') && !pressed().includes('12 مهمة'), pressed().join('|'));
  session.write({choice: {number: 'off'}}); assert.ok(!pressed().some((text) => /\d/.test(text)), pressed().join('|'));
  session.write({text: TEXT, choice: {}}); assert.match(words(html()), /3 نقاط/);
});

test('an empty box dims the wall and asks for a sentence, and the first moment shows empty frames', () => {
  const {html, session} = open({text: TEXT}); session.write({text: '  '});
  assert.match(html(), /class="lb-wall blank" inert=""/); assert.match(html(), /<textarea[^>]*placeholder="اكتب جملتك وشاهدها في كل الأشكال"/);
  assert.ok(listed(html()).length > 5, 'the last wall stays behind'); assert.match(html(), /<textarea[^>]*rows="1"/);
  const early = open({text: TEXT, wait: 0}).html(); assert.deepEqual(listed(early), []); assert.ok(early.match(/class="lb-picture"/g).length >= 10);
});

test('an edit with no place for a card says where to go instead of showing a wall', () => {
  const whole = libraryEdit({style: 'section-deck', scenes: [['intro', 300]]}), page = open({edit: whole}).html();
  assert.match(page, /هذا المشهد هو الفيديو كله، عدّله من تبويب المشاهد/); assert.doesNotMatch(page, /<textarea|data-card/);
  const empty = {...whole, scenes: []}; if (!open({edit: empty}).session.getState().target) assert.match(open({edit: empty}).html(), /لا مكان لمشهد جديد/);
});

test('the endings are offered where the video can end, and only there', () => {
  const edit = libraryEdit({style: 'section-deck', scenes: [['intro', 120], ['process', 150], ['comment', 150]], ending: {cta: 'دليل'}}), names = (html) => [...(/<div class="lb-groups".*?<\/div>/.exec(html)[0]).matchAll(/<button[^>]*>([^<]*)</g)].map(([, name]) => name);
  const o = open({edit}); assert.deepEqual(names(o.html()), ['الكل', 'جملة قوية', 'خطوات', 'أرقام', 'مقارنة', 'إثبات', 'محادثة']);
  o.session.aim({kind: 'scene', id: 'comment'}); o.clock.go(PACE.quiet); assert.equal(names(o.html()).at(-1), 'ختام');
});

test('cards that wait fold into one line that says what they need, and open in place', () => {
  const o = open({text: 'جملة واحدة واضحة'}), waiting = o.director.getState().wall.entries.filter((entry) => entry.section === 'own' && entry.state === 'waiting').map((entry) => entry.card.key);
  assert.ok(waiting.length > 2); assert.match(words(o.html()), new RegExp(`\\+${waiting.length} [^<]*تنتظر|\\+${waiting.length} شكلًا ينتظر`)); assert.match(o.html(), /class="lb-fold" aria-expanded="false"/);
  assert.ok(!listed(o.html()).some((key) => waiting.includes(key)));
  o.director.waiting('own'); o.clock.go(1000); const page = o.html();
  assert.match(page, /class="lb-fold" aria-expanded="true"/); assert.ok(waiting.every((key) => listed(page).includes(key))); assert.match(words(page), /أخفِها/);
});

test('shapes the style does not draw stay behind a closed door that says so', () => {
  const o = open({edit: styleEdit('grid-glide'), text: TEXT}), {general} = o.director.getState().wall; assert.ok(general > 0);
  assert.match(words(o.html()), /أشكال عامة شكلها أبسط وليست مصمّمة لستايلك اعرضها/); assert.match(o.html(), /class="lb-general" aria-expanded="false"/); const before = listed(o.html());
  o.director.general(true); o.clock.go(1000); assert.ok(listed(o.html()).length > before.length); assert.deepEqual(listed(o.html()).slice(0, before.length), before, 'the shapes of the style keep their places');
});

test('a scene shorter than most shapes says why so few are ready, and says nothing over example words', () => {
  const o = open({edit: libraryEdit({style: 'section-deck', scenes: [['intro', 45], ['process', 150]]}), text: TEXT}), short = /هذا المشهد أقصر من أغلب الأشكال/;
  assert.match(o.html(), short); assert.match(o.html(), /<textarea[^>]*rows="4"/); o.session.write({text: ''}); assert.doesNotMatch(o.html(), short); assert.doesNotMatch(open({text: TEXT}).html(), short);
});

test('after a click the bar says what was done and offers the way back', () => {
  const o = open({text: TEXT}); assert.doesNotMatch(o.html(), /class="lb-done"/); assert.equal(o.use('statement').ok, true);
  assert.match(words(o.html()), /تم تبديل المشهد 1.* أعد المشهد السابق/); o.session.closeBar(); assert.doesNotMatch(o.html(), /class="lb-done"/);
  const gap = open({edit: libraryEdit({style: 'section-deck', scenes: [['intro', 120, {after: 150}], ['process', 150]]})}); gap.session.aim({kind: 'gap', from: 120, to: 270}); gap.session.write({text: TEXT});
  assert.equal(gap.use('statement').ok, true); assert.match(words(gap.html()), /تمت إضافة المشهد 2.* احذف المشهد المضاف/);
});

test('the session of an editor outlives the tab, and its clock can be stopped', async () => {
  globalThis.requestAnimationFrame ??= (run) => setTimeout(() => run(performance.now()), 5); globalThis.cancelAnimationFrame ??= clearTimeout;
  const store = createEditorStore(styleEdit('section-deck')), first = tab.openLibrary(store); first.session.write({text: TEXT}); first.close();
  const again = tab.openLibrary(store); assert.equal(again.session, first.session); assert.equal(again.session.getState().draft.text, TEXT); assert.notEqual(again.director, first.director); again.close();
  const ran = [], {after, turn} = tab.pageClock, off = [after(0, () => ran.push('no')), after(5, () => ran.push('no')), turn(() => ran.push('no'))]; off.forEach((cancel) => cancel());
  // The turn itself says when to look: a fixed wait fails on a computer that is busy with other tests.
  await new Promise((done) => { after(0, () => ran.push('soon')); turn(() => { ran.push('turn'); after(20, done); }); }); assert.deepEqual([...ran].sort(), ['soon', 'turn']);
});

test('the Scenes tab opens the library on a scene whose shape can change, and only on one', () => {
  const form = (manifest, id) => {
    const store = tab.createEditorStore(manifest), props = {manifest, apply: store.apply, playhead: 0, seek() {}, selection: {kind: 'scene', id}, select() {}, issues: [], project: PROJECT};
    return tab.renderToStaticMarkup(tab.createElement(tab.EditorStoreProvider, {store}, tab.createElement(tab.ScenesPanel, props)));
  };
  const edit = styleEdit('section-deck'), {id} = edit.scenes[1];
  assert.equal(form(edit, id).match(/>بدّل شكل المشهد</g).length, 1, 'in the open form');
  const whole = libraryEdit({style: 'section-deck', scenes: [['intro', 300]]}); assert.doesNotMatch(form(whole, whole.scenes[0].id), /بدّل شكل المشهد/, 'the scene that is the whole video keeps its shape');
});

test('a picture that is read back comes from a canvas that says so, or opening the tab waits seconds for the graphics process', () => {
  const root = new URL('../engine/src/review-editor/', import.meta.url), files = readdirSync(root, {recursive: true}).filter((name) => /\.tsx?$/.test(name)).map((name) => [name, readFileSync(new URL(name.replaceAll('\\', '/'), root), 'utf8')]);
  const reads = files.filter(([, code]) => /\.(toDataURL|toBlob|getImageData)\(/.test(code)); assert.ok(reads.length, 'the frame of the creator is one');
  for (const [name, code] of reads) for (const [asked] of code.matchAll(/getContext\("2d"[^)]*\)/g)) assert.match(asked, /willReadFrequently: true/, name);
});
