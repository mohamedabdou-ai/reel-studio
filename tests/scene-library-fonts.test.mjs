import test from 'node:test';
import assert from 'node:assert/strict';
import {bundleEngine, setSsrFrame, setSsrGlyph} from './helpers/engine-bundle.mjs';
import {findAll, markupTree, textOf} from './helpers/markup.mjs';
import {ARABIC_SCENES} from './fixtures/arabic-scenes.mjs';

// A design drawn in another font than its own: the letters come at their heaviest weight on a taller line, the digits stand lower and can be wider. Here the
// stand-in's letters are 0.56 of the type size wide unless a test makes some of them wider, and the digits are Cairo's; the real fonts are looked at by
// `node scripts/library-check.mjs --font`.
const api = await bundleEngine(`
 import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
 import {FAMILY_DESIGNS} from './engine/src/styles/family-designs';
 import {TypographyProvider} from './engine/src/creative-kit/chapter-theme';
 import {LibrarySceneRenderer} from './engine/src/motion-library/scenes';
 const geometry = {windowTop: 0, windowHeight: 1920, videoWidth: 1080, videoLeft: 0, videoTop: 0};
 export const page = (style, scene, font) => { const C = FAMILY_DESIGNS[style]?.[scene.family]; return renderToStaticMarkup(<TypographyProvider fontFamily={font}>{C
   ? <C scene={scene} style={style} seam={1080} sectionIndex={1} words={[]} aspect={16 / 9} geometry={geometry} headBox={null}/> : <LibrarySceneRenderer scene={scene} style={style} seam={1080}/>}</TypographyProvider>); };
`, {ssr: true, media: true, timeline: true});
/** What a canvas says of Cairo's digits at 100 px, and where that puts them on a line as tall as the type. */
const CAIRO = {fontBoundingBoxAscent: 130.3, fontBoundingBoxDescent: 57.1, actualBoundingBoxAscent: 67.4, actualBoundingBoxDescent: 1.6}, INK = {top: 0.192, bottom: 0.882};
const COLUMN = 950;
const draw = (style, family, data, font = null, wider = null) => {
  setSsrFrame(200); setSsrGlyph(wider); globalThis.document.createElement = () => ({getContext: () => ({measureText: () => CAIRO})});
  try { const base = ARABIC_SCENES.find((scene) => scene.family === family); return markupTree(api.page(style, {...structuredClone(base), data: {...base.data, ...data}}, font)); }
  finally { setSsrGlyph(null); delete globalThis.document.createElement; }
};
const px = (value) => Number.parseFloat(value ?? 0);
const wide = (text, size) => [...text].reduce((sum, letter) => sum + (letter === ' ' ? 0.3 : 0.56) * size, 0);
const holder = (root, text) => { const hit = findAll(root, (node) => textOf(node) === text && node.children.every((child) => typeof child === 'string' || child.tag === 'bdi')).at(-1); assert.ok(hit, `«${text}» is not drawn`); return hit; };
const inherited = ({node, above}, name) => [node, ...above].find((item) => item.style[name] !== undefined)?.style[name];
/** The digits of an HTML line stand inside the box around them. */
const inside = (line, height, what) => { const size = px(line.style['font-size']), top = px(line.style.top); assert.ok(top + INK.top * size >= -0.5 && top + INK.bottom * size <= height + 0.5, `${what}: the digits run from ${Math.round(top + INK.top * size)} to ${Math.round(top + INK.bottom * size)} in a box of ${Math.round(height)}`); };
/** The digits of a printed number stand inside its svg. */
const printed = (root, digit, what) => { for (const {node, above} of findAll(root, (item) => item.tag === 'text' && textOf(item) === digit)) { const size = px(above.find((item) => item.attrs['font-size']).attrs['font-size']), y = px(node.attrs.y), height = px(above.find((item) => item.tag === 'svg').attrs.height); assert.ok(y - 0.674 * size >= -0.5 && y + 0.016 * size <= height + 0.5, `${what}: the digit runs from ${Math.round(y - 0.674 * size)} to ${Math.round(y + 0.016 * size)} in a box of ${Math.round(height)}`); return {size, y, height}; } assert.fail(`${what}: no «${digit}»`); };
const heavy = (options) => (Number(options.fontWeight) >= 900 ? 1.25 : 1), tabular = (options) => (options.additionalStyles?.fontVariantNumeric === 'tabular-nums' ? 1.15 : 1);

test('section-deck: the promise under a comment starts after its arrow', () => {
  const promise = 'القالب مجانًا خلال 24 ساعة', words = holder(draw('section-deck', 'comment', {promise}), promise).above.find((node) => node.style.position === 'absolute');
  assert.ok(px(words.style.right) >= 64 + 20, `the words start ${px(words.style.right)}px from the edge, the arrow and its gap take 84`); assert.ok(px(words.style.right) + px(words.style.width) <= COLUMN);
});

test('section-deck: the small line over a title is uncovered along its letters, and keeps the dots that hang below them in a font with deep letters', () => {
  for (const [family, data] of [['count', {}], ['checklist', {}]]) {
    const {data: base} = ARABIC_SCENES.find((scene) => scene.family === family), {node} = holder(draw('section-deck', family, data, 'Alexandria'), base.kicker);
    const [top, right, bottom, left] = node.style['clip-path'].match(/-?[\d.]+/g).map(Number);
    assert.ok(top <= -25 && bottom <= -25, node.style['clip-path']); assert.equal(right, 0); assert.equal(left, 0);
  }
});
test('kinetic-paper: comments start under a title of two lines, and keep their place under one', () => {
  const stack = (title, font) => { const root = draw('kinetic-paper', 'comment-stack', {title}, font), rows = findAll(root, (node) => node.style['white-space'] === 'pre' && node.style.height), boxes = findAll(root, (node) => /rotate\((-4|2)deg\)/.test(node.style.transform ?? '') && node.style.width === '800px');
    const prompt = findAll(root, (node) => node.style.width === '788px')[0].node; return {title: rows.reduce((bottom, {node}) => bottom + px(node.style.height), 350), first: px(boxes[0].node.style.top), second: px(boxes[1].node.style.top), prompt: px(prompt.style.top), lines: rows.length}; };
  for (const font of [null, 'Cairo']) {
    const long = stack('أسئلة تستحق الإجابة الواضحة من أول مرة', font); assert.equal(long.lines, 2);
    // The first comment is turned by four degrees, so the end where the title starts stands 28 px higher than its middle.
    assert.ok(long.first - 28 >= long.title, `${font}: the title ends at ${long.title}, the comment starts at ${long.first - 28}`);
    assert.equal(long.second - long.first, 180); assert.equal(long.prompt - long.first, 542); assert.ok(long.prompt + 70 <= 1306, `${font}: the prompt runs into the caption`);
    const short = stack('أسئلة مهمة', font); assert.deepEqual([short.lines, short.first, short.second, short.prompt], [1, 550, 730, 1092]);
  }
});

test('kinetic-paper: the digits of another font stand on their plate, and Lalezar\'s stand where the design put them', () => {
  const count = (font) => { const {node, above} = findAll(draw('kinetic-paper', 'count', {value: 170}, font), (item) => item.style['font-size'] === '500px')[0]; return {line: node, height: px(above[0].style.height)}; };
  inside(count('Cairo').line, count('Cairo').height, 'count'); assert.deepEqual([count(null).line.style.top, count(null).height], ['-38px', 329]);
  const proof = (font) => findAll(draw('kinetic-paper', 'proof', {value: 170}, font), (item) => item.style['white-space'] === 'nowrap' && item.style['line-height'] === '1' && item.style.position === 'absolute');
  assert.equal(proof('Cairo').length, 2); for (const {node, above} of proof('Cairo')) inside(node, px(above[0].style.height), 'proof');
  const figure = (data) => draw('kinetic-paper', 'figures', data, 'Cairo');
  const slot = findAll(figure({variant: 'slot', value: 170, unit: 'دقيقة'}), (item) => item.style['line-height'] === '1' && textOf(item) === '7')[0]; inside(slot.node, px(slot.above[0].style.height), 'slot');
  printed(figure({variant: 'counter', value: 170, unit: 'دقيقة'}), '7', 'counter');
  const bars = findAll(figure({variant: 'bars', unit: 'دقيقة', bars: [{label: 'قبل', value: 180}, {label: 'بعد', value: 10}]}), (item) => item.style['line-height'] === '1' && textOf(item) === '180')[0]; inside(bars.node, px(bars.above[0].style.height), 'bars');
  const ring = figure({variant: 'ring', value: 7, max: 10, unit: 'مهام'}), number = printed(ring, '7', 'ring'), total = findAll(ring, (item) => textOf(item) === '/ 10')[0].node;
  assert.ok(px(total.style.top) >= number.y + 0.016 * number.size, 'ring: the total starts under the number');
  const screen = draw('kinetic-paper', 'proof-screen', {}, 'Cairo'), row = findAll(screen, (item) => item.style['line-height'] === '1' && textOf(item) === '10')[0]; inside(row.node, px(row.above[0].style.height) - 10, 'proof-screen row'); printed(screen, '4', 'proof-screen number');
});

test('kinetic-paper: a number is measured with the figures it is drawn with', () => {
  const count = findAll(draw('kinetic-paper', 'count', {value: 170, suffix: ''}, 'Alexandria', tabular), (item) => item.style['font-size'] === '500px')[0];
  assert.ok(wide('170', 500) * 1.15 + 2 * px(count.node.style.left) <= px(count.above[0].style.width), `count: ${wide('170', 500) * 1.15} in ${count.above[0].style.width}`);
  const proof = findAll(draw('kinetic-paper', 'proof', {value: 170000, suffix: ''}, 'Alexandria', tabular), (item) => item.style['white-space'] === 'nowrap' && item.style['line-height'] === '1' && item.style.position === 'absolute');
  for (const {node, above} of proof) { const size = px(node.style['font-size']), end = px(node.style.left) + wide('170,000', size) * 1.15; assert.ok(end <= px(above[0].style.width) + 0.5, `proof: the number ends at ${end} on a plate of ${above[0].style.width}`); assert.ok(wide('170,000', size) * 1.15 <= COLUMN); }
});

test('kinetic-paper: the word in the round stamp has a line of its own in another font', () => {
  const stamp = (font) => { const hit = holder(draw('kinetic-paper', 'proof', {}, font), 'مثال'); return {size: px(inherited(hit, 'font-size')), line: px(inherited(hit, 'line-height'))}; };
  const cairo = stamp('Cairo'); assert.ok(cairo.line >= 1.3 * cairo.size - 0.5, JSON.stringify(cairo)); assert.equal(stamp(null).line, 78);
});

test('kinetic-paper: the heading of a page is measured at the weight it is drawn with', () => {
  const root = draw('kinetic-paper', 'proof-screen', {page: 'site', blocks: [{kind: 'heading', text: 'خطوات ترتب يومك كله'}, {kind: 'text', text: 'اكتب المهام كلها'}], focus: 0}, 'Cairo', heavy);
  const lines = findAll(root, (node) => node.style['white-space'] === 'pre' && /خطوات|يومك/.test(textOf(node)) && node.children.every((child) => typeof child === 'string')); assert.ok(lines.length);
  for (const hit of lines) { const size = px(inherited(hit, 'font-size')); assert.ok(wide(textOf(hit.node), size) * 1.25 <= 702 - 16, `«${textOf(hit.node)}» at ${size}px`); }
});

test('kinetic-paper: the marker over a heading covers the dots on top of its letters in another font', () => {
  // The dots of «ث» in Cairo reach the top of their line; the marker's stroke starts a share of its height below its own top.
  const marker = (font) => { const {node} = findAll(draw('kinetic-paper', 'proof-screen', {page: 'site', blocks: [{kind: 'heading', text: 'ثلاث خطوات ترتب يومك'}, {kind: 'text', text: 'اكتب المهام كلها'}], focus: 0}, font), (item) => item.style['mix-blend-mode'] === 'multiply')[0]; return {top: px(node.style.top), stroke: px(node.style.top) + 0.08 * px(node.style.height)}; };
  const cairo = marker('Cairo'); assert.ok(cairo.stroke <= 4, JSON.stringify(cairo)); assert.equal(marker(null).top, 4);
});

test('magazine: the large first word of a headline is measured at the weight it is drawn with', () => {
  for (const font of [null, 'Cairo']) {
    const first = holder(draw('magazine-interview', 'intro', {title: 'ثلاث خطوات ترتب يومك'}, font, heavy), 'ثلاث'), line = first.above[0].children;
    const width = line.reduce((sum, span) => sum + wide(textOf(span), px(span.style['font-size'])) * heavy({fontWeight: span.style['font-weight']}), 40 * (line.length - 1));
    assert.ok(width <= COLUMN, `${font}: the first line is ${Math.round(width)}px wide in a column of ${COLUMN}`);
  }
});

test('magazine: a first word too long for the page gets smaller with its headline, and one that fits keeps its size', () => {
  const size = (title) => { const word = title.split(' ')[0], {node} = holder(draw('magazine-interview', 'intro', {title}, null, heavy), word), at = px(node.style['font-size']); assert.ok(wide(word, at) * heavy({fontWeight: node.style['font-weight']}) <= COLUMN, `${word} at ${at}`); return at; };
  assert.equal(size('ثلاث خطوات من هنا'), 235); for (const title of ['Finished 70% Of The', 'استراتيجيتك كل يوم هنا']) assert.ok(size(title) < 235, title);
});

test('magazine: the marks on top of the large first word stay off the small line above it in another font, and nothing moves in the page\'s own', () => {
  const page = (title, font) => { const root = draw('magazine-interview', 'intro', {title, subtitle: 'سطر أول طويل يشرح الفكرة كلها · وسطر ثان يكملها حتى آخر كلمة'}, font), {node, above} = holder(root, title.split(' ')[0]);
    const last = findAll(root, (item) => item.style.position === 'absolute' && item.style['flex-direction'] === 'column').at(-1).node; return {top: px(above.find((item) => item.style.position === 'absolute').style.top), size: px(node.style['font-size']), end: last.children.reduce((sum, mask) => sum + px(mask.style.height), px(last.style.top))}; };
  // Amiri stands a hamza or a shadda a third of the type size above the row; the small line ends at 396.
  for (const title of ['أنجزت كل المهام', 'وفّرت كل الوقت هذا الأسبوع مع قائمة واحدة فقط لكل يوم من أيامك']) {
    const {top, size, end} = page(title, 'Amiri'); assert.ok(size > 100 && top - 0.32 * size >= 396, `${title}: ${top} ${size}`); assert.ok(end <= 1290, `${title}: the page ends at ${end}`);
    assert.equal(page(title, null).top, 430);
  }
  assert.equal(page('يومك يبدأ من هنا', 'Amiri').top, 430, 'a word without a mark');
});

test('paper-collage: a note keeps the letters of its label off its detail in another font', () => {
  const gap = (font) => { const root = draw('paper-collage', 'message-board', {items: ['question', 'step', 'result'].map((id) => ({id, label: 'المونتاج اليدوي', detail: 'تفصيل يدوي'}))}, font), detail = holder(root, 'تفصيل يدوي'), box = detail.above[0], note = detail.above[1];
    return {gap: px(box.style['margin-top']), size: px(inherited(holder(root, 'اليدوي'), 'font-size')), height: note.children.reduce((sum, child) => sum + child.children.length * px(child.style['line-height']) + px(child.style['margin-top']), 0)}; };
  const cairo = gap('Cairo'); assert.ok(cairo.gap >= 0.2 * cairo.size, JSON.stringify(cairo)); assert.ok(cairo.height <= 230 - 48 + 0.5, JSON.stringify(cairo)); assert.equal(gap(null).gap, 8);
});

test('paper-collage: a row of the list holds its label and its detail, whatever the font and the number of rows', () => {
  const rows = (count, font) => { const root = draw('paper-collage', 'checklist', {title: 'خطوات واضحة ترتب يومك كله من أوله', variant: 'complete', items: Array.from({length: count}, (_, i) => ({label: `الخطوة ${'أبتثج'[i]}`, detail: 'التفصيل', atFrame: 10 + i * 12}))}, font);
    return Array.from({length: count}, (_, i) => { const block = holder(root, `الخطوة ${'أبتثج'[i]}`).above[0]; return {top: px(block.style.top), bottom: px(block.style.top) + block.children.reduce((sum, child) => sum + px(child.style.height), 0), size: px(block.children[0].style['font-size'])}; }); };
  for (const [count, font] of [[3, 'Cairo'], [4, null], [4, 'Cairo']]) rows(count, font).forEach((row, i, all) => assert.ok(i === 0 || row.top >= all[i - 1].bottom - 0.5, `${count} rows in ${font}: row ${i} starts at ${row.top}, the one above ends at ${all[i - 1]?.bottom}`));
  assert.equal(rows(3, null)[0].size, 96, 'a list that had its room keeps its size');
});

test('the title over a comment box leaves the badge alone in another font, and keeps its size in the design\'s own', () => {
  const title = (style, top, font) => { const [{node}] = findAll(draw(style, 'comment', {}, font), (item) => item.style.top === `${top}px` && /التعليقات/.test(textOf(item))); assert.ok(node.children.length > 1); return {size: px(node.children[0].style['font-size']), bottom: top + node.children.reduce((sum, child) => sum + px(child.style.height), 0)}; };
  const paper = title('paper-collage', 284, null), wider = title('paper-collage', 284, 'Cairo'); assert.equal(paper.size, 124); assert.ok(wider.bottom <= paper.bottom + 2, `paper-collage: ${wider.bottom} against ${paper.bottom}`);
  const glass = title('liquid-glass', 292, null), other = title('liquid-glass', 292, 'Cairo'); assert.equal(glass.size, 116); assert.ok(other.bottom <= glass.bottom + 2, `liquid-glass: ${other.bottom} against ${glass.bottom}`);
});

test('general shapes: the title of a number scene has room for the letters that hang below its last line', () => {
  const title = 'رقم من مصدر واضح', hit = holder(draw('documentary', 'data-story', {title}, 'Amiri'), title), size = px(inherited(hit, 'font-size')), clip = hit.above.findIndex((node) => node.style.overflow === 'hidden');
  assert.ok(hit.above.slice(0, clip).some((node) => px(node.style['padding-bottom']) >= 0.3 * size), `${size}px letters are cut at the end of their line`);
});
