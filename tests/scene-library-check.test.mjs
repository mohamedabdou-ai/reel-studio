import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {ON_PURPOSE, PROMISED, apartInPicture, fieldsOf, findings, inkedOf, judge, judgeVideo, leaning, longestClean, lostWords, moved, onCaption, ratioOf, slow, tightened, unused} from '../scripts/lib/library-check-judge.mjs';
import {KEYWORDS, NAMED, PARAGRAPHS, POINTS, TEXTS, cutAt, fullest, grown, lengthsOf} from '../scripts/lib/library-check-texts.mjs';
import {checkEdit} from '../scripts/lib/library-check-edit.mjs';
import {HELD_BACK, heldBack, limitsFile, renewed} from '../scripts/lib/library-check-limits.mjs';
import {checkStyle, fullestFor, measureCards, measureSpeed, placesFor, sideBySide, twice} from '../scripts/lib/library-check-run.mjs';
import {CARDS, line as cardLine} from '../engine/src/review-editor/library/cards.ts';
import {parseContent} from '../engine/src/review-editor/library/content.ts';
import limits from '../engine/src/review-editor/library/limits.json' with {type: 'json'};
import {offersFor} from '../engine/src/review-editor/library/wall.ts';
import {clauseCaptionsDefault, defaultCaptionsFor, defaultFontFor} from '../engine/src/styles/registry.ts';
import {DRAWN, STYLES, styleEdit} from './helpers/library-edits.mjs';

const word = (text, left, top, width, height, over = {}) => ({text, kind: 'text', left, right: left + width, top, bottom: top + height, cut: 0, covered: 0, ...over});
const kinds = (list) => list.map(({kind}) => kind);

test('words inside the picture, apart from each other and in plain sight are clean', () => {
  assert.deepEqual(findings([word('رتّب يومك', 100, 200, 600, 90), word('اكتب المهام', 100, 320, 400, 60), word('1', 1000, 320, 40, 60)]), []);
});

test('words outside the picture are found on every side, with how far', () => {
  for (const at of [word('أ', -40, 100, 200, 60), word('أ', 1000, 100, 120, 60), word('أ', 100, -40, 200, 60), word('أ', 100, 1900, 200, 60)]) {
    const [found, ...rest] = findings([at]); assert.deepEqual(rest, []); assert.equal(found.kind, 'out'); assert.equal(found.by, 40);
  }
});

test('words a clipping box cuts are found once more than a shaving is gone', () => {
  assert.deepEqual(kinds(findings([word('أ', 100, 100, 200, 60, {cut: 5})])), []);
  assert.deepEqual(kinds(findings([word('أ', 100, 100, 200, 60, {cut: 9})])), ['cut']);
  assert.deepEqual(kinds(findings([word('أ', 100, 100, 200, 200, {cut: 18})])), [], 'a tenth of a tall line is its empty top'); assert.deepEqual(kinds(findings([word('أ', 100, 100, 60, 400, {cut: 18, upright: true})])), ['cut'], 'and a line that reads down the page is as tall as it is wide');
});

test('words behind a filled shape are found', () => {
  assert.deepEqual(kinds(findings([word('أ', 100, 100, 200, 60, {covered: 0.2})])), []);
  assert.deepEqual(kinds(findings([word('أ', 100, 100, 200, 60, {covered: 0.45})])), ['behind']);
});

test('one word of a line behind a shape or under a small drawing is found, and so are letters pressed together', () => {
  const line = word('اكتب كل مهام اليوم', 100, 100, 600, 60), last = (over, typed = 'اكتب كل مهام اليوم') => findings([{...line, words: [560, 410, 260, 100].map((left, i) => ({left, right: left + 140, top: 100, bottom: 160, ...(i === 3 ? over : {})}))}], [], typed).map(({kind, by}) => [kind, by]);
  assert.deepEqual([last({covered: 0.4}), last({covered: 0.8})], [[], [['behind', 80]]], 'half a word is still read'); assert.deepEqual([last({crossed: 10}), last({crossed: 36})], [[], [['over', 36]]], 'the line runs into its own check box');
  assert.deepEqual(findings([{...line, words: [{left: 100, right: 700, top: 100, bottom: 160, crossed: 36}]}], [], 'رتّب يومك'), [], 'the words of a design were drawn with its own marks');
  assert.deepEqual(findings([{...line, narrow: 0.64}]), []); assert.deepEqual(findings([{...line, narrow: 0.48}]).map(({kind, by}) => [kind, by]), [['narrow', 48]], 'a line pressed into half its width');
});

test('a line that leaves the plate it stands on, or comes closer to the side of the picture than any design does, is found', () => {
  const at = (left, over) => findings([word('اكتب كل مهام اليوم', left, 100, 600, 60, over)]).map(({kind, by}) => [kind, by]);
  assert.deepEqual([at(100, {past: 8}), at(100, {past: 40})], [[], [['past', 40]]]); assert.deepEqual(findings([word('170', 100, 100, 600, 200, {past: 90})]), [], 'a number is larger than its disc on purpose');
  assert.deepEqual([at(45), at(30), at(18), at(1080 - 600 - 10)], [[], [], [['edge', 18]], [['edge', 10]]]);
});

test('two different texts on one line are found; tight lines, a sentence in pieces and a word drawn twice are not', () => {
  const title = word('رتّب يومك في ثلاث خطوات', 100, 200, 800, 90);
  assert.deepEqual(kinds(findings([title, word('3', 860, 210, 60, 60)])), ['over']);
  assert.deepEqual(findings([title, word('اكتب المهام', 100, 275, 400, 60)]), [], 'the boxes of two lines may share a quarter of their height');
  assert.deepEqual(kinds(findings([title, word('اكتب المهام', 100, 268, 400, 60)])), ['over'], 'more than that and the letters touch');
  const parts = (left, top, width) => kinds(findings([word('رتّب يومك', 500, 200, 400, 90), word('في ثلاث خطوات', left, top, width, 90)], ['رتّب يومك في ثلاث خطوات']));
  assert.deepEqual(parts(420, 200, 100), [], 'two parts of one sentence on one line may reach into each other'); assert.deepEqual(parts(500, 245, 90), [], 'and so may two of its lines, in a hand that climbs'); assert.deepEqual(parts(500, 225, 90), ['over']);
  assert.deepEqual(kinds(findings([word('رتّب يومك', 500, 200, 400, 90), word('في ثلاث خطوات', 480, 210, 300, 90)], ['رتّب يومك في ثلاث خطوات'])), ['over'], 'its two lines on each other');
  assert.deepEqual(findings([title, title]), [], 'a shadow copy');
  assert.deepEqual(findings([title, word('شكل', 100, 200, 800, 90, {kind: 'ink'})]), [], 'a drawing on a canvas has no words to compare');
  // In a slanted hand one word of a line climbs, and the box of the line stands above the others as well.
  const box = (left, top, width, height) => ({left, right: left + width, top, bottom: top + height}), climbing = word('أنجزت تصميمات تستحق', 100, 100, 800, 160, {words: [box(700, 170, 200, 90), box(400, 150, 250, 110), box(100, 100, 250, 120)]});
  assert.deepEqual(findings([climbing, word('بالأرقام', 720, 110, 160, 50)]), []); assert.deepEqual(kinds(findings([climbing, word('بالأرقام', 120, 110, 160, 50)])), ['over']);
});

test('words that stand on a colour close to their own are found, by the ratio the picture itself shows', () => {
  assert.deepEqual(kinds(findings([word('الأسبوع', 100, 200, 600, 90, {ratio: 1.1})])), ['unread']);
  assert.equal(findings([word('الأسبوع', 100, 200, 600, 90, {ratio: 2.16})])[0].by, 2.2, 'it says how far the two are apart');
  assert.deepEqual(findings([word('الأسبوع', 100, 200, 600, 90, {ratio: 2.3})]), []);
  const large = (ratio) => kinds(findings([word('الأسبوع', 100, 200, 600, 90, {ratio, size: 64})]));
  assert.deepEqual([large(1.5), large(1.8)], [['unread'], []], 'large letters read on a nearer colour');
  assert.deepEqual(findings([word('الأسبوع', 100, 200, 600, 90)]), [], 'a word that was not measured is not judged'); assert.deepEqual(findings([word('−', 100, 200, 60, 8, {ratio: 1.1})]), [], 'a sign fills its own box, so no ground is left in it');
  assert.deepEqual(findings([word('01', 100, 200, 600, 90, {ratio: 1.2, faint: true})]), [], 'a faint outline is part of the ground');
});

test('how far a word stands out is its own colour against the ground between its letters, at the worst place along it', () => {
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0], area = (...parts) => parts.flatMap(([color, n]) => Array.from({length: n}, () => color).flat());
  const near = (found, wanted, why) => assert.ok(Math.abs(found - wanted) < 0.1, `${why}: ${found}, not ${wanted}`);
  near(ratioOf([...BLACK, 1], [area([BLACK, 60], [WHITE, 40])]), 21, 'the letters themselves are not the ground');
  near(ratioOf([...BLACK, 0.5], [area([[128, 128, 128], 60], [WHITE, 40])]), 4, 'half transparent ink is half as dark');
  near(ratioOf([...WHITE, 1], [area([WHITE, 60], [BLACK, 40]), area([WHITE, 100])]), 1, 'white words that run from a dark ground onto a white one');
  near(ratioOf([0, 0, 0, 0], [area([BLACK, 30], [WHITE, 70])]), 21, 'letters painted with a picture have no colour of their own, so the two ends speak');
});

test('the creator\'s own words are found when they are too small to read, unless the same card says them larger', () => {
  const typed = 'أنجزت سبع مهام هذا الأسبوع\nاكتب المهام: في ورقة واحدة', detail = word('في ورقة واحدة', 100, 400, 120, 20, {size: 18});
  assert.deepEqual(kinds(findings([detail], [], typed)), ['small']); assert.equal(findings([detail], [], typed)[0].by, 18);
  assert.deepEqual(findings([{...detail, size: 20}], [], typed), []);
  assert.deepEqual(findings([word('1', 100, 400, 20, 20, {size: 16})], [], 'أنجزت 7 من 10 مهام'), [], 'the number of a step is not the 10 he wrote');
  assert.deepEqual(findings([detail]), [], 'without the typed text nobody knows whose words they are');
  assert.deepEqual(findings([word('اكتب مصدر الرقم', 100, 400, 120, 20, {size: 16})], [], typed), [], 'a note of the design itself');
  assert.deepEqual(findings([word('الأسبوع', 100, 200, 80, 20, {size: 16}), word('أنجزت سبع مهام هذا الأسبوع', 100, 260, 700, 80, {size: 72})], [], typed), [], 'a kicker that repeats the title');
  assert.deepEqual(findings([word('ورقة واحدة', 100, 200, 80, 20, {size: 16}), word('اكتب المهام في ورقة', 100, 260, 700, 80, {size: 72}), word('واحدة', 100, 360, 300, 80, {size: 72})], [], typed), [], 'also when the title breaks its line inside those words');
  assert.deepEqual(kinds(findings([word('الأسبوع', 100, 200, 80, 20, {size: 16}), word('هذا الأسبوع', 100, 260, 100, 20, {size: 17})], [], typed)), ['small', 'small']);
});

test('words the card took from the creator and never shows are found, however a design sets the ones it shows', () => {
  const sentence = 'وفّرت 2000 دقيقة كل يوم', typed = `${sentence}\nقبل: 180 دقيقة`, number = word('2000', 300, 600, 500, 300), label = word('يوم', 800, 400, 120, 60);
  const [found, ...more] = findings([number, label], ['يوم', sentence], typed); assert.deepEqual([found.kind, found.by, found.text, more], ['lost', 3, ['وفّرت دقيقة كل'], []]);
  assert.deepEqual(findings([word(sentence, 100, 300, 800, 90), number], ['يوم', sentence], typed), []);
  assert.deepEqual(findings([word('وفّرت', 700, 300, 200, 90), word('٢٬٠٠٠', 400, 300, 200, 90), word('دقي', 200, 300, 100, 90), word('قة كل يوم', 100, 420, 400, 90)], [sentence], typed), [], 'in other digits, with the thousands apart, a word in two pieces');
  // A line a design dims behind the one in focus is not a line that is nowhere.
  const shade = word(sentence, 100, 300, 800, 90, {faint: true}); assert.deepEqual(kinds(findings([shade, number], [sentence], typed)), ['faint']);
  assert.deepEqual(findings([shade, number], [sentence, 'قبل: 180 دقيقة'], typed).map(({kind, text}) => [kind, ...text]), [['faint', 'وفّرت دقيقة كل يوم'], ['lost', 'قبل: 180']], 'one answer for each text');
  assert.deepEqual(findings([number], ['اكتب مصدر الرقم', 'web'], typed), [], 'what he did not write is not asked for');
  assert.deepEqual(findings([word('unblur', 100, 300, 800, 90, {kind: 'ink'})], ['يوم'], typed), [], 'a word drawn on a canvas');
  // His account and the word he asks for are his too, and so is a word the card adds and says so.
  const promised = ['@example.creator', 'دليل', 'بالأرقام'], asked = (shown) => findings([word(sentence, 100, 300, 800, 90), ...shown], [sentence, ...promised.slice(0, 2)], typed, promised).map(({kind, text}) => [kind, ...text]);
  assert.deepEqual(asked([word('دليل', 100, 500, 200, 60)]), [['lost', '@example.creator'], ['lost', 'بالأرقام']]); assert.deepEqual(asked(promised.map((text, i) => word(text, 100, 500 + i * 100, 200, 60))), []);
  assert.deepEqual(asked(promised.map((text, i) => word(text, 100, 500 + i * 100, 200, 60, {size: 12 + i * 10}))), [['small', '@example.creator']]);
});

test('the words of an English name stand from the left, inside an Arabic line as well', () => {
  const sentence = 'جرّب Claude Code اليوم', typed = `${sentence}\nراجع Google Ads: ثم Smart Bidding`, at = (name, left, top = 310) => ({word: name, left, right: left + 190, top, bottom: top + 70});
  const shown = (latin, ...more) => findings([word(sentence, 100, 300, 800, 90, {latin}), ...more], [sentence], typed).map(({kind, by, text}) => [kind, by, ...text]);
  assert.deepEqual(shown([at('Claude', 300), at('Code', 510)]), []); assert.deepEqual(shown([at('Claude', 510), at('Code', 300)]), [['turned', 210, 'Claude Code']]);
  assert.deepEqual(findings([word('جرّب Claude', 510, 300, 400, 90, {latin: [at('Claude', 510)]}), word('Code', 300, 300, 190, 90, {latin: [at('Code', 300)]}), word('اليوم', 100, 300, 180, 90)], [sentence], typed).map(({kind}) => kind), ['turned'], 'each word in an element of its own');
  assert.deepEqual(shown([at('CLAUDE', 510), at('CODE', 300)]), [['turned', 210, 'CLAUDE CODE']]);
  assert.deepEqual(shown([at('Claude', 510), at('Code', 700, 420)]), [], 'a name that goes on in the next line'); assert.deepEqual(shown([at('Claude', 740), at('Code', 110, 340)]), [], 'nor on a slanted paper, where the end of one line stands as low as the start of the next'); assert.deepEqual(shown([at('Ads', 700), at('Smart', 300)]), [], 'two names beside each other');
});

test('a card that failed or drew nothing is a finding of its own', () => {
  assert.deepEqual(kinds(findings('failed')), ['failed']); assert.deepEqual(kinds(findings('empty')), ['empty']); assert.deepEqual(kinds(findings([])), ['empty']);
});

test('what a design does on purpose is set aside by card, style, kind and words, and nothing else of that card is', () => {
  const at = (style, card, drawn, typed = 'رتّب يومك\nWrite It Down') => judge({style, card}, drawn, [], typed);
  const digit = word('7', 400, 500, 200, 300, {cut: 150, covered: 0.44}), purposes = at('paper-collage', 'figures:slot', [digit]);
  assert.deepEqual([kinds(purposes.faults), kinds(purposes.meant)], [[], ['cut', 'behind']]); assert.deepEqual(kinds(at('paper-collage', 'figures:slot', [{...digit, text: 'مهمة مكتملة'}]).faults), ['cut', 'behind']);
  assert.deepEqual(kinds(at('paper-collage', 'figures:counter', [digit]).faults), ['cut', 'behind'], 'another card'); assert.deepEqual(kinds(at('paper-collage', 'figures:slot', [digit, word('مثال', 1000, 1000, 300, 120)]).faults), ['out'], 'another fault');
  assert.deepEqual(kinds(at('calligraphic-receipts', 'comparison', [word('النتيجة', 760, 1050, 130, 50), word('مثال', 800, 1040, 140, 70)]).faults), ['over'], 'two texts on each other, whatever the card');
  // A shadda that stands on the small line above it, in a font that is not the style's own.
  const marks = [word('يوم', 850, 290, 100, 24), word('وفّرت 170 دقيقة كل يوم', 300, 300, 650, 120)], over = (style, card, more) => kinds(judge({style, card, ...more}, marks, [], 'وفّرت 170 دقيقة كل يوم\nقبل: 180').faults);
  assert.deepEqual([over('documentary', 'statement', {font: true}), over('documentary', 'statement'), over('documentary', 'outcome', {font: true}), over('magazine-interview', 'statement', {font: true})], [[], ['over'], ['over'], ['over']]);
  assert.ok(!unused([], ['documentary']).some(({font}) => font), 'what only another font needs is not missed in the style\'s own');
  for (const entry of ON_PURPOSE) { assert.match(entry.why, /\w{4}/); assert.ok(entry.card && entry.kind && (entry.own || entry.of), `${entry.card} ${entry.kind} says whose words it speaks of`); if (entry.style) assert.equal(heldBack(entry.style, entry.card), undefined, `${entry.style} ${entry.card} is not offered`); }
});

test('a purpose speaks of the one text it is about: the message that was read, the side that fades, and never the last point or the title', () => {
  const typed = 'رتّب يومك مبكرًا\nاكتب المهام: في ورقة\nابدأ بالأهم: قبل العاشرة\nراجع كل مساء: خمس دقائق', {headline, points} = parseContent(typed), words = [headline, ...points.map(cardLine)];
  /** The card with one of its texts gone, or with one of them faint, or cut, or behind a stroke. */
  const verdict = (style, card, texts, wrong, over) => judge({style, card}, texts.flatMap((text, i) => text !== wrong ? [word(text, 100, 100 + i * 100, 600, 60)] : over ? [word(text, 100, 100 + i * 100, 600, 60, over)] : []), texts, typed);
  const passes = (...args) => { const {faults, meant} = verdict(...args); assert.equal(faults.length + meant.length, 1, `${args.slice(0, 2)} «${args[3]}»: ${JSON.stringify([faults, meant])}`); return !faults.length; };
  for (const over of [undefined, {faint: true}, {cut: 30}, {covered: 1}]) assert.deepEqual(words.map((text) => passes('documentary', 'chat-thread:bubbles', words, text, over)), [true, true, true, false], 'the oldest messages leave, the last one never');
  assert.deepEqual(words.map((text) => passes('documentary', 'chat-thread:notifications', words, text)), [true, true, true, false]);
  const few = ['رتّب يومك', 'اكتب المهام', 'ابدأ بالأهم'];
  for (const card of ['chat-thread:bubbles', 'chat-thread:notifications']) assert.deepEqual(few.map((gone) => judge({style: 'documentary', card}, few.filter((text) => text !== gone).map((text, i) => word(text, 100, 100 + i * 100, 600, 60)), few, few.join('\n')).faults.length), [1, 1, 1], 'a short chat may lose nothing');
  const tight = ['أنجزت 7 من 10 مهام هذا اليوم', 'اختر الأهم', 'بعد الظهر', 'رأي زميل']; assert.equal(tight.join('').length, 55);
  assert.deepEqual(judge({style: 'kinetic-paper', card: 'chat-thread:bubbles'}, tight.map((text, i) => word(text, 100, 100 + i * 100, 600, 60, i ? {} : {cut: 27})), tight, tight.join('\n')).faults, [], 'one that fills its screen may');
  const parts = [headline, ...points.flatMap(({label, detail}) => [label, detail])];
  for (const style of ['magazine-interview', 'grid-glide', 'documentary', 'layered-speaker']) assert.deepEqual(parts.map((text) => passes(style, 'message-board', parts, text)), [false, true, true, true, true, false, false], style);
  for (const over of [undefined, {cut: 40}, {covered: 0.6}]) assert.deepEqual(parts.map((text) => passes('liquid-glass', 'token-lens', parts, text, over)), [false, true, true, true, true, false, false], 'the lens stands on the last group');
  const lens = (drawn, words = [], asked = typed) => judge({style: 'liquid-glass', card: 'token-lens'}, drawn, words, asked).faults.map(({kind, text}) => [kind, ...text]);
  assert.deepEqual(lens([word('02', 100, 100, 40, 30, {cut: 9})]), [], 'the number on a chip'); assert.deepEqual(lens([word('12', 100, 100, 40, 30, {cut: 9})]), [['cut', '12']]);
  // The lens takes a detail word by word: the one of a group that is over may be gone, one the last group says as well may not.
  const scores = 'أي أداة؟\nالبداية: 8 من 10\nالتصدير: 5 من 10\nالعربية: 9 من 10', tokens = ['8', '5', '9', 'من', '10'], without = (gone) => lens(tokens.filter((token) => token !== gone).map((token, i) => word(token, 100 + i * 100, 100, 60, 60)), tokens, scores);
  assert.deepEqual([without('8'), without('9'), without('10')], [[], [['lost', '9']], [['lost', '10']]]);
  for (const page of ['web', 'chat']) assert.deepEqual(words.map((text) => passes('liquid-glass', `proof-screen:${page}`, words, text, {faint: true})), [false, true, false, false]);
  assert.deepEqual(parts.map((text) => passes('section-deck', 'comparison', parts, text, {faint: true})), [false, true, true, false, false, false, false]);
  assert.deepEqual(parts.map((text) => passes('calligraphic-receipts', 'comparison', parts, text, {covered: 0.5})), [false, true, true, false, false, false, false]);
  assert.deepEqual(parts.map((text) => passes('calligraphic-receipts', 'comparison', parts, text)), parts.map(() => false), 'the old value can still be read under the stroke');
});

test('a purpose no run met is reported, so the list never outlives the design it speaks of', () => {
  const seen = [judge({style: 'paper-collage', card: 'figures:slot'}, [word('7', 400, 500, 200, 300, {cut: 150, covered: 0.44})], [], 'رتّب يومك')];
  const left = unused(seen, ['paper-collage']);
  assert.ok(!left.some(({card}) => card === 'figures:slot')); assert.ok(left.some(({card}) => card === 'chat-thread:notifications')); assert.ok(!left.some(({style}) => style === 'liquid-glass'), 'a style that was not checked proves nothing');
});

test('words and drawings of the scene that stand on the caption are found; those beside or above it are not', () => {
  const caption = word('رتّب يومك', 300, 1400, 480, 80, {caption: true}), at = (...items) => kinds(onCaption([caption, ...items]));
  assert.deepEqual(at(word('اكتب المهام', 350, 1440, 300, 60)), ['caption']); assert.deepEqual(at(word('اكتب المهام', 350, 1300, 300, 90)), []);
  assert.deepEqual(at(word('3', 100, 1410, 60, 60)), [], 'beside it'); assert.deepEqual(at(word('اكتب المهام', 350, 1342, 300, 60)), [], 'two pixels are a touch');
  const ink = (rows) => word('شكل', 200, rows[0], 700, rows.at(-1) - rows[0], {kind: 'ink', rows});
  assert.deepEqual(at(ink([1100, 1200, 1300])), []); assert.deepEqual(at(ink([1300, 1420, 1450, 1600])), ['caption']);
  assert.deepEqual(at(ink([1100, 1200, 1390, 1500, 1600])), [], 'a drawing with nothing on the rows of the caption');
  assert.deepEqual(onCaption([word('اكتب المهام', 350, 1440, 300, 60)]), [], 'a scene that hides the caption');
});

test('the words of a card and of the video stand in the same places, down to the faint number behind them', () => {
  const card = [word('رتّب يومك', 100, 200, 600, 90), word('01', 40, 100, 300, 400, {faint: true}), word('شكل', 200, 900, 700, 300, {kind: 'ink', rows: [900, 1200]})];
  const near = (items, by) => items.map((item) => ({...item, left: item.left + by, right: item.right + by, top: item.top - by, bottom: item.bottom - by}));
  assert.deepEqual(moved(card, near(card, 3)), []); assert.deepEqual(findings(card.map((item) => ({...item, left: item.left - (item.faint ? 90 : 0)}))), [], 'a faint number may leave the picture');
  assert.deepEqual(kinds(moved(card, near(card, 9))), ['moved', 'moved', 'moved']); assert.equal(moved(card, near(card, 9))[0].by, 9);
  assert.deepEqual(moved(card, [card[0], {...card[1], text: '02'}, card[2]]).map(({kind, text}) => [kind, ...text]), [['missing', '01'], ['extra', '02']]);
  assert.deepEqual(moved(card, [...card, word('رتّب', 300, 1400, 200, 80, {caption: true})]), [], 'the caption belongs to the video alone');
  assert.deepEqual(kinds(moved('failed', card)), ['missing']);
  const dressed = word('رتّب يومك', 100, 200, 600, 90, {color: [10, 20, 30, 1], size: 60, face: 'Cairo 900'}), other = (over) => moved([dressed], [{...dressed, ...over}]).map(({kind, text}) => [kind, ...text]);
  assert.deepEqual(other({color: [14, 22, 28, 0.95]}), [], 'a shade nobody sees'); assert.deepEqual(other({color: [10, 90, 30, 1]}), [['dress', 'رتّب يومك', 'colour 10 20 30 1, in the video 10 90 30 1']]);
  assert.deepEqual(other({face: 'Lalezar 400'}), [['dress', 'رتّب يومك', 'face Cairo 900, in the video Lalezar 400']]); assert.deepEqual([other({size: 61}), other({size: 70})], [[], [['dress', 'رتّب يومك', 'size 60, in the video 70']]]);
  assert.deepEqual(moved([dressed], [{...dressed, color: [0, 0, 0, 0.3]}, dressed]), [], 'the word stands on its own shadow');
});

test('after a click every word of the video is measured on the drawn frame: one that cannot be told from its ground, one that is not there, and one nobody measured', () => {
  const at = {style: 'magazine-interview', card: 'comparison'}, seen = (...items) => judgeVideo(at, items, 'رتّب يومك\nاكتب المهام').faults.map(({kind, text}) => [kind, ...text]);
  const fine = word('رتّب يومك', 100, 200, 600, 90, {size: 60, ratio: 8, inked: 0.3});
  assert.deepEqual(seen(fine, word('رتّب', 100, 1400, 300, 60, {caption: true}), word('01', 100, 900, 300, 400, {faint: true})), [], 'the caption and a faint number are not the scene\'s words');
  assert.deepEqual(seen({...fine, ratio: 1.3}), [['unread', 'رتّب يومك']]); assert.deepEqual(seen({...fine, ratio: undefined}), [['unmeasured', 'رتّب يومك']]); assert.deepEqual(seen(fine, word('−', 40, 200, 60, 8, {ratio: 1.1})), []);
  assert.deepEqual(seen({...fine, inked: 0.01}), [['hidden', 'رتّب يومك']], 'the picture has none of its colour'); assert.deepEqual(seen({...fine, inked: 0.03}), [], 'the thinnest large letters of the studio');
  assert.deepEqual(seen({...fine, text: 'اكتب · راجع ·', right: 126, bottom: 263, inked: 0.016}), [], 'a dot that stands alone at the end of a line');
  const stack = (text) => judgeVideo({style: 'magazine-interview', card: 'chat-thread:notifications'}, [{...fine, text, inked: 0}], 'رتّب يومك\nراجع قائمة الأسبوع كلها قبل النوم وانقل ما بقي منها إلى الغد بلا تأجيل جديد\nاكتب المهام').faults.length; assert.deepEqual([stack('رتّب يومك'), stack('اكتب المهام')], [0, 1], 'what a design hides on purpose is not in the picture either'); assert.deepEqual(seen({...fine, size: 24, inked: 0.01}), [], 'the thin lines of small type mix with their ground');
  assert.deepEqual(seen(fine, word('قبل', 100, 900, 300, 60, {ratio: 1.2, size: 48, inked: 0.3})), [], 'what the design does on purpose it does in the video too');
});

test('how much of a word is really in the picture is the share of points nearer to its colour than to the ground', () => {
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0], area = (...parts) => parts.flatMap(([color, n]) => Array.from({length: n}, () => color).flat());
  assert.equal(inkedOf([...BLACK, 1], [area([BLACK, 30], [WHITE, 70])]), 0.3); assert.equal(inkedOf([...BLACK, 1], [area([WHITE, 100])]), 0); assert.equal(inkedOf([...BLACK, 0.5], [area([[128, 128, 128], 20], [WHITE, 80])]), 0.2);
  assert.equal(inkedOf([...BLACK, 1], [area([BLACK, 30], [WHITE, 70]), area([WHITE, 100])]), 0.15, 'along the whole word'); assert.equal(inkedOf([0, 0, 0, 0], [area([WHITE, 100])]), null, 'letters painted with a picture have no colour of their own');
});

test('a card is slow when it takes twice as long as the design promised', () => {
  const fine = Object.fromEntries(Object.entries(PROMISED).map(([name, ms]) => [name, ms * 1.9]));
  assert.deepEqual(slow(fine), []); assert.deepEqual(slow({...fine, open: undefined, key: NaN}).map(({name}) => name), ['open', 'key'], 'what was not measured was not proved');
  assert.deepEqual(slow({...fine, click: PROMISED.click * 2 + 1}), [{kind: 'slow', name: 'click', ms: PROMISED.click * 2 + 1, most: PROMISED.click * 2}]);
});

test('the longest clean text is the last one before the first fault, whatever is clean after it', () => {
  const trials = [[12, true], [20, true], [31, false], [40, true], [52, false]].map(([length, clean]) => ({length, clean}));
  assert.equal(longestClean(trials), 20); assert.equal(longestClean([...trials].reverse()), 20);
  assert.equal(longestClean([{length: 12, clean: false}, {length: 20, clean: true}]), null); assert.equal(longestClean([]), null);
  assert.equal(longestClean([{length: 20, clean: true}, {length: 20, clean: false}, {length: 12, clean: true}]), 12, 'two sentences of one length, one of them wider');
});

test('parts that fail together lose a tenth, those at fault only', () => {
  assert.deepEqual(tightened({headline: 40, label: 21, points: 4}), {headline: 36, label: 18, points: 4}); assert.deepEqual(tightened({headline: 3}), {headline: 2});
  assert.deepEqual(tightened({headline: 40, label: 21, detail: 30, points: 4}, ['label']), {headline: 40, label: 18, detail: 30, points: 4});
});

test('a fault names the fields its words came from, and every field when they are nobody\'s', () => {
  const content = parseContent('ثلاث خطوات ترتب يومك\nاكتب المهام: في ورقة واحدة\nابدأ بالأهم: قبل العاشرة'), of = (...texts) => fieldsOf([{kind: 'out', by: 9, text: texts}], content);
  assert.deepEqual(of('ترتب يومك'), ['headline']); assert.deepEqual(of('المهام'), ['label']); assert.deepEqual(of('قبل العاشرة'), ['detail']);
  assert.deepEqual(of('اكتب المهام', 'ناقص'), ['label'], 'a word of the design has no field'); assert.deepEqual(of('خطوات', 'قبل العاشرة'), ['headline', 'detail']);
  assert.deepEqual(of('ناقص'), ['headline', 'label', 'detail']); assert.deepEqual(fieldsOf([{kind: 'failed', by: 0, text: []}], content), ['headline', 'label', 'detail']);
});

test('the check writes twelve sentences, short, middle and long, of the kinds a card can ask for: steps with and without a detail, two numbers, and scores', () => {
  assert.equal(Object.keys(TEXTS).length, 12);
  // And two with an English name of two words where a design may take it apart: at the end of the sentence, in a point and in its detail.
  const [steps, pair] = Object.values(NAMED).map((text) => parseContent(text)), name = /[A-Z][a-z]+ [A-Z][a-z]+/; assert.equal(Object.keys(NAMED).length, 2);
  for (const c of [steps, pair]) assert.ok(/[A-Z][a-z]+ [A-Z][a-z]+$/.test(c.headline) && c.points.every(({label}) => name.test(label)) && c.number, c.headline); assert.equal(steps.points.length, 3); assert.ok(steps.points.some(({detail}) => name.test(detail))); assert.ok(pair.points.length === 2 && pair.points.every(({number}) => number));
  for (const kind of ['steps', 'plain', 'pair', 'score']) {
    const [s, m, l] = ['s', 'm', 'l'].map((size) => parseContent(TEXTS[`${kind}-${size}`]));
    assert.ok(s.headline.length < m.headline.length && m.headline.length < l.headline.length, kind);
    assert.equal(l.points.length, kind === 'pair' ? 2 : 3); if (kind === 'pair' || kind === 'score') assert.ok([s, m, l].every((c) => c.points.every((p) => p.number)), kind);
    assert.ok([s, m, l].every((c) => c.points.every((p) => (kind === 'plain') === !p.detail)), kind);
  }
});

test('no word of a long text is written twice, so one that is lost cannot be found in another line', () => {
  const missed = [];
  for (const [name, paragraph] of Object.entries(PARAGRAPHS)) for (const part of [{headline: 140, line: 128}, {headline: 140, line: 128, points: 2}, {headline: 140, line: 60, points: 6}, {headline: 140, label: 44, detail: 74}, {headline: 140, label: 20, detail: 36, points: 6}, {headline: 33, label: 17, detail: 29}, {headline: 47, label: 26, detail: 41, points: 4}, {headline: 61, line: 52, points: 4}]) {
    const {text} = grown(paragraph, 'steps', part), lines = text.split('\n');
    lines.forEach((own, i) => own.split(' ').forEach((_, at, words) => { if (words[at].replace(/[^\p{L}\p{N}]/gu, '').length > 3 && !lostWords(lines.map((other, j) => j === i ? words.filter((_, k) => k !== at).join(' ') : other), lines, text).length) missed.push(`${name} ${JSON.stringify(part)} ${words[at]}`); }));
  }
  assert.deepEqual(missed, []);
});

test('a growing text is as long as it is asked to be, keeps its number, and only its own field grows', () => {
  const rest = (c, field) => JSON.stringify([field === 'headline' ? '' : c.headline, c.points.map((p) => [field === 'label' ? '' : p.label, field === 'detail' ? '' : p.detail])]);
  const size = (c, field) => (field === 'headline' ? c.headline.length : Math.max(...c.points.map((p) => p[field].length)));
  for (const [name, paragraph] of Object.entries(PARAGRAPHS)) for (const form of ['steps', 'plain', 'two', 'pair', 'score']) for (const field of ['headline', 'label', 'detail']) {
    if (field === 'detail' && form !== 'steps' && form !== 'two') continue; // there the detail is the number, or there is none
    const lengths = lengthsOf(paragraph, field), all = lengths.map((length) => parseContent(grown(paragraph, form, {[field]: length}).text)), at = `${name} ${form} ${field}`;
    assert.ok(lengths[0] <= 14 && lengths.at(-1) >= (field === 'headline' ? 130 : 70) && lengths.length <= 16, `${at}: ${lengths}`);
    assert.ok(all.every((c, i) => !i || size(c, field) > size(all[i - 1], field)), at); assert.equal(new Set(all.map((c) => rest(c, field))).size, 1, at);
    assert.ok(all.every((c) => c.points.length === (form === 'steps' || form === 'plain' ? 3 : 2) && c.points.every((p) => (form === 'plain') === !p.detail) && new Set(c.points.map((p) => p.label)).size === c.points.length), `${at}: the points are different texts`);
    // A cut at a word can leave a long word open. Words the text does not use yet fill it, so what is clean at a length was tried at that length.
    const pieces = (c) => field === 'headline' ? [c.headline] : c.points.map((p) => p[field]);
    lengths.forEach((length, i) => { if (length >= 14 && length <= (field === 'headline' ? 120 : 52)) assert.ok(pieces(all[i]).every((one) => one.length <= length && one.length > length - 4), `${at} ${length}: ${pieces(all[i]).map((one) => one.length)}`); });
    if (form === 'pair' || form === 'score') assert.ok(all.every((c) => c.points.every((p) => p.number)), `${at} keeps its numbers`);
    if (form === 'steps' && field === 'headline') assert.ok(all.every((c) => name === 'english' ? c.number?.value === 70 && c.number.max === 100 : c.number?.value === 7 && c.number.max === 10), at);
  }
  for (const text of ['رتّب يومك، ثم راجع القائمة', 'كلمة']) for (const length of [3, 9, 11, 40]) { const cut = cutAt(text, length); assert.ok(text.startsWith(cut) && cut && !/[،,\s]$/.test(cut)); assert.ok(cut.length <= Math.max(length, text.split(/[،\s]/)[0].length)); }
  assert.ok(KEYWORDS.every((keyword, i) => !i || keyword.length >= KEYWORDS[i - 1].length)); for (const kind of [/^[a-z ]+$/i, /^[^a-z]+$/i]) assert.ok(KEYWORDS.some((k) => kind.test(k) && k.length < 5) && KEYWORDS.some((k) => kind.test(k) && k.length > 23), String(kind));
  for (const keyword of KEYWORDS) { const {text, choice} = grown(PARAGRAPHS.ordinary, 'steps', {keyword}); assert.equal(parseContent(text, choice).keyword, keyword); }
  for (const length of lengthsOf(PARAGRAPHS.ordinary, 'line')) { const c = parseContent(grown(PARAGRAPHS.ordinary, 'steps', {line: length}).text); assert.ok(c.points.length === 3 && c.points.every((p) => p.detail && p.label.length + p.detail.length + 2 <= Math.max(length, 14)), `${length}`); }
  for (const count of POINTS) for (const form of ['steps', 'plain', 'score']) assert.equal(parseContent(grown(PARAGRAPHS.ordinary, form, {points: count}).text).points.length, count);
  for (const paragraph of Object.values(PARAGRAPHS)) {
    const {text, choice} = fullest(paragraph, 'steps', {headline: 40, label: 22, detail: 30, keyword: 18}, 4), full = parseContent(text, choice);
    assert.ok(full.headline.length <= 40 && full.headline.length > 28 && full.points.length === 4 && full.points.every((p) => p.label.length <= 22 && p.detail.length <= 30));
    assert.ok(full.keyword.length <= 18 && full.keyword.length > 9 && full.headline.includes(full.keyword), full.keyword);
  }
  const {text, choice} = fullest(PARAGRAPHS.ordinary, 'steps', {keyword: 24}, 3), word = parseContent(text, choice); assert.ok(word.keyword.length > 16 && word.keyword.length <= 24, 'a card that draws the word alone still gets a long one');
  const claim = fullest(PARAGRAPHS.english, 'pair', {label: 13, keyword: 12}, 2, {said: 4, picked: 1}), said = parseContent(claim.text, claim.choice); assert.equal(said.headline.split(' ').length, 4); assert.ok(!said.keyword.includes(' ') && said.headline.includes(said.keyword) && said.keyword.length > 6, 'a card can ask for few words, and for one picked word');
});

test('every measured card takes a text as full as its limits, in each kind of letters it writes', () => {
  for (const style of STYLES) for (const {options, keys} of placesFor(style, Object.keys(limits[style]))) {
    const edit = checkEdit(styleEdit(style, {fps: 30, tail: 300}), style, {...options, seconds: 12}), target = {kind: 'scene', id: options.scene ?? 'process'};
    for (const key of keys) {
      const full = fullestFor(edit, target, key), limit = limits[style][key], at = `${style} ${key}`;
      assert.deepEqual(full.map(([name]) => name), /:(kashida-stretch|kufi-tiles|letters-snap|pen-write)$/.test(key) ? ['wide', 'ordinary'] : ['wide', 'ordinary', 'english'], `${at}: four moves are for Arabic letters`);
      for (const [name, asked] of full) {
        assert.ok(asked, `${at} ${name}: no full text fits`); const c = parseContent(asked.text, asked.choice);
        if (limit.keyword > 12 && !/glide-chapter|claim-proof|kashida|kufi/.test(key)) assert.ok(c.keyword.length > Math.min(limit.keyword, c.headline.length / 2) * 0.6, `${at} ${name}: ${c.keyword}`);
        if (limit.headline) assert.ok(c.headline.length > limit.headline * 0.7, `${at} ${name}: ${c.headline}`);
      }
    }
  }
});

/** Stands in for the browser: each card is a function from the words to what it draws. */
const wallOf = (cards, captions = []) => { let words, asked; return {picture: async () => '', ask: async (name, ...args) => { if (name === 'click') return {drawn: captions}; if (name === 'back') return true; if (name === 'write') { words = parseContent(args[0], args[1]); asked = Object.keys(args[2]); return true; } return asked.filter((key) => cards[key]).map((key) => ({key, words: [words.headline, words.keyword, ...words.points.flatMap((p) => [p.label, p.detail])], ...cards[key](words)})); }}; };
const line = (text, y, over) => word(text, 100, y, Math.min(800, text.length * 10), 40, {size: 40, ...over});

test('one field grows at a time until the card breaks, and what a card can never write large enough is left out of its text', async () => {
  const listed = (c, size, most) => ({drawn: [line(c.headline, 100, {cut: c.headline.length > 50 ? 30 : 0}), ...c.points.flatMap((p, i) => [line(p.label, 300 + i * 200, {cut: p.label.length > most ? 30 : 0}), ...(p.detail ? [line(p.detail, 360 + i * 200, {size})] : [])])]});
  const cards = {
    process: (c) => c.points.length === 3 ? listed(c, 30, 30) : {why: {kind: 'need', need: {ask: 'points', min: 3}}},
    'checklist:blueprint': (c) => c.points.length === 3 ? listed(c, 18, 40) : {why: {kind: 'need', need: {ask: 'points', min: 3}}},
    statement: (c) => c.headline.length > 60 ? {why: {kind: 'refused', detail: 'Too big: expected string to have <=60 characters', long: ['headline']}} : {drawn: [line(c.headline, 100)], words: [c.headline, c.keyword]},
  };
  const {limits: found, absent} = await measureCards(wallOf(cards), 'documentary', [...Object.keys(cards), 'proof']);
  assert.deepEqual(absent, ['proof']);
  assert.ok(found.process.headline > 40 && found.process.headline <= 50 && found.process.label > 20 && found.process.label <= 30 && found.process.detail >= 70, JSON.stringify(found.process));
  // Its details are always 18 px: points without a detail are measured in their place, and the rest is not lost with them.
  assert.equal(found['checklist:blueprint'].detail, 0); assert.equal(found['checklist:blueprint'].points, undefined);
  assert.ok(found['checklist:blueprint'].headline > 40 && found['checklist:blueprint'].label > 30 && found['checklist:blueprint'].label <= 40 && found['checklist:blueprint'].keyword > 20, JSON.stringify(found['checklist:blueprint']));
  assert.deepEqual(Object.keys(found.statement).sort(), ['headline', 'keyword']); assert.equal(found.statement.headline, 60, 'the engine names its own most, and that very length is tried');
});

test('a limit holds for the widest letters of that length, and is looked for between two steps', async () => {
  // A line of 32 letters, and wide ones take a tenth more, as they do in the fonts of the studio: 29 of them fit.
  const own = new Set(`${PARAGRAPHS.wide.headline} ${PARAGRAPHS.wide.points}`.split(' ')), others = new Set(`${PARAGRAPHS.ordinary.headline} ${PARAGRAPHS.ordinary.points}`.split(' ')), room = (text) => text.length * (text.split(' ').some((word) => own.has(word) && !others.has(word)) ? 1.1 : 1);
  const {limits: {statement}} = await measureCards(wallOf({statement: (c) => ({drawn: [line(c.headline, 100, {cut: room(c.headline) > 32 ? 30 : 0})], words: [c.headline, c.keyword]})}), 'documentary', ['statement']);
  assert.ok(statement.headline >= 28 && statement.headline <= 29, JSON.stringify(statement));
});

test('a card that draws only the picked word is not held to the length of the sentence, and a word is measured in English letters too', async () => {
  const wide = (text) => [...text].reduce((sum, letter) => sum + (/[a-z]/i.test(letter) ? 1.5 : 1), 0);
  const cards = {'glide-chapter': (c) => ({drawn: [line(c.keyword, 100, {cut: wide(c.keyword) > 21 ? 30 : 0})], words: [c.keyword]}), statement: (c) => ({drawn: [line(c.headline, 100), line(c.keyword, 200)], words: [c.headline, c.keyword]})};
  const {limits: found} = await measureCards(wallOf(cards), 'documentary', Object.keys(cards));
  assert.deepEqual(Object.keys(found['glide-chapter']), ['keyword']); assert.ok(found['glide-chapter'].keyword >= 13 && found['glide-chapter'].keyword <= 15, JSON.stringify(found)); assert.ok(found.statement.headline > 100 && found.statement.keyword >= 24, JSON.stringify(found));
  // The sentence and the word are both fine on their own, and too much together.
  const both = {statement: (c) => ({drawn: [line(c.headline, 100), line(c.keyword, 200, {cut: c.headline.length > 60 && c.keyword.length > 14 ? 30 : 0})], words: [c.headline, c.keyword]})}, {limits: {statement}} = await measureCards(wallOf(both), 'documentary', ['statement']);
  assert.ok(statement.headline <= 60 || statement.keyword <= 14, JSON.stringify(statement));
});

test('a move for one Arabic word, or one the engine itself holds short, still gets a number, because a card without one is not offered', async () => {
  const cards = {
    'arabic-type:kashida-stretch': (c) => /^[\u0600-\u06FF]+$/.test(c.keyword) ? {drawn: [line(c.keyword, 100)], words: [c.keyword]} : {why: {kind: 'need', need: {ask: 'arabic-word'}}},
    'arabic-type:letters-snap': (c) => c.keyword.length > 21 ? {why: {kind: 'refused', detail: 'Letter moves support up to 40 characters and three words', long: true}} : {drawn: [line(c.keyword, 100)], words: [c.keyword]},
  };
  const {limits: found} = await measureCards(wallOf(cards), 'documentary', Object.keys(cards)), arabic = KEYWORDS.filter((keyword) => /^[\u0600-\u06FF]+$/.test(keyword)).map((keyword) => keyword.length);
  assert.ok(Math.max(...arabic) >= 15, 'a long word with its prefix and its pronoun'); assert.deepEqual(found, {'arabic-type:kashida-stretch': {keyword: Math.max(...arabic)}, 'arabic-type:letters-snap': {keyword: 20}}, 'the longest word tried that it drew');
});

test('a page that writes each point on one line is measured by the whole line, and gives up its third point before its sentence and its lines get short', async () => {
  // A page shows so many rows of twenty letters. What comes after them is below the window.
  const written = (c) => [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)];
  const page = (most, wide = () => 20) => (c) => { if (c.points.length > 3) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 3}}}; let left = most; const words = written(c), rows = (text) => Math.ceil(text.length / wide(words.join('').length)); return {words, drawn: words.flatMap((text, i) => (left -= rows(text)) < 0 ? [] : [line(text, 100 + i * 200)])}; };
  const ticket = (c) => { if (c.points.length > 2) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 2}}}; const words = written(c); return {words, drawn: ['العرض', ...words.slice(0, 2)].map((text, i) => line(text, 100 + i * 200))}; };
  // The third sets a short text larger, so a text that is not the longest can be the first to break.
  const cards = {outcome: page(9, (all) => all < 110 ? 14 : 20), 'proof-screen:web': page(9), 'proof-screen:chat': page(4), 'ticket-offer': ticket}, {limits: found} = await measureCards(wallOf(cards), 'documentary', Object.keys(cards));
  const {'proof-screen:web': web, 'proof-screen:chat': chat} = found, at = JSON.stringify(found);
  assert.deepEqual([Object.keys(web), Object.keys(chat)].map((fields) => fields.sort()), [['headline', 'keyword', 'line'], ['headline', 'keyword', 'line', 'points']], at);
  assert.equal(found['ticket-offer'].points, 1, 'it never draws the second point'); assert.ok(found['ticket-offer'].line > 100, at);
  assert.ok(web.headline >= 32 && web.line >= 20, at); assert.equal(chat.points, 2, at); assert.ok(chat.headline >= 32 && chat.line >= 12, at);
  for (const [key, {headline, line: longest}] of Object.entries(found)) for (const part of [{headline, line: longest}, {headline}, {line: longest}, ...[14, 26, 38].flatMap((h) => [16, 27, 38].filter((l) => h <= headline && l <= longest).map((l) => ({headline: h, line: l})))]) for (const paragraph of Object.values(PARAGRAPHS)) {
    const {text} = grown(paragraph, 'steps', {...part, points: found[key].points ?? 3}), {words, drawn} = cards[key](parseContent(text));
    assert.ok(words.every((own, i) => own.length <= (i ? longest : headline)), text); assert.deepEqual(findings(drawn, words, text), [], `${key}: ${text}`);
  }
});

test('a page that loses a whole point however short its lines are goes on to fewer points at once', async () => {
  const ticket = (c) => { if (c.points.length > 2) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 2}}}; const words = [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)]; return {words, drawn: ['العرض', ...words.slice(0, 2)].map((text, i) => line(text, 100 + i * 200))}; };
  const wall = wallOf({'ticket-offer': ticket}); let together = 0; const {limits: {'ticket-offer': found}} = await measureCards({...wall, picture: async () => { together += 1; return ''; }}, 'documentary', ['ticket-offer']);
  assert.ok(found.points === 1 && found.headline > 100 && found.line > 100 && found.keyword > 20, JSON.stringify(found)); assert.ok(together < 40, `drawn ${together} times with all its parts`);
});

test('a page keeps the points of a usual list as long as a sentence and lines people really write fit beside them', async () => {
  const written = (c) => [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)], longest = (c) => Math.max(...written(c).slice(1).map((text) => text.length)), atMost = (c, max) => c.points.length > max && {why: {kind: 'need', need: {ask: 'fewer-points', max}}};
  /** Loses its last line whenever these words do not fit. */
  const page = (max, fits) => (c) => atMost(c, max) || {words: written(c), drawn: written(c).slice(0, fits(c.headline.length, longest(c), c.points.length) ? undefined : -1).map((text, i) => line(text, 100 + i * 200))};
  const cards = {
    'proof-screen:web': page(3, (headline) => headline <= 44), // its window ends before a sentence of forty-eight letters does, whatever the lines say
    'proof-screen:chat': page(3, (headline, whole) => headline <= 38 && whole <= 25),
    outcome: page(6, (headline, whole, points) => whole <= (points > 3 ? 17 : 35)), // four points only with lines too short to say much
    'chat-thread:bubbles': page(6, (headline, whole, points) => points < 4 ? whole <= 35 : points < 5 && headline <= 47 && whole <= 30), // four points beside a sentence of the usual length
    'chat-thread:notifications': page(6, (headline, whole, points) => points < 6 && whole <= 60),
    'ticket-offer': (c) => { const drawn = page(3, (headline, whole) => whole <= (headline <= 46 ? 51 : 36))(c); return drawn.why ? drawn : {...drawn, drawn: [...drawn.drawn, line('العرض', 1700)]}; }, // a third row for the sentence takes a row from every line
  };
  let texts = 0; const wall = wallOf(cards), {limits: found} = await measureCards({...wall, ask: async (name, ...args) => { texts += name === 'write' ? 1 : 0; return wall.ask(name, ...args); }}, 'documentary', Object.keys(cards)), at = JSON.stringify(found);
  const {'proof-screen:web': web, 'proof-screen:chat': chat, outcome, 'chat-thread:bubbles': four, 'chat-thread:notifications': five, 'ticket-offer': rows} = found, between = (value, from, to) => value >= from && value <= to;
  assert.ok(web.points === undefined && between(web.headline, 43, 44) && web.line > 120, at);
  assert.ok(chat.points === undefined && between(chat.headline, 37, 38) && between(chat.line, 24, 25), at);
  assert.ok(outcome.points === 3 && outcome.headline > 130 && between(outcome.line, 34, 35), at);
  assert.ok(four.points === 4 && between(four.headline, 46, 47) && between(four.line, 29, 30), at);
  assert.ok(five.points === 5 && five.headline > 130 && between(five.line, 55, 60), at);
  assert.ok(rows.points === undefined && between(rows.headline, 44, 46) && between(rows.line, 48, 51), at);
  // A page is looked for by halves and not letter by letter: a style is measured in minutes.
  assert.ok(texts < 900, `${texts} texts written`);
});

test('a page gives up a long picked word before it gives up a point', async () => {
  // The picked words are set larger: beside three of them the lines have to be short.
  const page = (c) => { if (c.points.length > 3) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 3}}}; const words = [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)], fits = c.points.length < 3 || c.headline.length <= 35 && Math.max(...words.slice(1).map((text) => text.length)) <= (c.keyword.length <= 16 ? 27 : 15); return {words, drawn: words.slice(0, fits ? undefined : -1).map((text, i) => line(text, 100 + i * 200))}; };
  const {limits: {'proof-screen:chat': found}} = await measureCards(wallOf({'proof-screen:chat': page}), 'documentary', ['proof-screen:chat']), at = JSON.stringify(found);
  assert.ok(found.points === undefined && found.headline >= 32 && found.headline <= 35 && found.line >= 24 && found.line <= 27, at); assert.ok(found.keyword >= 13 && found.keyword <= 16, at);
});

test('a short line is short in every point and every kind of letters, though a point may begin with two long words', () => {
  for (const [name, paragraph] of Object.entries(PARAGRAPHS)) for (const length of [13, 16, 18, 20, 24]) {
    const lines = parseContent(grown(paragraph, 'steps', {line: length, points: 4}).text).points.map(cardLine); assert.ok(lines.every((text) => text.length <= length && text.length > length - 8), `${name} ${length}: ${lines.join(' | ')}`);
    const words = lines.join(' ').split(/[: ]+/).filter((word) => word.length > 3); assert.equal(new Set(words).size, words.length, `${name} ${length}`);
  }
});

test('a long text ends above the plate of the caption, which only the video shows', async () => {
  // Thirty letters to a row of sixty pixels, from 700 down. The caption begins at 900, and its plate a little higher.
  const card = (c) => ({words: [c.headline], drawn: [{...line(c.headline, 700), bottom: 700 + Math.ceil(c.headline.length / 30) * 60}, word('01', 950, 840, 60, 50)]}), caption = word('قبل الرسائل', 300, 900, 400, 50, {caption: true});
  const {limits: free} = await measureCards(wallOf({statement: card}), 'documentary', ['statement']), {limits: held} = await measureCards(wallOf({statement: card}, [caption]), 'documentary', ['statement']);
  assert.ok(free.statement.headline > 130, JSON.stringify(free)); assert.ok(held.statement.headline > 78 && held.statement.headline <= 90, JSON.stringify(held));
});

test('the word he asks for counts while a card is measured, as it does in the check', async () => {
  const card = (c) => ({words: [c.headline, 'دليل'], drawn: [line(c.headline, 100), ...(c.headline.length > 60 ? [] : [line('دليل', 500)])]});
  const {limits: {statement: found}} = await measureCards(wallOf({statement: card}), 'documentary', ['statement']); assert.ok(found.headline > 50 && found.headline <= 60, JSON.stringify(found));
});

test('a slow answer is asked for again before it counts, because another program can hold a pass up', async () => {
  const paced = (keys) => { let pass = -1; return {passes: () => pass + 1, show: async () => { pass += 1; }, again: async () => {}, type: async () => {}, ask: async (name) => ({opening: {open: 300, first: 0}, heard: [keys[pass]], answered: {words: 400, redraw: 0}, usable: ['process'], click: {ms: 60}})[name]}; };
  for (const [keys, best, passes] of [[[5, 6], 5, 2], [[150, 140, 5, 6], 5, 3], [[150, 140, 150, 145], 140, 4]]) { const editor = paced(keys), {key} = await measureSpeed(editor, 'documentary'); assert.deepEqual([key, editor.passes()], [best, passes]); }
});

test('a page whose lines are short however many there are keeps all its points', async () => {
  // Small plates: none holds more than eighteen letters, beside one or beside four.
  const plates = (c) => { if (c.points.length > 4) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 4}}}; const words = [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)]; return {words, drawn: words.map((text, i) => line(text, 100 + i * 200, {cut: i && text.length > 18 ? 30 : 0}))}; };
  const {limits: {outcome: found}} = await measureCards(wallOf({outcome: plates}), 'documentary', ['outcome']);
  assert.ok((found.points ?? 4) === 4 && found.line >= 15 && found.line <= 18, JSON.stringify(found));
});

test('parts that break one another at their longest start as long as most people write them, and each grows as far as the others let it', async () => {
  // A detail of more than twenty-eight letters takes a second row and climbs into its label, unless that is a short one.
  const steps = (c) => { if (c.points.length !== 3) return {why: {kind: 'need', need: {ask: 'points', min: 3}}}; return {words: [c.headline, ...c.points.flatMap((p) => [p.label, p.detail])], drawn: [line(c.headline, 100), ...c.points.flatMap((p, i) => [line(p.label, 300 + i * 200), line(p.detail, p.detail.length > 28 && p.label.length > 14 ? 310 + i * 200 : 360 + i * 200)])]}; };
  const {limits: {process: found}} = await measureCards(wallOf({process: steps}), 'documentary', ['process']), at = JSON.stringify(found);
  assert.ok(found.label > 60 && found.detail >= 25 && found.detail <= 28 && found.headline > 130, at);
});

test('one text whose last letters are cut inside the limits is a matter of its letters: shorter lines would not mend it, so the numbers stay', async () => {
  const unlucky = grown(PARAGRAPHS.ordinary, 'steps', {headline: 26, line: 19, points: 3}).text.split('\n').at(-1), short = (c) => Math.max(...c.points.map((p) => p.label.length + (p.detail ? p.detail.length + 2 : 0))) < 24;
  const page = (cut) => (c) => { if (c.points.length > 3) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 3}}}; const words = [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)]; return {words, drawn: words.map((text, i) => line(text, 100 + i * 200, {cut: cut(text, c) ? 20 : 0}))}; };
  const cards = {'chat-thread:bubbles': page((text) => text === unlucky), 'proof-screen:web': page((text, c) => c.headline.length > 20 && short(c))}, {limits: found} = await measureCards(wallOf(cards), 'documentary', Object.keys(cards));
  assert.ok(found['chat-thread:bubbles'].line > 120, JSON.stringify(found));
  assert.ok(found['proof-screen:web'].headline <= 20 || found['proof-screen:web'].line < 24, 'short lines that break in every kind of letters are no accident');
});

test('a page that breaks with one kind of letters only is held shorter, when other words of that kind break there too', async () => {
  // Type that grows while the page is half empty: only English words are cut, and only in the middle of the room.
  const page = (c) => { if (c.points.length > 3) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 3}}}; const words = [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)], longest = Math.max(...words.slice(1).map((text) => text.length)), middle = words.every((text) => /[A-Za-z]{3}/.test(text)) && c.headline.length >= 30 && c.headline.length <= 45 && longest >= 22 && longest <= 45; return {words, drawn: words.map((text, i) => line(text, 100 + i * 200, {cut: middle && !i ? 30 : 0}))}; };
  const {limits: {'proof-screen:web': found}, notes} = await measureCards(wallOf({'proof-screen:web': page}), 'documentary', ['proof-screen:web']);
  assert.ok(found.headline < 30 || found.line < 22, JSON.stringify(found)); assert.ok(notes.some(({field}) => field === 'inside')); assert.ok(!notes.some(({field}) => field === 'letters'));
});

test('a line that loses its end whatever the sentence says is made shorter itself, and the sentence keeps its room', async () => {
  // Every answer of this page has a box of its own, as high as ninety letters: a longer line loses its last words there, and the sentence stands above them.
  const stack = (c) => { if (c.points.length > 3) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 3}}}; const words = [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)]; return {words, drawn: words.map((text, i) => line(i ? cutAt(text, 90) : text, 100 + i * 200))}; };
  const {limits: {'proof-screen:web': found}} = await measureCards(wallOf({'proof-screen:web': stack}), 'documentary', ['proof-screen:web']);
  assert.ok(found.headline > 130, JSON.stringify(found)); assert.ok(found.line > 70 && found.line <= 90, JSON.stringify(found));
});

test('the sentence of a page gets shorter only as far as that makes room for the lines: what is too long beside any sentence gives way itself', async () => {
  // Eleven rows of twenty letters: three lines of three rows leave no room for a sentence as long as most, and shorter ones leave room for a longer one.
  const page = (c) => { if (c.points.length > 3) return {why: {kind: 'need', need: {ask: 'fewer-points', max: 3}}}; let left = 11; const words = [c.headline, ...c.points.map((p) => p.detail ? `${p.label}: ${p.detail}` : p.label)]; return {words, drawn: words.flatMap((text, i) => (left -= Math.ceil(text.length / 20)) < 0 ? [] : [line(text, 100 + i * 200)])}; };
  const {limits: {'proof-screen:web': found}} = await measureCards(wallOf({'proof-screen:web': page}), 'documentary', ['proof-screen:web']);
  assert.ok(found.headline > 50 && found.line > 36 && found.line < 60, JSON.stringify(found));
});

test('the check works on an edit as the studio writes a new one: the style\'s own font and caption, on the words of a neutral recording', () => {
  const project = {...styleEdit('liquid-glass', {fps: 30}), fontFamily: 'Cairo', captions: {status: 'draft', words: [], grouping: 'clauses', presentation: 'minimal', skin: 'karaoke'}, brand: {ground: '#101820', accent: '#1E6470', ink: '#FFFFFF', onAccent: '#FFFFFF'}};
  for (const style of STYLES) {
    const edit = checkEdit(project, style, {seconds: 3});
    // Without a font of its own a long caption stops the picture altogether, and no new project is without one.
    assert.equal(edit.fontFamily, defaultFontFor(style)); assert.equal(edit.captions.presentation, defaultCaptionsFor(style)); assert.equal(edit.captions.grouping, clauseCaptionsDefault(style) ? 'clauses' : 'compact');
    assert.equal(edit.captions.skin, undefined); assert.equal(edit.brand, undefined); assert.equal(edit.scenes.length, 2);
  }
  assert.equal(checkEdit(project, 'kinetic-paper', {seconds: 3, font: 'Alexandria'}).fontFamily, 'Alexandria');
});

test('a card whose picture is not the picture of the video is found, and so is a page that still gives the film a style', () => {
  assert.deepEqual(apartInPicture(0.05), []); assert.deepEqual(apartInPicture(0.12), []); assert.deepEqual(apartInPicture(0.31), [{kind: 'picture', by: 31, text: []}]);
  assert.deepEqual(leaning([]), []);
  const given = (place, tag, name) => ({place, tag, name, here: '14px', bare: '16px'});
  assert.deepEqual(leaning([given('card', 'div', 'font-size'), given('card', 'span', 'font-size'), given('preview', 'div', 'color')]), [
    {kind: 'page', by: 2, text: ['card: div font-size is 14px, not 16px']}, {kind: 'page', by: 1, text: ['preview: div color is 14px, not 16px']}]);
});

test('the file of limits says one card a line, styles and cards in their own order, fields in one order', () => {
  const text = limitsFile({'kinetic-paper': {process: {points: 3, line: 30, headline: 40}}, 'section-deck': {statement: {keyword: 12, headline: 60}, intro: {headline: 64}}});
  assert.equal(text, '{\n  "section-deck": {\n    "intro": {"headline": 64},\n    "statement": {"headline": 60, "keyword": 12}\n  },\n  "kinetic-paper": {\n    "process": {"headline": 40, "line": 30, "points": 3}\n  }\n}\n');
  assert.deepEqual(JSON.parse(limitsFile(limits)), limits, 'nothing is lost');
});

test('every shape a style can draw is measured, or held back with a reason', () => {
  const needed = new Set();
  for (const style of STYLES) {
    const project = styleEdit(style, {fps: 30}), places = [{}, {scene: 'process-2', ending: 'comment'}, {scene: 'process-2', ending: 'follow'}, {captions: false}];
    const offers = new Map(places.flatMap(({scene = 'process', ...options}) => offersFor({edit: checkEdit(project, style, {seconds: 3, ...options}), target: {kind: 'scene', id: scene}}, DRAWN[style] ?? new Set(), {unmeasured: true})).map((offer) => [offer.card.key, offer.section]));
    for (const [key, section] of offers) {
      const held = heldBack(style, key, section), limit = limits[style]?.[key]; if (held) needed.add(held);
      assert.ok(Boolean(held) !== Boolean(limit), `${style} ${key}: ${held && limit ? 'measured and held back' : 'neither measured nor held back'}`);
      if (limit) { assert.ok(Object.keys(limit).length, `${style} ${key} has no number`); const {lines} = CARDS.find((item) => item.key === key); assert.ok(lines ? 'line' in limit && !('label' in limit) && !('detail' in limit) : !('line' in limit), `${style} ${key} is measured by the way it writes a point`); for (const field of ['headline', 'keyword', 'label', 'line', 'points']) assert.notEqual(limit[field], 0, `${style} ${key} never draws its ${field}`); }
    }
    for (const key of Object.keys(limits[style] ?? {})) assert.ok(offers.has(key), `${style} does not draw ${key}`);
  }
  assert.deepEqual(HELD_BACK.filter((line) => !needed.has(line)), [], 'a line nobody needs is taken out');
});

test('some cards measured again replace their own lines and no others, also where one has no number any more', () => {
  const old = {process: {headline: 30}, statement: {headline: 60}, proof: {headline: 20}};
  assert.deepEqual(renewed(old, {process: {headline: 40}}, ['process', 'proof']), {statement: {headline: 60}, process: {headline: 40}});
  assert.deepEqual(renewed(old, {process: {headline: 40}}, null), {process: {headline: 40}}, 'a whole style is written anew');
});

test('the command says what it needs, and names what it knows, before a browser opens', () => {
  const run = (...args) => { const {status, stderr} = spawnSync(process.execPath, [path.join(import.meta.dirname, '../scripts/library-check.mjs'), ...args], {encoding: 'utf8', timeout: 60000}); return {status, says: stderr.replace(/\(node:.*|\(Use `node.*/g, '').trim()}; };
  const missing = run(); assert.equal(missing.status, 1); assert.match(missing.says, /^Usage: node scripts\/library-check\.mjs --project /);
  assert.match(run('--project', 'Projects/none/edit.json', '--font', 'Cairo', '--limits').says, /^Usage: /, 'the numbers belong to the style\'s own font');
  assert.equal(run('--project', 'Projects/none/edit.json').says, '--project: there is no Projects/none/edit.json');
  for (const [name, wrong, known] of [['styles', 'nothing', 'section-deck'], ['cards', 'nothing', 'figures:ring'], ['font', 'Comic', 'Alexandria'], ['browsers', '9', '1, 2, 3']]) {
    const {status, says} = run('--project', 'Projects/none/edit.json', `--${name}`, wrong); assert.equal(status, 1); assert.match(says, new RegExp(`^--${name}: ${wrong}\\. Known: .*${known}`));
  }
});

/** Black letters on white, as a picture shows them; without a picture nobody knows. */
const pictured = (items, picture) => items.map((item) => ({...item, color: [0, 0, 0, 1], ...(picture ? {strips: [[...Array(30 * 3).fill(0), ...Array(70 * 3).fill(255)]]} : {})}));
/** Stands in for the whole editor. `cards` says what each card draws for these words, `notes` keeps what was asked. */
function tabOf(cards, notes = {}) {
  Object.assign(notes, {clicked: [], written: [], corners: [], bare: 0, shown: []}); let words, only, last;
  const seen = (key, picture) => { const card = cards[key](words); return {...card, ...(card.drawn ? {drawn: pictured(card.drawn, picture)} : {})}; };
  const answers = {
    write: (text, choice, list) => { words = parseContent(text, choice); only = list ? Object.keys(list) : null; if (list) notes.corners.push([only.join(), words]); else notes.written.push(text); },
    cards: (picture) => { if (!picture) notes.bare += 1; return Object.keys(cards).filter((key) => !only || only.includes(key)).map((key) => ({key, ...seen(key, picture)})); },
    click: (key) => { notes.clicked.push(last = key); const {drawn} = seen(key); return {ms: 1, same: true, drawn: cards[key].after?.(drawn, words) ?? drawn}; }, video: (picture) => (cards[last].video ?? ((items) => items))(seen(last, picture).drawn),
    back: () => true, errors: () => [], gl: () => ({cards: 0, lost: 0}), page: () => [], windows: () => ({card: 'card', preview: 'video'}), differ: () => 0,
  };
  return {manifest: styleEdit('documentary', {fps: 30, tail: 300}), show: async (style, options) => { notes.shown.push(options); }, picture: async () => 'picture', ask: async (name, ...args) => answers[name]?.(...args)};
}

test('every card is used: one the fourteen sentences do not fit gets a text it can hold, and one that nothing fits is a fault', async () => {
  const cards = {
    statement: (c) => ({drawn: [line(c.headline, 100)], words: [c.headline]}),
    'ticket-offer': (c) => c.points.length === 1 || c.headline.length > 70 ? {drawn: [line(c.headline, 100), line('العرض', 200), line(c.points[0].label, 300)], words: [c.headline, c.points[0].label]} : {why: {kind: 'need', need: {ask: 'fewer-points', max: 1}}},
    outcome: () => ({why: {kind: 'need', need: {ask: 'shorter-point', max: 3}}}),
  }, notes = {};
  const {faults, clicks, judged} = await checkStyle(tabOf(cards, notes), 'documentary', Object.keys(cards));
  assert.deepEqual(notes.clicked, ['statement', 'ticket-offer', ...Array(3).fill('statement'), ...Array(3).fill('ticket-offer')], 'once with a sentence, and with the fullest text in each kind of letters'); assert.deepEqual(clicks.map(({card}) => card), notes.clicked); assert.ok(judged.some(({card}) => card === 'ticket-offer'), 'and its words are judged');
  assert.deepEqual(faults.map(({card, kind}) => [card, kind]), [['outcome', 'never used']]);
  assert.deepEqual(notes.written.slice(0, 12).sort(), Object.values(TEXTS).sort());
  assert.deepEqual(notes.written.slice(12, 14), Object.values(NAMED));
  await checkStyle(tabOf({statement: cards.statement}, notes), 'documentary', ['statement']); assert.equal(notes.written.length, 14, 'no text more where these reach every card');
});

test('a run in another font sets aside what only another font needs, and one in the style\'s own does not', async () => {
  const statement = (c) => ({drawn: [line(c.headline, 100), line(c.keyword, 100)], words: []}), kindsIn = async (font) => [...new Set((await checkStyle(tabOf({statement}), 'documentary', ['statement'], {font})).faults.map(({kind}) => kind))];
  assert.deepEqual([await kindsIn(undefined), await kindsIn('Alexandria')], [['over'], []]);
});

test('the colours of every word are asked in the picture: with each sentence on the wall, and in the video after a click', async () => {
  const white = (item) => ({...item, color: [250, 250, 250, 1], strips: [Array(300).fill(255)]}), statement = (c) => ({drawn: [line(c.headline, 100)], words: [c.headline]}), notes = {};
  assert.deepEqual((await checkStyle(tabOf({statement}, notes), 'documentary', ['statement'])).faults, []); assert.equal(notes.bare, 0, 'no wall is judged without its picture');
  const short = Object.assign((c) => ({...statement(c)}), {video: (items) => items.map(white)}), {faults} = await checkStyle(tabOf({statement: short}), 'documentary', ['statement']);
  assert.deepEqual(faults.map(({kind, sentence}) => [kind, sentence]), ['steps-m', 'fullest wide', 'fullest ordinary', 'fullest english'].map((sentence) => ['unread', sentence]), 'the card is fine and the video is not');
  const lost = Object.assign((c) => statement(c), {video: (items) => items.map(({strips, ...item}) => item)}); assert.deepEqual((await checkStyle(tabOf({statement: lost}), 'documentary', ['statement'])).faults.map(({kind}) => kind), Array(4).fill('unmeasured'));
});

test('every card is drawn with its fullest text as well, in three kinds of letters, and used with it', async () => {
  const {headline: most, keyword} = limits.documentary.statement, notes = {}, draw = (upTo) => (c) => ({drawn: [line(c.headline, 100, {cut: c.headline.length > upTo ? 30 : 0})], words: [c.headline, c.keyword]});
  const longest = Math.max(...Object.values(TEXTS).map((text) => parseContent(text).headline.length)); assert.ok(longest < most - 20, 'none of the twelve is that long');
  assert.deepEqual((await checkStyle(tabOf({statement: draw(most)}, notes), 'documentary', ['statement'])).faults, []);
  assert.equal(notes.corners.length, 3); for (const [key, c] of notes.corners) { assert.equal(key, 'statement'); assert.ok(c.headline.length > most - 12 && c.headline.length <= most, c.headline); assert.ok(c.keyword.length > keyword - 14 && c.keyword.length <= keyword, c.keyword); }
  const {faults} = await checkStyle(tabOf({statement: draw(most - 14)}), 'documentary', ['statement']); assert.deepEqual([...new Set(faults.map(({kind, sentence}) => `${kind} ${sentence}`))], ['cut fullest wide', 'cut fullest ordinary', 'cut fullest english']);
  // The card shows no caption. The video does, and only there can the last line of a long text reach it.
  const long = Object.assign((c) => draw(most)(c), {after: (items, c) => c.headline.length > most - 12 ? [...items, {...line('كلام الفيديو', 100), caption: true}] : items}), {faults: covered, clicks} = await checkStyle(tabOf({statement: long}), 'documentary', ['statement']);
  assert.deepEqual([...new Set(covered.map(({kind, sentence}) => `${kind} ${sentence}`))], ['caption fullest wide', 'caption fullest ordinary', 'caption fullest english']);
  assert.deepEqual(clicks.map(({sentence}) => sentence), ['steps-m', 'fullest wide', 'fullest ordinary', 'fullest english']);
});

test('the ending that shows the account is checked with the longest name an account can have, too', async () => {
  let name; const follow = () => ({drawn: [line(name, 100)], words: [name]}), notes = {}, tab = tabOf({follow}, notes), sheets = [], {show} = tab;
  const {faults, judged} = await checkStyle({...tab, show: async (style, options) => { name = options.handle ?? '@example.creator'; return show(style, options); }}, 'documentary', ['follow'], {sheet: async (sheet) => sheets.push(sheet)});
  assert.deepEqual(faults, []); assert.deepEqual(notes.shown.map(({ending, seconds, handle}) => [ending, seconds, handle?.length]), [['follow', undefined, undefined], ['follow', 12, undefined], ['follow', undefined, 31], ['follow', 12, 31]], 'the sign and thirty letters; and long scenes for the full texts, so a word has the time it asks for');
  assert.equal(notes.corners.length, 34); assert.ok(notes.corners.every(([keys]) => keys === 'follow'), 'the rest of the wall was drawn in its own place and is not drawn again here');
  assert.equal(notes.clicked.length, 7); assert.equal(judged.length, 41, 'fourteen sentences and three full ones with each name, and the video after each click'); assert.equal(new Set(sheets).size, sheets.length, 'each wall keeps its own picture');
  assert.equal(checkEdit(styleEdit('documentary', {fps: 30}), 'documentary', {seconds: 3, ending: 'follow', handle: notes.shown[2].handle}).creator.handle, notes.shown[2].handle);
  // What the card must show beside the typed words: his account here, the word he asks for on the other ending.
  const {faults: without} = await checkStyle(tabOf({follow: (c) => ({drawn: [line(c.headline, 100)], words: [c.headline, '@example.creator']})}), 'documentary', ['follow']);
  assert.ok(without.some(({kind, text}) => kind === 'lost' && text[0] === '@example.creator'));
});

test('a layer that is drawn a moment after the words is waited for; a difference counts when it stays', async () => {
  const editor = (answers) => { const asked = []; return {asked, ask: async (name) => { asked.push(name); return name === 'differ' ? answers.length > 1 ? answers.shift() : answers[0] : {card: 'card', preview: 'video'}; }, picture: async (of) => `${of} ${asked.length}`}; };
  const late = editor([0.47, 0.47, 0.01]), got = await sideBySide(late, 'process', 1); assert.equal(got.off, 0.01); assert.equal(late.asked.filter((name) => name === 'differ').length, 3);
  assert.ok(got.pictures[1].startsWith('video')); assert.equal(late.asked.at(-1), 'bare', 'the words of the cards come back');
  assert.equal((await sideBySide(editor([0.47]), 'process', 1)).off, 0.47);
  // The wall can still move when the first picture is taken: every turn asks where the card stands now.
  let asked = 0; const moving = {ask: async (name, card) => name === 'windows' ? {card: asked += 1, preview: 'video'} : name === 'differ' ? card === 'picture 1' ? 0.57 : 0.01 : null, picture: async (of) => `picture ${of}`};
  assert.equal((await sideBySide(moving, 'process', 1)).off, 0.01); assert.equal(asked, 2);
});

test('a picture the browser could not take is asked for once more', async () => {
  let asked = 0; assert.equal(await twice(async () => { asked += 1; if (asked === 1) throw new Error('busy'); return 'picture'; }, 0), 'picture'); assert.equal(asked, 2);
  await assert.rejects(twice(async () => { throw new Error('gone'); }, 0), /gone/);
});
