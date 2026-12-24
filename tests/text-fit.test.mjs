import test from 'node:test';
import assert from 'node:assert/strict';
import {bundleEngine} from './helpers/engine-bundle.mjs';

// The real @remotion/layout-utils over a page that only knows how wide a character is, so each look at the page can be counted.
const looks = [];
const width = (text, size) => Array.from(text).reduce((sum, ch) => sum + (ch === ' ' ? 0.3 : 'مسشصض'.includes(ch) ? 0.74 : 0.52) * size, 0);
globalThis.window = {getComputedStyle: (node) => ({fontFamily: node.style.fontFamily}), addEventListener: () => {}};
globalThis.document = {createElement: () => ({style: {}, getBoundingClientRect() { const size = parseFloat(this.style.fontSize); looks.push(size); return {width: width(this.innerText, size), height: size * 1.3}; }}), body: {appendChild: () => {}, removeChild: () => {}}};

let type;
test.before(async () => { type = await bundleEngine("export {fitOnLines, fitToBox} from './engine/src/core/type.ts';"); });
const STYLE = {fontFamily: 'Cairo', fontSize: 180, fontWeight: 800};
const TEXTS = ['جملة', 'رتّب يومك من المساء', 'ثلاث خطوات ترتب يومك قبل أن يبدأ الصباح بهدوء', 'Reel Studio 4 يكتب جملتك في 25 شكلًا', 'مستشفى'];

test('a sentence takes the largest whole size that fits its lines', () => {
  for (const text of TEXTS) for (const maxBoxWidth of [260, 500, 860, 940]) for (const maxLines of [1, 2, 3]) for (const max of [48, 120, 200]) {
    const out = type.fitOnLines(text, STYLE, {maxBoxWidth, maxLines, min: 12, max}), at = (fontSize) => type.fitToBox(text, STYLE, {maxBoxWidth, maxLines, fontSize});
    const best = Array.from({length: max - 11}, (_, i) => max - i).find((size) => at(size).fits) ?? 12;
    assert.deepEqual(out, at(best), `${text} in ${maxBoxWidth}×${maxLines} up to ${max}`);
  }
});

test('finding it looks at the page at a few sizes only', () => {
  // Each text is new to the page, so nothing is remembered from the test before.
  let most = 0;
  for (const [i, text] of TEXTS.entries()) for (const maxLines of [1, 2, 3]) {
    looks.length = 0; type.fitOnLines(`${text} رقم ${i}${maxLines}`, STYLE, {maxBoxWidth: 700 + i, maxLines, min: 12, max: 200});
    most = Math.max(most, new Set(looks).size); assert.ok(looks.every(Number.isInteger), 'whole sizes, which other sentences are measured at too');
  }
  assert.ok(most <= 5, `${most} sizes`);
});
