// The tab in the studio's own browser, with a real mouse and a real keyboard.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {ROOT} from '../scripts/lib/job-paths.mjs';
import {ratioOf} from '../scripts/lib/library-check-judge.mjs';
import {openEditor} from '../scripts/lib/library-check-run.mjs';
import {pinnedBrowserExe} from '../scripts/lib/studio-lock.mjs';
import {libraryEdit, styleEdit} from './helpers/library-edits.mjs';

const PROJECTS = path.join(ROOT, 'Projects'), groupOf = new Map(CARDS.map(({key, group}) => [key, group]));
const WORDS = 'رتّبت 12 مهمة في 3 أيام\nاكتب المهام: في ورقة\nابدأ بالأهم: قبل الرسائل\nراجع مساءً: خمس دقائق';
const browserExecutable = path.join(ROOT, '.remotion', pinnedBrowserExe(ROOT));
const inBrowser = {skip: existsSync(browserExecutable) ? false : 'Installed local Chromium is absent; never download for a test.'};
let editor, folder;
test.before(async () => {
  if (inBrowser.skip) return;
  const id = `library-live-${randomUUID()}`, edit = libraryEdit({graphics: true, scenes: [['intro', 180], ['process', 180], ['comment', 150]], ending: {cta: 'دليل'}});
  folder = path.join(PROJECTS, id);
  await mkdir(folder, {recursive: true}); await writeFile(path.join(folder, 'edit.json'), JSON.stringify({...edit, id}));
  editor = await openEditor(`Projects/${id}/edit.json`, {view: {width: 1440, height: 900, deviceScaleFactor: 1}});
  await answered(() => click('.rv-tabs button', 'مكتبة المشاهد'));
});
test.after(async () => { if (inBrowser.skip) return; await editor?.close(); assert.equal(path.dirname(folder), PROJECTS); await rm(folder, {recursive: true, force: true}); });

const nap = (ms) => new Promise((done) => setTimeout(done, ms));
/** Does something to the page and waits for the wall that answers it. The old wall stays on the screen until the new one is whole, so a wall alone says nothing. */
async function answered(act) {
  await editor.eval(() => { window.__old = window.__review.library?.director.getState().wall; }); await act();
  for (let i = 0; i < 600; i += 1) {
    if (await editor.eval(() => { const wall = window.__review.library?.director.getState().wall; return Boolean(wall && wall !== window.__old && !document.querySelector('.lb-soon') && document.querySelector('.lb-card:not([hidden]):not(.waiting)')); })) return;
    await nap(50);
  }
  assert.fail('the wall never came');
}
const press = async (type, more) => editor.send('Input.dispatchMouseEvent', {type, button: 'left', clickCount: 1, ...more});
/** Presses the middle of the first element that fits, as a hand does. */
async function click(selector, text = '') {
  const at = await editor.eval((find, words) => { const el = [...document.querySelectorAll(find)].find((each) => !each.hidden && each.textContent.includes(words)); if (!el) return null; el.scrollIntoView({block: 'center'}); const box = el.getBoundingClientRect(); return {x: box.left + box.width / 2, y: box.top + box.height / 2}; }, selector, text);
  assert.ok(at, `${selector} «${text}»`); await press('mousePressed', at); await nap(40); await press('mouseReleased', at); await nap(60);
}
const key = async (name, code, number, text) => { await editor.send('Input.dispatchKeyEvent', {type: text ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: number, ...(text ? {text} : {})}); await editor.send('Input.dispatchKeyEvent', {type: 'keyUp', key: name, code, windowsVirtualKeyCode: number}); await nap(60); };
const state = () => editor.eval(() => { const {manifest} = window.__review.store.getSnapshot(); return {scenes: manifest.scenes, box: document.querySelector('.lb-text')?.value, focus: document.activeElement?.className ?? '', bar: document.querySelector('.lb-done')?.textContent ?? null, target: document.querySelector('.lb-target')?.textContent, on: document.querySelector('.lb-groups [aria-pressed="true"]')?.textContent}; });
const listed = () => editor.eval(() => [...document.querySelectorAll('.lb-card')].filter((card) => card.offsetParent).map((card) => card.dataset.card));

test('words typed in the box give a new wall, and what was understood is corrected without leaving it', inBrowser, async () => {
  await click('.lb-text'); await editor.eval(() => document.querySelector('.lb-text').select()); await answered(() => editor.send('Input.insertText', {text: WORDS}));
  await answered(() => click('.lb-fact button', '3 أيام')); const {box, focus} = await state();
  assert.equal(box, WORDS); assert.equal(focus, 'lb-text'); assert.deepEqual(await editor.eval(() => [...document.querySelectorAll('.lb-fact [aria-pressed="true"]')].map((chip) => chip.textContent)), ['3 أيام']);
});

test('a meaning shows its shapes only, and all of them come back', inBrowser, async () => {
  const all = await listed(); await click('.lb-groups button', 'أرقام'); const numbers = await listed();
  assert.ok(numbers.length > 1 && numbers.length < all.length, `${numbers.length} of ${all.length}`); assert.ok(numbers.every((name) => groupOf.get(name) === 'numbers'), numbers.join(' ')); assert.equal((await state()).on, 'أرقام');
  await click('.lb-groups button', 'الكل'); assert.deepEqual(await listed(), all);
});

test('a click puts the shape in the video, and the way back gives the old scene exactly', inBrowser, async () => {
  const before = await state(); await click('.lb-card[data-card="checklist:blueprint"]'); const {scenes, bar, focus} = await state();
  assert.equal(scenes[0].family, 'checklist'); assert.equal(scenes[0].data.title, WORDS.split('\n')[0]); assert.match(bar, /تم تبديل المشهد 1/); assert.notEqual(focus, 'lb-text', 'the keyboard is free for the preview');
  await click('.lb-done button', 'أعد المشهد السابق'); const after = await state(); assert.deepEqual(after.scenes, before.scenes); assert.equal(after.bar, null); assert.equal(after.box, WORDS);
});

test('a click right after the last letter puts in the new words, once the card shows them', inBrowser, async () => {
  const before = await state(), title = 'رتّبت 9 مهام اليوم';
  await editor.eval(() => { const {store, library: {director}} = window.__review; window.__shown = []; window.__off = store.subscribe(() => window.__shown.push(director.shown('checklist:blueprint')?.shot.scene.data.title)); });
  await click('.lb-text'); await editor.eval(() => document.querySelector('.lb-text').select()); await editor.send('Input.insertText', {text: WORDS.replace(/.*/, title)});
  await click('.lb-card[data-card="checklist:blueprint"]'); for (let i = 0; i < 100 && (await state()).scenes[0].family !== 'checklist'; i += 1) await nap(50);
  const {scenes, bar} = await state(); assert.equal(scenes[0].data.title, title); assert.equal(await editor.eval(() => { window.__off(); return window.__shown[0]; }), title, 'the card showed them before the video changed'); assert.match(bar, /تم تبديل المشهد 1/);
  await click('.lb-done button', 'أعد المشهد السابق'); assert.deepEqual((await state()).scenes, before.scenes);
  await click('.lb-text'); await editor.eval(() => document.querySelector('.lb-text').select()); await answered(() => editor.send('Input.insertText', {text: WORDS}));
});

test('Enter uses the card the keyboard is on, and Space belongs to the preview', inBrowser, async () => {
  const before = await state(); await editor.eval(() => { const cards = [...document.querySelectorAll('.lb-card')].filter((card) => card.offsetParent && card.getAttribute('aria-disabled') === 'false'); cards[0].focus(); }); await key('Tab', 'Tab', 9);
  const name = await editor.eval(() => document.activeElement.dataset.card); assert.ok(name);
  await key(' ', 'Space', 32, ' '); assert.deepEqual((await state()).scenes, before.scenes); await key(' ', 'Space', 32, ' ');
  await key('Enter', 'Enter', 13, '\r'); assert.notDeepEqual((await state()).scenes, before.scenes); await click('.lb-done button', 'أعد المشهد السابق'); assert.deepEqual((await state()).scenes, before.scenes);
});

test('the arrows walk the places, and the filter of endings does not stay where the video cannot end', inBrowser, async () => {
  for (let i = 0; i < 2; i += 1) await answered(() => click('.lb-target button[aria-label="المشهد التالي"]'));
  assert.match((await state()).target, /تبديل المشهد 3 من 3/);
  await click('.lb-groups button', 'ختام'); const endings = await listed(); assert.ok(endings.length && endings.every((name) => groupOf.get(name) === 'ending'), endings.join(' '));
  await answered(() => click('.lb-target button[aria-label="المشهد السابق"]')); const {target, on} = await state(); assert.match(target, /تبديل المشهد 2 من 3/); assert.equal(on, 'الكل'); assert.ok((await listed()).length > endings.length);
});

test('another tab and back: the words and the place are still there', inBrowser, async () => {
  await click('.rv-tabs button', 'المؤثرات'); await answered(() => click('.rv-tabs button', 'مكتبة المشاهد'));
  const {box, target} = await state(); assert.match(target, /تبديل المشهد 2 من 3/); assert.ok(box);
});

test('a meaning without a shape of the style says so, and the general shapes stand behind their door', inBrowser, async () => {
  await answered(() => editor.eval((edit) => window.__review.store.replace(edit), styleEdit('grid-glide', {graphics: true})));
  await click('.lb-groups button', 'محادثة'); assert.deepEqual(await listed(), []); assert.match(await editor.eval(() => document.querySelector('.lb-wall').textContent), /لا توجد أشكال مصمّمة لستايلك من هذا النوع/);
  await answered(() => click('.lb-general')); const general = await listed(); assert.ok(general.length && general.every((name) => groupOf.get(name) === 'chat'), general.join(' '));
});

test('the browser check sees what a cut-out edge takes from a word, as it sees what a box cuts', inBrowser, async () => {
  await editor.again();
  const seen = await editor.eval(() => {
    const frame = document.body.appendChild(document.createElement('div')); frame.style.cssText = 'position:fixed;left:0;top:0;width:1080px;height:1920px;transform:scale(.4);transform-origin:0 0;z-index:9999;background:#fff;font:600 70px monospace;color:#000;direction:ltr';
    // A word of about 670 on a paper of 500, whole papers, a turned one, and one that has not opened yet.
    const papers = {box: 'overflow:hidden', edge: 'clip-path:polygon(0 0,100% 0,98% 50%,100% 100%,0 100%)', wide: 'width:760px;clip-path:polygon(0 0,100% 0,100% 100%,0 100%)', turned: 'width:760px;transform:rotate(-7deg);clip-path:inset(0)', closed: 'clip-path:inset(0 0 100% 0)', low: 'width:760px;height:52px;clip-path:inset(0)', tight: 'width:760px;line-height:44px;clip-path:inset(-40px)'};
    frame.innerHTML = Object.entries(papers).map(([name, css], i) => `<div style="position:absolute;left:100px;top:${120 + i * 260}px;width:500px;height:120px;white-space:nowrap;${css}"><div>${name}.1234567890</div></div>`).join('');
    const items = window.__check.drawn(frame); frame.remove();
    return Object.fromEntries(items.map(({text, cut, right}) => [text.split('.')[0], {cut: Math.round(cut), right: Math.round(right)}]));
  });
  const at = JSON.stringify(seen); assert.deepEqual(Object.keys(seen).sort(), ['box', 'edge', 'low', 'tight', 'turned', 'wide'], at);
  assert.ok(seen.box.cut > 40, at); assert.ok(Math.abs(seen.edge.cut - (seen.edge.right - 590)) < 8, at);
  assert.ok(seen.wide.cut <= 2 && seen.turned.cut <= 2 && seen.tight.cut <= 2, at); assert.ok(seen.low.cut > 5, at);
});

test('the browser check sees a line pressed together, its one word behind a shape or under a small drawing, and only what an edge leaves of it', inBrowser, async () => {
  await editor.again();
  const seen = await editor.eval(() => {
    const frame = document.body.appendChild(document.createElement('div')); frame.style.cssText = 'position:fixed;left:0;top:0;width:1080px;height:1920px;transform:scale(.4);transform-origin:0 0;z-index:9999;background:#fff;font:600 60px monospace;color:#000;direction:ltr';
    // Every line is two words of five letters, 36 to 36.1 wide each; the shapes lie on the second.
    const shape = (css) => `<div style="position:absolute;left:216px;top:0;width:190px;height:70px;${css}"></div>`, box = (at, size) => `<svg style="position:absolute;left:${at}px;top:4px" width="${size}" height="${size}"><rect x="2" y="2" width="${size - 4}" height="${size - 4}" fill="none" stroke="#c00" stroke-width="4"/><path d="M${size * 0.2} ${size * 0.5} L${size * 0.4} ${size * 0.7} L${size * 0.8} ${size * 0.3}" fill="none" stroke="#c00" stroke-width="4"/></svg>`;
    const lines = {plain: ['', ''], plate: ['width:250px;background:#fd0', ''], framed: ['width:250px;border:3px solid #c00', ''], press: ['transform:scaleX(.5) rotate(4deg);transform-origin:0 0', ''], under: ['', shape('background:#c00')], glass: ['', shape('background:rgba(200,0,0,.3)')], check: ['', box(330, 60)], large: ['', box(-10, 400)], clipt: ['width:250px;overflow:hidden', '']};
    frame.innerHTML = Object.entries(lines).map(([name, [css, over]], i) => `<div style="position:absolute;left:100px;top:${100 + i * 200}px;width:800px;height:70px;line-height:70px;white-space:nowrap;${css}"><span>${name} wordy</span>${over}</div>`).join('');
    const items = window.__check.drawn(frame); frame.remove(); return Object.fromEntries(items.map(({text, narrow, past, words}) => [text.split(' ')[0], {narrow, past, words}]));
  });
  const at = JSON.stringify(seen), of = (name) => seen[name].words.at(-1);
  assert.deepEqual([seen.plain.narrow, seen.plain.words.length, of('plain').covered, of('plain').crossed], [1, 2, 0, 0], at); assert.ok(Math.abs(seen.press.narrow - 0.5) < 0.01, at);
  assert.ok(of('under').covered > 0.9 && seen.under.words[0].covered === 0 && of('glass').covered === 0, at);
  // The mark is 36 across, and the sides of its box add their own width. The page finds a thin line at most of its points, not at all of them.
  assert.ok(of('check').crossed > 20 && of('check').crossed < 52 && seen.check.words[0].crossed === 0 && of('large').crossed === 0, at);
  assert.ok(seen.plain.past === 0 && Math.abs(seen.plate.past - (11 * 36.1 - 250)) < 8 && Math.abs(seen.framed.past - (12 * 36.1 - 247)) < 8, at); // «plate wordy» and «framed wordy» on plates of 250
  assert.ok(Math.abs(of('clipt').right - 350) < 3 && of('clipt').left < 330, at);
});

test('the browser check knows where the words of an English name stand, without the colon behind them', inBrowser, async () => {
  await editor.again();
  const seen = await editor.eval(() => {
    const frame = document.body.appendChild(document.createElement('div')); frame.style.cssText = 'position:fixed;left:0;top:0;width:1080px;height:1920px;transform:scale(.4);transform-origin:0 0;z-index:9999;background:#fff;font:600 60px monospace;color:#000;direction:rtl';
    const lines = {plain: 'جرّب Claude Code: اليوم', boxed: 'جرّب Claude <b style="display:inline-block">Code</b> اليوم', kept: 'جرّب <span dir="ltr" style="unicode-bidi:isolate">Claude <b style="display:inline-block">Code</b></span> اليوم'};
    return Object.fromEntries(Object.entries(lines).map(([name, html]) => { frame.innerHTML = `<div style="position:absolute;right:100px;top:200px;white-space:pre">${html}</div>`; return [name, window.__check.drawn(frame).flatMap(({latin = []}) => latin)]; }).concat([['gone', frame.remove()]]));
  });
  const at = JSON.stringify(seen);
  for (const name of ['plain', 'boxed', 'kept']) { const [a, b] = seen[name]; assert.deepEqual(seen[name].map(({word}) => word), ['Claude', 'Code'], at); assert.ok(Math.abs(b.right - b.left - 4 * 36.1) < 4, at); assert.equal(a.left < b.left, name !== 'boxed', at); }
});

test('the browser check measures a line that reads down the page as it measures a level one', inBrowser, async () => {
  await editor.again();
  const at = await editor.eval(() => {
    const frame = document.body.appendChild(document.createElement('div')); frame.id = 'planted'; frame.style.cssText = 'position:fixed;left:0;top:0;width:1080px;height:1920px;transform:scale(.4);transform-origin:0 0;z-index:9999;background:#000;font:600 60px monospace;color:#fff;direction:ltr';
    // White letters on black, and the last five of them on a pale plate.
    const line = (name, css) => `<div style="position:absolute;width:400px;height:70px;line-height:70px;white-space:nowrap;${css}"><i style="position:absolute;left:220px;top:0;width:200px;height:70px;background:#dfe8d0"></i><span style="position:relative">${name} words</span></div>`;
    frame.innerHTML = line('level', 'left:100px;top:100px') + line('downs', 'left:900px;top:300px;transform-origin:0 0;transform:rotate(90deg)') + line('solid', 'left:300px;top:900px;transform-origin:0 0;transform:rotate(90deg)').replace(/<i.*<.i>/, '')
      + line('plate', 'left:500px;top:900px;transform-origin:0 0;transform:rotate(90deg);width:250px;background:#333').replace(/<i.*<.i>/, '') + line('under', 'left:600px;top:1500px;transform-origin:0 0;transform:rotate(-90deg)').replace(/(<i.*<.i>)(<span.*<.span>)/, '$2$1');
    const {x, y, width, height} = frame.getBoundingClientRect(); return {x, y, width, height};
  });
  const items = await editor.eval((picture) => { const frame = document.getElementById('planted'); return window.__check.video(picture, frame).finally(() => frame.remove()); }, await editor.picture(at, at.width));
  const seen = Object.fromEntries(items.map(({text, color, strips, words, past, left, right, top, bottom}) => [text.split(' ')[0], {ratio: ratioOf(color, strips), words: words.map(({covered}) => covered), past, long: Math.round(bottom - top), thick: Math.round(right - left)}])), said = JSON.stringify(seen);
  assert.ok(seen.level.ratio < 1.6 && seen.downs.ratio < 1.6 && seen.solid.ratio > 10, said);
  assert.ok(Math.abs(seen.solid.long - 11 * 36.1) < 4 && Math.abs(seen.solid.thick - seen.level.long) < 4, said); // as thick as the level one is tall
  assert.ok(seen.solid.past === 0 && Math.abs(seen.plate.past - (11 * 36.1 - 250)) < 8, said); assert.deepEqual(seen.under.words, [0, 1], said);
});
