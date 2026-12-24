import test from 'node:test';
import assert from 'node:assert/strict';
import {bundleEngine, setSsrFrame} from './helpers/engine-bundle.mjs';
import {findAll, markupTree, textOf} from './helpers/markup.mjs';
import {ARABIC_SCENES} from './fixtures/arabic-scenes.mjs';
import {TEMPLATE_DATA} from '../engine/src/review-editor/ops/demo.ts';

// The designs' own faults that the library made easy to meet: letters cut by their own box, and a label that runs over its neighbour. Widths here are the
// test stand-in's (0.56 of the type size a letter, 0.3 a space); scripts/library-check.mjs looks at the same cards with the real fonts.
const api = await bundleEngine(`
 import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
 import {FAMILY_DESIGNS} from './engine/src/styles/family-designs';
 const geometry = {windowTop: 0, windowHeight: 1920, videoWidth: 1080, videoLeft: 0, videoTop: 0};
 export const page = (style, scene, headBox = null, words = []) => { const C = FAMILY_DESIGNS[style][scene.family]; return renderToStaticMarkup(<C scene={scene} style={style} seam={1080} sectionIndex={1} words={words} aspect={16 / 9} geometry={geometry} headBox={headBox}/>); };
`, {ssr: true, media: true, timeline: true});
const PAGE = 1080, MARGIN = 65;
const draw = (style, family, data, frame = 200) => { setSsrFrame(frame); return markupTree(api.page(style, {...structuredClone(ARABIC_SCENES.find((scene) => scene.family === family)), data})); };
const px = (value) => Number.parseFloat(value ?? 0);
const widthOf = (text, size) => [...text].reduce((sum, letter) => sum + (letter === ' ' ? 0.3 : 0.56) * size, 0);
/** The element that holds exactly these words, with the elements above it. */
const holder = (root, text) => { const hit = findAll(root, (node) => textOf(node) === text && node.children.every((child) => typeof child === 'string' || child.tag === 'bdi')).at(-1); assert.ok(hit, `«${text}» is not drawn`); return hit; };
const inherited = ({node, above}, name) => [node, ...above].find((item) => item.style[name] !== undefined)?.style[name];
const steps = (labels) => labels.map((label, i) => ({label, detail: 'التفصيل', atFrame: 10 + i * 12}));

const board = (label, frame) => { const {data} = ARABIC_SCENES.find((scene) => scene.family === 'message-board');
  return draw('magazine-interview', 'message-board', {...data, initialTitle: 'العدد الثاني', boardTitle: 'العدد الثاني', focusTitle: 'العدد الثاني', items: data.items.map((item) => ({...item, label, detail: 'تفصيل يدوي'}))}, frame); };
test('magazine: the box of a focused card and of its heading leaves room for the letters that hang below the line', () => {
  for (const frame of [40, 200]) {
    const root = board('العمل اليدوي', frame);
    let lines = 0;
    for (const hit of findAll(root, (node) => node.style['white-space'] === 'nowrap' && /ي$/.test(textOf(node)))) {
      const size = px(inherited(hit, 'font-size')), clip = hit.above.find((node) => node.style.overflow === 'hidden');
      // Everything between the line and the box that cuts it stands where the line stands, so the room is what the box adds below its own content.
      const room = -px(clip.style.bottom) || px(clip.style['padding-bottom']);
      assert.ok(room >= 0.36 * size, `frame ${frame}: «${textOf(hit.node)}» at ${size}px has ${room}px below it`); lines++;
    }
    assert.ok(lines >= 2, `frame ${frame}: ${lines} lines were looked at`);
  }
});
test('magazine: the rule under a focused title stands below the dots of its last letter, and stays where it was under any other', () => {
  const layout = (label) => JSON.parse(findAll(board(label, 200), (node) => node.attrs['data-focus-layout'])[0].node.attrs['data-focus-layout']);
  const dotted = layout('العمل اليدوي'), plain = layout('العمل السريع');
  assert.ok(dotted.ruleY - dotted.titleHeight >= 0.42 * dotted.titleSize, JSON.stringify(dotted)); assert.equal(plain.ruleY - plain.titleHeight, 24);
  assert.equal(dotted.bodyY - dotted.ruleY, plain.bodyY - plain.ruleY); assert.ok(dotted.top + dotted.height <= 591);
  const full = layout('العمل اليدوي الطويل الذي يملأ البطاقة كلها بالكلام اليدوي'); assert.ok(full.top + full.height <= 591, JSON.stringify(full));
});

test('magazine: the labels of the measured bars are cut only by the mask that has room for them', () => {
  const root = draw('magazine-interview', 'meter-receipt', {kicker: 'قياس', title: 'الفرق واضح', unit: 'دقيقة', maximum: 200, source: 'مصدر', caption: 'الفرق',
    rows: [{label: 'المونتاج اليدوي', value: 180, atFrame: 10}, {label: 'المونتاج الجديد', value: 10, atFrame: 30}]});
  assert.notEqual(holder(root, 'المونتاج اليدوي').node.style.overflow, 'hidden');
});

test('magazine: the words he says are cut only by masks that have room for their dots and hamzas', () => {
  const said = ['في', 'أصلي', 'يبدأ', 'الأسبوع'].map((text, sourceIndex) => ({text, sourceIndex, fromFrame: 10 + sourceIndex * 12, toFrame: 20 + sourceIndex * 12})); setSsrFrame(100);
  const root = markupTree(api.page('magazine-interview', {id: 'said', family: 'kinetic-text', layout: 'takeover', motion: 'land', fromFrame: 0, durationInFrames: 240, data: {title: 'رتّب يومك', sourceIndices: [0, 1, 2, 3], lang: 'ar', enter: 'rise'}}, null, said));
  for (const {text} of said) {
    const hit = holder(root, text), room = 0.33 * px(inherited(hit, 'font-size')), clips = hit.above.filter(({style}) => style['clip-path'] || (style.overflow === 'hidden' && style.height !== '1920px'));
    assert.equal(clips.length, 3, 'its own mask, the lines and their zone'); for (const {style} of clips) assert.ok((style['clip-path'] ? -px(style['clip-path'].slice('inset('.length)) : px(style['padding-bottom'])) >= room, `${text}: ${JSON.stringify(style)}`);
  }
});

test('magazine: a number stands past the end of its bar, on an English page as on an Arabic one', () => {
  for (const [side, unit, labels] of [['right', 'دقيقة', ['المونتاج اليدوي', 'المونتاج الجديد']], ['left', 'minutes', ['Before', 'After']]]) {
    const root = draw('magazine-interview', 'figures', {variant: 'bars', label: side === 'left' ? 'Saved Every Day' : 'وفّرت كل يوم', unit, bars: labels.map((label, i) => ({label, value: i ? 10 : 180}))});
    for (const value of ['180', '10']) {
      const {node, above} = holder(root, value), row = above[0].children, at = row.indexOf(node), [line, bar, mark, box] = row.slice(at - 3, at + 1).map(({style}) => ({width: px(style.width), left: style.left === undefined ? PAGE - px(style.right) - px(style.width) : px(style.left)}));
      const digits = widthOf(value, px(node.style['font-size'])), end = side === 'right' ? bar.left : bar.left + bar.width, seen = JSON.stringify({side, value, line, bar, mark, box, digits});
      assert.equal(side === 'right' ? bar.left + bar.width : bar.left, side === 'right' ? PAGE - MARGIN : MARGIN, seen); assert.ok(Math.abs(mark.left + 1.5 - end) < 4, seen);
      assert.equal(node.style['text-align'], side); const near = side === 'right' ? end - box.left - box.width : box.left - end; assert.ok(near > 15 && near < 30, seen);
      const free = side === 'right' ? box.left + box.width - digits - line.left - line.width : line.left - box.left - digits; assert.ok(line.width === 0 || (free > 5 && free < 20), seen);
      assert.ok(line.left >= MARGIN && line.left + line.width <= PAGE - MARGIN + 0.5, seen);
    }
  }
});

test('magazine: the unit under a one-digit board is drawn whole, and one that had its room keeps its place', () => {
  const unit = (data) => { const hit = holder(draw('magazine-interview', 'figures', {variant: 'slot', ...data}), data.unit), box = hit.above.find((node) => node.style.position === 'absolute' && node.style.width); return {size: px(inherited(hit, 'font-size')), width: px(box.style.width), right: px(box.style.right)}; };
  const low = unit({value: 7, label: 'أنجزت سبع مهام من عشر في هذا الأسبوع كله', unit: 'من 10 مهام'});
  assert.ok(widthOf('من 10 مهام', low.size) <= low.width, `${low.size}px in ${low.width}px`);
  const long = unit({value: 7, label: 'أنجزت سبع مهام من عشر في هذا الأسبوع كله', unit: 'من 10 مهام هذا الأسبوع'});
  assert.ok(widthOf('من 10 مهام هذا الأسبوع', long.size) <= long.width, `${long.size}px in ${long.width}px`); assert.ok(PAGE - long.right - long.width >= MARGIN);
  assert.deepEqual(unit({value: 7, label: 'أنجزت سبع مهام من عشر في هذا الأسبوع كله', unit: 'مهام'}), {size: 40, width: 90, right: 600});
});

const label = 'اكتب النقطة الثالثة';
/** Where the words of a right-to-left label end, from the left of the page. */
const leftEnd = (hit, text) => { const box = hit.above.find((node) => node.style.position === 'absolute' && node.style.right); return PAGE - px(box.style.right) - widthOf(text, px(inherited(hit, 'font-size'))); };
test('magazine: the third row, which stands clear of the buttons, keeps its label off the page number and off the tag', () => {
  const process = draw('magazine-interview', 'process', {title: 'ثلاث خطوات', caption: 'خطوات', steps: ['الأولى', 'الثانية', label].map((title) => ({title, detail: 'التفصيل'}))});
  assert.ok(leftEnd(holder(process, label), label) >= MARGIN + 64, `${leftEnd(holder(process, label), label)}`);
  const list = draw('magazine-interview', 'checklist', {kicker: 'قائمة', title: 'قائمة قصيرة', variant: 'missing', items: steps(['الأولى', 'الثانية', label])});
  const tag = findAll(list, (node) => node.style.height === '46px' && node.style.left).at(-1).node, tagEnd = px(tag.style.left) + 44 + widthOf(textOf(tag), 28);
  assert.ok(leftEnd(holder(list, label), label) >= tagEnd, `${leftEnd(holder(list, label), label)} against ${tagEnd}`);
  assert.equal(px(inherited(holder(draw('magazine-interview', 'process', {title: 'ثلاث خطوات', caption: 'خطوات', steps: ['الأولى', 'الثانية', 'الثالثة'].map((title) => ({title, detail: 'التفصيل'}))}), 'الثالثة'), 'font-size')), 62, 'a short label keeps its size');
});

test('kinetic-paper: a long handle and a long address stay in their column', () => {
  const root = draw('kinetic-paper', 'follow', {handle: '@a.creator.with.a.name', message: 'تابعني', caption: 'تابع'}), {node, above} = holder(root, '@a.creator.with.a.name');
  const [scaled, column] = [node, ...above];
  assert.match(scaled.style.transform, /scaleX/); assert.equal(scaled.style['transform-origin'], 'right');
  // The words are wider than the column before they are scaled, so they must run past the edge they are scaled from: the right one, in a right-to-left box.
  assert.equal(column.style.direction, 'rtl'); assert.equal(scaled.style.direction, 'ltr', 'the sign @ stays in front');
  assert.ok(Number(scaled.style.transform.match(/scaleX\(([\d.]+)/)[1]) >= 0.8, scaled.style.transform);
  const short = holder(draw('kinetic-paper', 'follow', {handle: '@short', message: 'تابعني', caption: 'تابع'}), '@short');
  assert.equal(inherited(short, 'font-size'), '128px'); assert.equal(short.node.style.transform, undefined);
  const english = (handle) => inherited(holder(draw('kinetic-paper', 'follow', {handle, message: 'Follow me', caption: 'Follow'}), handle), 'font-size');
  assert.equal(english('@a.creator'), '128px', 'an English card squeezes the line a little, as it always did'); assert.ok(px(english('@a.creator.with.a.name')) < 128 * 0.6, 'and never under six tenths of its width');
});

test('kinetic-paper: the unit that reads down the edge of a number stands on its plate, in English as in Arabic', () => {
  const {data} = ARABIC_SCENES.find((scene) => scene.family === 'count');
  for (const [title, unit] of [['أنجزت سبع مهام', 'مهام'], ['Finished seven tasks', 'tasks']]) {
    const {node, above: [plate]} = holder(draw('kinetic-paper', 'count', {...data, title, unit, kicker: title.split(' ')[0]}), unit);
    assert.equal(node.style.transform, 'rotate(-90deg)'); assert.equal(node.style['transform-origin'], '0 0');
    // Turned about its own left end, the line stands on the plate when that end is the plate's left edge.
    assert.equal(node.style.left === undefined ? px(plate.style.width) - px(node.style.right) - px(node.style.width) : px(node.style.left), 0, unit);
  }
});
test('kinetic-paper: the lime under the last word of an English name leaves the name in its order', () => {
  const {data} = ARABIC_SCENES.find((scene) => scene.family === 'count'), page = (title) => draw('kinetic-paper', 'count', {...data, title});
  // The marked word stands in a box of its own, and in a line read from the right a box takes the next place to the left, whatever letters are in it.
  const root = page('مع Claude Code'), marked = findAll(root, (node) => node.style.display === 'inline-block' && textOf(node) === 'Code')[0], name = marked.above.find((node) => node.attrs.dir === 'ltr');
  assert.equal(textOf(name), 'Claude Code'); assert.equal(name.style['unicode-bidi'], 'isolate'); assert.equal(textOf(marked.above.find((node) => node.style['white-space'] === 'pre')), 'مع Claude Code');
  // A name nothing splits, an Arabic line and an English one need no such piece.
  for (const title of ['Claude Code أسرع', 'أنجزت سبع مهام', 'With Claude Code']) assert.equal(findAll(page(title), (node) => node.style['unicode-bidi'] === 'isolate' && node.attrs.dir === 'ltr' && textOf(node).includes(' ')).length, 0, title);
  const band = {x: 380, y: 760, width: 320, height: 420}; setSsrFrame(200); const statement = {...structuredClone(ARABIC_SCENES.find((scene) => scene.family === 'statement'))}; statement.data = {...statement.data, title: 'مع Go Pro'};
  const strips = markupTree(api.page('kinetic-paper', statement, band)), hot = findAll(strips, (node) => node.style.display === 'inline-block' && textOf(node) === 'Pro')[0];
  assert.equal(textOf(hot.above.find((node) => node.attrs.dir === 'ltr')), 'Go Pro', 'on the pasted strips over his head as well');
});
test('the longest account name stays on its paper, its glass and in the frame, and a name that has room is drawn as it was', () => {
  const LONGEST = '@example_creator_with_long_name', size = (style, handle, message = 'تابعني') => px(inherited(holder(draw(style, 'follow', {handle, message, caption: 'تابع'}), handle), 'font-size'));
  for (const [style, room, usual, tight, least] of [['section-deck', 950, 112, '@example.creat', 112], ['calligraphic-receipts', 624, 150, '@example.creat', 70], ['paper-collage', 820, 116, '@the.example.creator', 70], ['liquid-glass', 880, 108, '@the.example.creator.o', 70]]) {
    const long = size(style, LONGEST); assert.ok(widthOf(LONGEST, long) <= room, `${style}: ${long}px is ${widthOf(LONGEST, long)} wide`); assert.ok(long >= 28, `${style}: ${long}px`);
    assert.equal(size(style, '@short'), usual, style); assert.ok(size(style, tight) >= least, `${style}: ${size(style, tight)}px`);
    assert.equal(size(style, LONGEST, 'Follow me'), long, `${style}: an English card too`);
  }
});

test('liquid-glass: the label over a tube is one line, and the label of a list ends before its tag', () => {
  const root = draw('liquid-glass', 'meter-receipt', {kicker: 'قياس', title: 'الفرق واضح', unit: 'دقيقة', maximum: 200, source: 'مصدر', caption: 'الفرق',
    rows: [{label: 'المونتاج اليدوي', value: 180, atFrame: 10}, {label: 'قبل', value: 10, atFrame: 30}]});
  const long = holder(root, 'المونتاج اليدوي'), size = px(inherited(long, 'font-size'));
  assert.equal(inherited(long, 'white-space'), 'nowrap'); assert.ok(widthOf('المونتاج اليدوي', size) <= 401, `${size}px`); assert.equal(px(inherited(holder(root, 'قبل'), 'font-size')), 68);
  const list = draw('liquid-glass', 'checklist', {kicker: 'قائمة', title: 'قائمة قصيرة', variant: 'missing', items: steps(['الأولى', 'الثانية', label])});
  const {node, above} = holder(list, label), column = above.find((item) => item.style.position === 'absolute' && item.style.right);
  const tagEnd = 52 + widthOf('03 · MISSING', 26); // the panel is 950 wide, and the tag stands 52 from its left edge
  assert.ok(950 - px(column.style.right) - widthOf(label, px(node.style['font-size'])) >= tagEnd, `${node.style['font-size']}`);
  assert.equal(holder(list, 'الأولى').node.style['font-size'], '62px');
});

test('section-deck: bars whose labels end in a letter with dots below it start lower', () => {
  const bars = (labels) => { const root = draw('section-deck', 'figures', {variant: 'bars', label: 'الفرق', unit: 'دقيقة', bars: labels.map((text, i) => ({label: text, value: 100 - i * 50}))});
    const top = px(holder(root, labels[0]).above.find((node) => node.style.position === 'absolute').style.top), bar = findAll(root, (node) => node.style['border-radius'] && /^#/.test(node.style.background ?? '') && px(node.style.top) > top)[0].node; return {gap: px(bar.style.top) - top, bottom: px(bar.style.top) + px(bar.style.height) - top}; };
  const plain = bars(['قبل', 'بعد']), dotted = bars(['المونتاج اليدوي', 'بعد']);
  assert.ok(dotted.gap >= plain.gap + 8, `${dotted.gap} against ${plain.gap}`); assert.equal(dotted.bottom, plain.bottom, 'the row ends where it ended');
});

test('receipts and paper-collage: a long label of a list gets smaller before it runs under its mark', () => {
  const long = 'اكتب كل مهام اليوم في ورقة';
  for (const variant of ['blueprint', 'missing']) {
    const task = 'اكتب مهام اليوم في ورقة', receipt = holder(draw('calligraphic-receipts', 'checklist', {kicker: 'قائمة', title: 'قائمة قصيرة', variant, items: steps([task, 'الثانية'])}), task);
    // 660 of paper less its padding, the mark and the gap before it.
    const room = 660 - 2 * 38 - 18 - (variant === 'missing' ? widthOf('ناقص', 40) + 39 : 72);
    assert.ok(widthOf(task, px(receipt.node.style['font-size'])) <= room + 1, `${variant}: ${receipt.node.style['font-size']} in ${room}`);
    const collage = holder(draw('paper-collage', 'checklist', {kicker: 'قائمة', title: 'قائمة قصيرة', variant, items: steps([long, 'الثانية'])}), long);
    assert.ok(widthOf(long, px(collage.node.style['font-size'])) <= (variant === 'missing' ? 560 : 640), `${variant}: ${collage.node.style['font-size']}`);
  }
  assert.equal(holder(draw('calligraphic-receipts', 'checklist', {kicker: 'قائمة', title: 'قائمة قصيرة', variant: 'blueprint', items: steps(['الأولى'])}), 'الأولى').node.style['font-size'], '50px');
  assert.equal(holder(draw('paper-collage', 'checklist', {kicker: 'قائمة', title: 'قائمة قصيرة', variant: 'blueprint', items: steps(['الأولى'])}), 'الأولى').node.style['font-size'], '96px');
});

test('section-deck: a statement leaves the face alone, and keeps its place at the top where the head allows it', () => {
  const words = 'أنجزت سبع مهام من عشر';
  const place = (headBox, title = words) => { setSsrFrame(200); const scene = {...structuredClone(ARABIC_SCENES.find(({family}) => family === 'statement')), data: {kicker: 'الأسبوع', title}};
    const root = markupTree(api.page('section-deck', scene, headBox)), lines = findAll(root, (node) => node.style['white-space'] === 'nowrap' && title.includes(textOf(node)) && textOf(node) !== 'الأسبوع');
    const block = lines[0].above.find((node) => node.style.position === 'absolute' && node.style.top), box = px(lines[0].node.style['line-height']), top = px(block.style.top);
    return {top, bottom: top + box * lines.length, left: PAGE - px(block.style.right) - px(block.style.width), right: PAGE - px(block.style.right), kicker: px(findAll(root, (node) => textOf(node) === 'الأسبوع' && node.style.top)[0].node.style.top), size: px(lines[0].node.style['font-size'])}; };
  const free = place({x: 300, y: 900, width: 400, height: 500});
  assert.deepEqual([free.top, free.size, free.kicker], [350, 96, 292], 'a head low in the picture leaves the released place free');
  for (const head of [null, {x: 300, y: 290, width: 420, height: 500}]) for (const title of [words, 'جملة أطول بكثير تحتاج إلى سطرين كاملين حتى تقول كل ما فيها']) {
    const low = place(head, title);
    // Under a face that is known, or where a face usually is; above the caption, and clear of the buttons on the right.
    assert.ok(low.kicker >= 880 && low.top > low.kicker, JSON.stringify(low)); assert.ok(low.bottom <= 1150, JSON.stringify(low)); assert.ok(low.right <= 853 && low.left >= 65, JSON.stringify(low));
  }
});

test('magazine: a number and its total stay inside the ring', () => {
  for (const [value, max, unit] of [[7, 10, 'مهام'], [7, 10, undefined], [45, 60, 'دقيقة'], [170, 365, 'يوم'], [72, 100, undefined]]) {
    const root = draw('magazine-interview', 'figures', {variant: 'ring', value, max, label: 'أنجزت سبع مهام من عشر في هذا الأسبوع كله', ...(unit ? {unit} : {})});
    const [track] = findAll(root, (node) => node.tag === 'circle' && node.attrs['stroke-width'] === '13'), r = px(track.node.attrs.r), cx = px(track.node.attrs.cx), cy = px(track.node.attrs.cy);
    const number = holder(root, String(value)), size = px(number.node.style['font-size']), block = number.above.find((node) => node.style.position === 'absolute' && node.style.width), top = px(block.style.top);
    const total = max === 100 ? null : holder(root, `/${max}`), small = total ? px(total.node.style['font-size']) : 0, gap = total ? 14 : 0, width = widthOf(String(value), size) + gap + (total ? widthOf(`/${max}`, small) : 0);
    // The letters' own corners, not their line boxes: capitals and digits stand 0.72 of the size high in this face.
    const corners = [[-width / 2, top + size * 0.04], ...(total ? [[width / 2, top + px(total.node.style['margin-top']) + small * 0.14]] : [[width / 2, top + size * 0.04]])];
    for (const [x, y] of corners) assert.ok(Math.hypot(x, y - cy) <= r - 6.5 - 12, `${value}/${max}: a corner is ${Math.round(Math.hypot(x, y - cy))} from the middle of a ring of ${r}`);
    assert.equal(cx, 540); if (value === 72) assert.ok(size >= 300, `a number alone keeps its size: ${size}`);
  }
});

const {contrastRatio, mergeTheme} = await import('../engine/src/core/chapters.ts'), {accentWords} = await import('../engine/src/creative-kit/accent-words.ts');
const STYLES = ['section-deck', 'kinetic-paper', 'liquid-glass', 'calligraphic-receipts', 'paper-collage', 'magazine-interview', 'grid-glide', 'documentary', 'layered-speaker'];
const inks = await bundleEngine(`
 import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
 import {ArabicTypeSceneView} from './engine/src/arabic-type/scene.tsx';import {KineticSceneRenderer} from './engine/src/creative-kit/kinetic/scenes';import {getStyleTheme} from './engine/src/styles/themes';
 import {ChapterThemeProvider} from './engine/src/creative-kit/chapter-theme';import {FollowScene} from './engine/src/creative-kit/scenes';import {SemanticSceneRenderer} from './engine/src/creative-kit/semantic/scenes';
 export {getStyleTheme};
 const words = [{sourceIndex: 0, text: 'أهم', fromFrame: 0, toFrame: 100}, {sourceIndex: 1, text: 'خطوة', fromFrame: 100, toFrame: 230}];
 export const meaning = (style, family, data, chapter = null) => renderToStaticMarkup(<ChapterThemeProvider chapter={chapter}><SemanticSceneRenderer style={style} words={words} scene={{...base, motion: 'quiet', family, layout: 'takeover', data}}/></ChapterThemeProvider>);
 export const follow = (style) => renderToStaticMarkup(<FollowScene style={style} layout="takeover" data={{handle: '@example.creator', message: 'تابع للمزيد', caption: 'تابع'}}/>);
 const geometry = {windowTop: 0, windowHeight: 1920, videoWidth: 1080, videoLeft: 0, videoTop: 0};
 const base = {id: 'one', fromFrame: 0, durationInFrames: 240, motion: 'land'};
 export const move = (style, data, chapter = null) => renderToStaticMarkup(<ChapterThemeProvider chapter={chapter}><ArabicTypeSceneView style={style} scene={{...base, family: 'arabic-type', layout: 'takeover', data: {text: 'الأسبوع', move: 'unblur', ...data}}}/></ChapterThemeProvider>);
 export const kit = (style, family, layout, data) => renderToStaticMarkup(<KineticSceneRenderer style={style} scene={{...base, family, layout, data}} geometry={geometry} aspect={16 / 9} seam={1080}/>);
`, {ssr: true, media: true, timeline: true, sourceOverrides: {'engine/src/arabic-type/moves/index.ts': "import React from 'react';export const ARABIC_MOVE_COMPONENTS = {unblur: (p) => React.createElement('i', {'data-hot': p.accent, 'data-ink': p.ink})};"}});

test('writing moves: the word that lights up can be read on the ground of every style', () => {
  const hot = (...args) => /data-hot="([^"]+)"/.exec(inks.move(...args))[1];
  for (const style of STYLES) {
    const {accent, background} = inks.getStyleTheme(style), colour = hot(style, {});
    assert.ok(contrastRatio(colour, background) >= 2.5, `${style}: ${colour} on ${background} is ${contrastRatio(colour, background).toFixed(2)}`);
    if (contrastRatio(accent, background) >= 2.5) assert.equal(colour, accent, `${style} keeps its own accent`);
  }
  assert.equal(hot('kinetic-paper', {accent: '#A52B25'}), '#A52B25', 'a colour chosen for one scene stays');
  assert.equal(hot('section-deck', {}, {ground: '#101820', accent: '#FFD23F', ink: '#FFFFFF', onAccent: '#101820'}), '#FFD23F', 'a palette that reads is used as it is');
  // Green on cream reads at 3.2 to one: videos made with it keep it, though a darker green would read better.
  assert.equal(hot('section-deck', {}, {ground: '#FBF6EA', accent: '#2F9E44', ink: '#1B1B1B', onAccent: '#1B1B1B'}), '#2F9E44');
});

const lines = await bundleEngine(`export {layout, text} from './engine/src/arabic-type/canvas'; export {WordMelt} from './engine/src/arabic-type/moves/word-melt';`, {ssr: true});

test('writing moves: English words that follow one another are read from the left, in an Arabic line as well', () => {
  const ctx = {measureText: (value) => ({width: value.length * 10}), fillText() {}};
  for (const [line, drawn] of [
    ['Claude Code', 'Claude Code'], ['10 Tools', '10 Tools'], ['Small daily habits', 'Small daily habits'], ['جرّب Claude Code', 'Claude Code جرّب'], ['Claude Code أسرع', 'أسرع Claude Code'],
    ['Claude 5 أسرع', 'أسرع Claude 5'], ['أفضل 10 Tools', 'Tools 10 أفضل'], ['Plan & Build معًا', 'معًا Plan & Build'], ['ابدأ بالأهم اليوم', 'اليوم بالأهم ابدأ'], ['من 7 إلى 10', '10 إلى 7 من'],
  ]) {
    const boxes = lines.layout(ctx, line.split(' ')), seen = [...boxes].sort((a, b) => a.left - b.left);
    assert.equal(boxes.map(({word}) => word).join(' '), line, 'the words are told in the order they are read'); assert.equal(seen.map(({word}) => word).join(' '), drawn);
    for (const [i, box] of seen.entries()) { assert.equal(box.right - box.left, box.word.length * 10); assert.equal(box.center * 2, box.left + box.right); if (i) assert.equal(box.left - seen[i - 1].right, 10, line); }
    assert.equal(seen[0].left + seen.at(-1).right, 270, `${line} stands in the middle`);
  }
  const way = (value) => { lines.text(ctx, value, 0, 0, 'Cairo', 40, '#ffffff'); return ctx.direction; };
  assert.deepEqual(['10 Tools', 'جرّب Claude', 'مهام', '70%'].map(way), ['ltr', 'rtl', 'rtl', 'rtl']);
});

test('word-melt: each phrase keeps the way it is read while one turns into the other', () => {
  const drawn = [], before = globalThis.document;
  const page = () => { const ctx = {measureText: (value) => ({width: value.length * 5}), setTransform() {}, clearRect() {}, drawImage() {}, putImageData() {}, getImageData: () => ({data: new Uint8ClampedArray(4)}), fillText(value) { drawn.push([value, ctx.direction]); }}; return ctx; };
  globalThis.document = {createElement: () => { const ctx = page(); return {getContext: () => ctx}; }};
  try {
    const props = {text: 'الفوضى', to: '10 Tools', font: 'Cairo', size: 40, ink: '#ffffff', accent: '#ffcc00', fps: 30, durationInFrames: 240, width: 270, height: 480};
    for (const t of [0.5, 1.4, 2.4]) lines.WordMelt(props).props.draw(page(), t, props);
  } finally { if (before === undefined) delete globalThis.document; else globalThis.document = before; }
  assert.deepEqual(drawn, [['الفوضى', 'rtl'], ['الفوضى', 'rtl'], ['10 Tools', 'ltr'], ['10 Tools', 'ltr']]);
});

test('words in the accent keep it wherever it reads, and take the dark form of it, or the ink, only where it does not', () => {
  const page = {accent: '#CCCCCC', accentInk: '#262626', text: '#111111', background: '#F2F2F2'};
  assert.equal(accentWords(page), '#262626'); assert.equal(accentWords(page, '#101010'), '#CCCCCC', 'asked of the ground the words stand on');
  assert.equal(accentWords({...page, accentInk: '#D0D0D0'}), '#111111', 'a second form that does not read either'); assert.equal(accentWords({...page, accentInk: undefined}), '#111111');
  assert.equal(accentWords({...page, background: '#0A1428'}, 'rgba(242,242,242,0.9)'), '#262626', 'a card that lets a little of a dark page through is still a light one');
  for (const ground of ['transparent', '#FFFFFF80', 'linear-gradient(#FFFFFF, #000000)']) assert.equal(accentWords(page, ground), page.accent, `${ground} says nothing against the accent, and never stops a video`);
  // On a dark page a card is a little lighter than the page, and an accent may read on one of them alone.
  const chapter = {ground: '#101820', accent: '#1E6470', ink: '#FFFFFF', onAccent: '#FFFFFF'}, {background, card, accent, accentInk} = mergeTheme(inks.getStyleTheme('documentary'), chapter);
  assert.ok(contrastRatio(accent, background) >= 2.5 && contrastRatio(accent, card) < 2.5, `${contrastRatio(accent, background).toFixed(2)} and ${contrastRatio(accent, card).toFixed(2)}`);
  const colourOf = (family, text) => inherited(findAll(markupTree(inks.meaning('documentary', family, TEMPLATE_DATA[family], chapter)), (node) => node.children.some((child) => typeof child === 'string' && (child.trim() === text || (text.length > 40 && child.includes(text.slice(0, 12)))))).at(-1), 'color');
  assert.equal(colourOf('chapter-quote', TEMPLATE_DATA['chapter-quote'].quote), accent, 'on the page'); assert.equal(colourOf('comment-stack', TEMPLATE_DATA['comment-stack'].comments[0].author), accentInk, 'on a card');
  assert.equal(colourOf('token-lens', TEMPLATE_DATA['token-lens'].groups[0].label), accentInk); assert.notEqual(accentInk, accent);
});

test('general shapes: words on a coloured plate, and the accent on the dark page, can be read in every style', () => {
  setSsrFrame(200);
  const row = {label: 'اكتب المهام', detail: 'في ورقة واحدة', atFrame: 10};
  const cases = [
    ['statement', 'presenter', {kicker: 'الأسبوع', title: 'أنجزت سبع مهام'}, () => null],
    ['checklist', 'takeover', {kicker: 'قائمة', title: 'ثلاث مهام', variant: 'blueprint', items: [row, {...row, label: 'ابدأ بالأهم'}]}, (theme) => theme.text],
    ['checklist', 'takeover', {kicker: 'قائمة', title: 'ثلاث مهام', variant: 'missing', label: 'المهم', items: [row, {...row, label: 'ابدأ بالأهم'}]}, (theme) => theme.background],
    ['count', 'split', {kicker: 'بالأرقام', title: 'أنجزت سبع مهام', value: 7, suffix: '', unit: 'مهام', badge: 'هذا الأسبوع', rollFrame: 5, rollDuration: 20, unitFrame: 20, badgeFrame: 30}, (theme) => theme.text],
    ['outcome', 'split', {kicker: 'الخلاصة', title: 'ثلاث نتائج', items: ['وقت أقل', 'تركيز أعلى'], footer: 'كل أسبوع'}, (theme) => theme.accent],
    ['image-compare', 'takeover', {kicker: 'قارن', title: 'أيهما أوضح؟', images: [{src: 'projects/one.png', label: 'الأول'}, {src: 'projects/two.png', label: 'الثاني'}], stamp: 'الأوضح'}, (theme) => theme.text],
    ['kinetic-hook', 'presenter', {label: 'مهم', firstTitle: 'ابدأ بالسهل', secondTitle: 'ابدأ بالأهم', stamp: 'الأهم أولًا', swapFrame: 30, stampFrame: 60}, () => null],
    ['creator-cta', 'presenter', {title: 'اطلب الدليل', prompt: 'اكتب {keyword} في التعليقات', keyword: 'دليل', handle: '@example.creator', followFrame: 20, clickedFrame: 60}, () => null],
  ];
  for (const style of STYLES) { const theme = inks.getStyleTheme(style);
    for (const [family, layout, data, canvas] of cases) {
      let looked = 0;
      for (const hit of findAll(markupTree(inks.kit(style, family, layout, data)), (node) => node.children.some((child) => typeof child === 'string' && child.trim()))) {
        const ground = [hit.node, ...hit.above].map((node) => node.style.background ?? node.style['background-color']).find((value) => /^#/.test(value ?? '')) ?? canvas(theme), ink = inherited(hit, 'color');
        if (!ground || !/^#/.test(ink ?? '')) continue;
        const ratio = contrastRatio(ink, ground); looked++;
        assert.ok(ratio >= 2.5, `${style} ${family}: «${textOf(hit.node)}» in ${ink} on ${ground} is ${ratio.toFixed(2)}`);
      }
      assert.ok(looked >= 1, `${style} ${family}: ${looked}`);
    }
  }
});

test('the general ending card: the creator\'s handle can be read on the plate it stands on in every style', () => {
  let looked = 0;
  for (const style of [...STYLES, 'one-shot']) {
    const hit = findAll(markupTree(inks.follow(style)), (node) => node.children.includes('@example.creator')).at(-1), ink = inherited(hit, 'color');
    const plate = [hit.node, ...hit.above].map((node) => node.style.background ?? node.style['background-color']).find((value) => /^#/.test(value ?? '')) ?? inks.getStyleTheme(style).card;
    if (!/^#/.test(ink) || !/^#/.test(plate)) continue;
    looked++; assert.ok(contrastRatio(ink, plate) >= 2.5, `${style}: ${ink} on ${plate} is ${contrastRatio(ink, plate).toFixed(2)}`);
  }
  assert.equal(looked, STYLES.length + 1, 'the colours of every style were asked');
});

test('general shapes: words drawn in the accent can be read on the page of every style, and a style whose accent reads keeps it', () => {
  const said = {...TEMPLATE_DATA['kinetic-text'], sourceIndices: [0, 1], emphasis: [{sourceIndex: 1, kind: 'accent'}]};
  for (const style of [...STYLES, 'one-shot']) for (const family of ['token-lens', 'comment-stack', 'chapter-quote', 'meter-receipt', 'kinetic-text']) {
    const {accent, background} = inks.getStyleTheme(style); let looked = 0, own = 0;
    for (const hit of findAll(markupTree(inks.meaning(style, family, family === 'kinetic-text' ? said : TEMPLATE_DATA[family])), (node) => node.children.some((child) => typeof child === 'string' && child.trim()))) {
      const ground = [hit.node, ...hit.above].map((node) => node.style.background ?? node.style['background-color']).find((value) => /^#/.test(value ?? '')) ?? background, ink = inherited(hit, 'color');
      if (!/^#/.test(ink ?? '')) continue;
      looked++; if (ink === accent) own++;
      assert.ok(contrastRatio(ink, ground) >= 2.5, `${style} ${family}: «${textOf(hit.node)}» in ${ink} on ${ground} is ${contrastRatio(ink, ground).toFixed(2)}`);
    }
    assert.ok(looked >= 2, `${style} ${family}: ${looked}`); if (contrastRatio(accent, background) >= 2.5) assert.ok(own, `${style} ${family} keeps its accent`);
  }
});

test('general shapes: the words of a ticket can be read on both ends of its colour, and a ticket that reads keeps its light end', () => {
  for (const style of [...STYLES, 'one-shot']) {
    const plate = findAll(markupTree(inks.meaning(style, 'ticket-offer', TEMPLATE_DATA['ticket-offer'])), (node) => /^linear-gradient/.test(node.style.background ?? ''))[0].node, [, from, to] = /deg,\s*(#\w+),\s*(#\w+|rgb\([^)]*\))\)/.exec(plate.style.background), ink = plate.style.color;
    const ends = [from, to].map((ground) => contrastRatio(ink, ground)); assert.equal(from, inks.getStyleTheme(style).accent);
    assert.ok(ends.every((ratio) => ratio >= 2.5), `${style}: ${ink} on ${from} is ${ends[0].toFixed(2)}, on ${to} ${ends[1].toFixed(2)}`);
    if (contrastRatio(ink, '#FFE4A3') >= 2.5) assert.equal(to.toUpperCase(), '#FFE4A3', style);
  }
});
