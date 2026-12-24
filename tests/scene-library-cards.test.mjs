import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS, GROUPS, LEFT_OUT, cardOf} from '../engine/src/review-editor/library/cards.ts';
import {parseContent, sceneText} from '../engine/src/review-editor/library/content.ts';
import {PLACEHOLDERS, placeholderFields} from '../engine/src/review-editor/library/placeholders.ts';
import {formFamilies} from '../engine/src/review-editor/panels/form-schema.ts';
import {dialectIn} from './helpers/dialect.mjs';

const facts = (over = {}) => ({style: 'section-deck', cta: 'خطة', handle: '@example.creator', name: 'اسم صانع المحتوى', section: 2,
  at: (seconds) => Math.round(seconds * 30), spread: (count, first, last) => Array.from({length: count}, (_, i) => Math.round((first + (count > 1 ? (last - first) * i / (count - 1) : 0)) * 30)), ...over});
const card = (key) => CARDS.find((item) => item.key === key);
const ask = (key, text, over) => card(key).need?.(parseContent(text), facts(over)) ?? null;
const STEPS = 'رتّب يومك في ثلاث خطوات\nاكتب: كل المهام\nاختر: أهم ثلاث\nابدأ: بالأصعب';

test('44 cards with unique keys and names in neutral Arabic; every fixed word is listed once', () => {
  assert.equal(CARDS.length, 44);
  assert.equal(new Set(CARDS.map((item) => item.key)).size, 44);
  for (const item of CARDS) {
    assert.match(item.name, /\p{Script=Arabic}/u); assert.deepEqual(dialectIn([item.name, ...(item.fixed ?? [])].join(' ')), [], item.key);
    assert.ok(GROUPS.some(([group]) => group === item.group), item.key);
    assert.ok(item.key === item.family || item.key === `${item.family}:${Object.values(item.shape)[0]}`, item.key);
  }
});

test('every scene family has a card or a written reason for having none', () => {
  for (const family of [...formFamilies(), 'project-scene']) {
    const carded = CARDS.some((item) => item.family === family);
    assert.ok(carded !== Object.hasOwn(LEFT_OUT, family), `${family}: ${carded ? 'has a card and a reason' : 'has neither a card nor a reason'}`);
  }
  for (const key of ['chat-thread:typing', 'proof-screen:dashboard', 'arabic-type:decrypt', 'arabic-type:video-in-letters']) assert.ok(LEFT_OUT[key], key);
});

test('a number card is never usable without a typed number, and never with one it cannot draw whole', () => {
  for (const key of ['figures:ring', 'figures:counter', 'figures:slot', 'count', 'proof', 'data-story']) assert.deepEqual(ask(key, 'جملة بلا أرقام'), {ask: 'number'}, key);
  assert.deepEqual(ask('figures:ring', 'كل يوم 3 ساعات'), {ask: 'share'});
  assert.equal(ask('figures:ring', 'نجح 7 من 10'), null);
  assert.deepEqual(ask('count', 'أسرع 3.5 مرة'), {ask: 'whole-number', max: 999999});
  assert.deepEqual(ask('proof', 'وصلنا 2,000,000 متابع'), {ask: 'whole-number', max: 999999});
  assert.equal(ask('figures:counter', 'أسرع 3.5 مرة'), null);
});

test('two values are compared only as exactly two points in one unit', () => {
  for (const key of ['figures:bars', 'meter-receipt', 'claim-proof']) {
    assert.deepEqual(ask(key, 'قارن الوقت\nقبل: 180 دقيقة\nبعد: 3 ساعات'), {ask: 'one-unit'}, key);
    assert.deepEqual(ask(key, 'قارن الوقت\nقبل: كثير\nبعد: 10 دقائق'), {ask: 'two-numbers'}, key);
    assert.deepEqual(ask(key, 'قارن الوقت\nأ: 1 يوم\nب: 2 يوم\nج: 3 أيام'), {ask: 'two-points'}, key);
    assert.equal(ask(key, 'قارن الوقت\nقبل: 180 دقيقة\nبعد: 10 دقائق'), null, key);
  }
  assert.deepEqual(ask('comparison', STEPS), {ask: 'two-points'});
  assert.deepEqual(ask('verdict', 'هل تستحق؟\nالسهولة: 8\nالسعر: 6 من 10'), {ask: 'scores'});
  assert.equal(ask('verdict', 'هل تستحق؟\nالسهولة: 8 من 10\nالسعر: 6 من 10'), null);
});

test('a share keeps its whole wherever its number is drawn', () => {
  const of = (key, text) => card(key).fill({}, parseContent(text), facts());
  for (const key of ['figures:counter', 'figures:slot', 'count', 'data-story']) assert.equal(of(key, 'نجح 7 من 10').unit, 'من 10', key);
  assert.equal(of('count', 'كسبت 5 من 10 ساعات').unit, 'من 10 ساعات');
  const ring = of('figures:ring', 'نجح 7 من 10'); assert.deepEqual([ring.value, ring.max, ring.unit], [7, 10, undefined]);
  for (const [text, value] of [['نجح 7 من 10', '7 من 10'], ['كسبت 5 من 10 ساعات', '5 من 10 ساعات'], ['وفّرت 3 ساعات', '3 ساعات'], ['كسبت $500', '$500'], ['خصم ٥٠٪', '٥٠٪'], ['وزنه 2 ونص كيلو', '2 ونص كيلو'], ['نمت 3 ساعات ونصف', '3 ساعات ونصف'], ['خصم 20 في المية', '20 في المية']]) assert.equal(of('ticket-offer', text).ticket.value, value);
});

test('two scores of one whole are drawn on that whole, and two wholes are never put side by side', () => {
  const text = 'قارن\nالأول: 8 من 10\nالثاني: 3 من 10', of = (key, words = text) => card(key).fill({}, parseContent(words), facts());
  for (const key of ['figures:bars', 'meter-receipt', 'claim-proof']) {
    assert.equal(ask(key, text), null, key); assert.equal(of(key).unit, 'من 10', key);
    assert.deepEqual(ask(key, 'قارن\nالأول: 3 من 5\nالثاني: 8 من 10'), {ask: 'one-whole'}, key);
    assert.deepEqual(ask(key, 'قارن\nالأول: 3 من 5\nالثاني: 8'), {ask: 'one-whole'}, key);
    assert.equal(ask(key, 'قارن\nقبل: 40%\nبعد: 150%'), null, key);
  }
  assert.equal(of('figures:bars').max, 10); assert.equal(of('meter-receipt').maximum, 10);
  assert.equal(of('figures:bars', 'قارن\nقبل: 40%\nبعد: 80%').max, 100); assert.equal(of('figures:bars', 'قارن\nقبل: 40%\nبعد: 150%').max, undefined);
});

test('two amounts that Arabic counts in two forms share the plain word', () => {
  const unit = (key, text) => card(key).fill({}, parseContent(text), facts()).unit;
  for (const key of ['figures:bars', 'meter-receipt', 'claim-proof']) {
    assert.equal(unit(key, 'قارن\nقبل: 5 آلاف جنيه\nبعد: 20 ألف جنيه'), 'ألف جنيه', key);
    assert.equal(unit(key, 'قارن\nقبل: 10 دقائق\nبعد: 180 دقيقة'), 'دقيقة', key);
    assert.equal(unit(key, 'قارن\nقبل: 5 ساعات\nبعد: 3 ساعات'), 'ساعات', key);
  }
});

test('a number the drawing cannot hold says which numbers it holds', () => {
  assert.deepEqual(ask('meter-receipt', 'قارن\nقبل: 2,000,000\nبعد: 10'), {ask: 'smaller-number', max: 999999});
  assert.deepEqual(ask('claim-proof', 'قارن\nقبل: 3.1234\nبعد: 10'), {ask: 'fewer-decimals', max: 2});
  assert.deepEqual(ask('figures:counter', '9'.repeat(12)), {ask: 'smaller-number', max: 999999999});
  assert.deepEqual(ask('figures:ring', 'نجح 7 من 2000000000'), {ask: 'smaller-number', max: 999999999});
  assert.deepEqual(ask('data-story', 'أسرع 3.1234 مرة'), {ask: 'fewer-decimals', max: 2});
});

test('the words a card drew are read back as they were typed, and draw the same card again', () => {
  const texts = [STEPS, 'رتّب وقت العمل\nقبل: 180 دقيقة\nبعد: 10 دقائق', 'قارن\nقبل: 100\nبعد: 80', 'قارن\nالأول: 8 من 10\nالثاني: 3 من 10', 'وفّرت 3 ساعات', 'نجح 7 من 10', 'وفّرت 90%', 'كسبت $500', 'وصلت 10K متابع', 'رتّب يومك اليوم', 'عرض اليوم 50%\nالمدة: أسبوع'];
  // These draw every line. The others draw the sentence, the picked word or the labels, and give back what they drew.
  const whole = new Set(['process', 'checklist:blueprint', 'checklist:missing', 'chat-thread:bubbles', 'chat-thread:notifications', 'proof-screen:web', 'proof-screen:chat', 'comparison', 'token-lens', 'ticket-offer', 'comment-stack', 'message-board', 'verdict', 'route-stops', 'outcome']);
  for (const item of CARDS) for (const text of texts) {
    const c = parseContent(text), x = facts();
    if (item.need?.(c, x)) continue;
    const data = item.fill({}, c, x), back = sceneText({family: item.family, data}), again = parseContent(back);
    if (whole.has(item.key)) assert.equal(back, text, item.key);
    for (const word of back.split(/[\s:]+/)) assert.ok(text.includes(word), `${item.key} read «${word}» from «${text}»`);
    if (whole.has(item.key) || item.group === 'numbers' || item.group === 'compare') { assert.equal(item.need?.(again, x) ?? null, null, item.key); assert.deepEqual(item.fill({}, again, x), data, item.key); }
  }
});

test('lists draw three points: a missing one is a placeholder, a fourth makes the card wait', () => {
  for (const key of ['process', 'checklist:blueprint', 'checklist:missing']) {
    assert.deepEqual(ask(key, 'جملة\nنقطة'), {ask: 'points', min: 2}, key);
    assert.equal(ask(key, STEPS), null, key);
    assert.deepEqual(ask(key, `${STEPS}\nراجع: في المساء`), {ask: 'fewer-points', max: 3}, key);
  }
  const data = card('process').fill({}, parseContent('جملة\nأولى: شرح\nثانية: شرح'), facts());
  assert.deepEqual(placeholderFields(data), ['steps.2.title', 'steps.2.detail']);
});

test('a card shows what the creator typed, its fixed words and the placeholders, and nothing else', () => {
  const texts = [STEPS, 'قارن الوقت\nقبل: 180 دقيقة\nبعد: 10 دقائق', 'وفّرت 3 ساعات', 'نجح 7 من 10', 'هل تستحق؟\nالسهولة: 8 من 10\nالسعر: 6 من 10', 'رتّب يومك اليوم', 'رتّب يومك\nالأولى: كل المهام\nالثانية'];
  const choice = /^(them|me|web|chat|focus|heading|text|bubbles|notifications|blueprint|missing|ring|counter|slot|bars|metric|lead|hero|cut|circle|above|left|right|girih|sunburst|p\d|\d\d|ar|rise|[a-z]+-[a-z-]+|unblur)$/;
  for (const item of CARDS) {
    let drawn = 0;
    for (const text of texts) {
      const c = parseContent(text), x = facts();
      if (item.need?.(c, x)) continue;
      drawn++;
      const words = new Set([...text.split(/[\s:]+/), x.cta, x.handle, ...wordsIn(x.name)].flatMap((word) => [word, word.replace(/[^\p{L}\p{M}\p{N}]/gu, '')]));
      for (const value of strings(item.fill({}, c, x))) {
        if (PLACEHOLDERS.has(value) || item.fixed?.includes(value) || choice.test(value)) continue;
        for (const word of value.split(/[\s:·]+/).filter(Boolean)) assert.ok(words.has(word) || words.has(word.replace(/[^\p{L}\p{M}\p{N}]/gu, '')), `${item.key}: «${word}» was not typed (in «${value}»)`);
      }
    }
    assert.ok(drawn, `${item.key} was never drawn by the sample sentences`);
  }
  function strings(value) { return typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []; }
  function wordsIn(value) { return value.split(' '); }
});

test('the sentence stays whole on every card, in a field the film draws', () => {
  const texts = [STEPS, 'وفّرت 170 دقيقة كل يوم', 'وفّرت 3 ساعات', 'نجح 7 من 10', 'وفّرت 90%', 'قارن الوقت الآن\nقبل: 180 دقيقة\nبعد: 10 دقائق', 'هل تستحق التجربة؟\nالسهولة: 8 من 10\nالسعر: 6 من 10', 'رتّب يومك اليوم'];
  // Two kinds of card draw the picked word alone. A film never draws `caption`: the words under the picture are the video's own.
  for (const item of CARDS) if (item.family !== 'arabic-type' && item.key !== 'glide-chapter') {
    let seen = 0;
    for (const text of texts) {
      const c = parseContent(text), x = facts();
      if (item.need?.(c, x)) continue;
      const {caption, ...data} = item.fill({}, c, x), drawn = JSON.stringify(data); seen++;
      // «7 من 10» may be drawn as a part of its whole, without the word between.
      for (const word of c.headline.split(' ')) assert.ok(drawn.includes(word.replace(/^(\d+)%$/, '$1')) || (data.max && c.number.raw.includes(word)), `${item.key} leaves «${word}» out of «${c.headline}»`);
    }
    assert.ok(seen, `${item.key} was drawn`);
  }
});

test('a card that writes a point on one line says so, because its room is counted by the whole line', () => {
  const whole = 'اكتب المهام: في ورقة واحدة', texts = [`رتّب يومك اليوم\n${whole}\nابدأ: بالأصعب\nراجع: مساءً`, `رتّب يومك اليوم\n${whole}\nابدأ: بالأصعب`];
  for (const item of CARDS) {
    const drawn = texts.map((text) => parseContent(text)).filter((c) => !item.need?.(c, facts())).map((c) => JSON.stringify(item.fill({}, c, facts())));
    if (drawn.length) assert.equal(drawn.every((data) => data.includes(whole)), item.lines === true, item.key);
    else assert.ok(!item.lines, item.key);
  }
});

test('a source line is never filled with one of the creator\'s points', () => {
  const c = parseContent('وفّرت 3 ساعات\nقبل: 5 ساعات\nبعد: 2 ساعات');
  assert.ok(PLACEHOLDERS.has(card('intro').fill({}, c, facts({style: 'calligraphic-receipts'})).subtitle));
  for (const [key, field] of [['proof', 'source'], ['meter-receipt', 'source'], ['data-story', 'sourceNote'], ['claim-proof', 'note']]) assert.ok(PLACEHOLDERS.has(card(key).fill({}, c, facts())[field]), key);
});

test('a comment without a name asks who wrote it', () => {
  const data = card('comment-stack').fill({}, parseContent('أسئلتكم\nسارة: كيف أبدأ؟\nما الفرق؟'), facts());
  assert.deepEqual(data.comments.map((item) => PLACEHOLDERS.has(item.author) ? 'asks' : item.author), ['سارة', 'asks']);
});

test('the writing moves take the picked word, and wait when it cannot be drawn', () => {
  assert.equal(card('arabic-type:kashida-stretch').fill({}, parseContent('ابدأ من التصميم الجميل'), facts()).text.includes(' '), false);
  assert.deepEqual(ask('arabic-type:kashida-stretch', 'جرّب Claude'), {ask: 'arabic-word'});
  // The pen and the letters come from the right, as Arabic is written: an English word would be written from its end.
  for (const move of ['pen-write', 'letters-snap']) assert.deepEqual([['ابدأ بالأهم'], ['جرّب الآن 7 مهام', '7 مهام'], ['Claude Code أسرع', 'Claude Code'], ['جرّب Claude اليوم', 'جرّب Claude']].map(([text, keyword]) => card(`arabic-type:${move}`).need?.(parseContent(text, {keyword}), facts()) ?? null), [null, null, {ask: 'arabic-word'}, {ask: 'arabic-word'}], move);
  assert.equal(card('arabic-type:unblur').need?.(parseContent('Claude Code أسرع', {keyword: 'Claude Code'}), facts()) ?? null, null);
  assert.deepEqual(ask('arabic-type:word-melt', 'ابدأ'), {ask: 'two-words'});
  const melt = card('arabic-type:word-melt').fill({}, parseContent('الفوضى تصبح نظامًا'), facts());
  assert.deepEqual([melt.text, melt.to], ['الفوضى', 'نظامًا']);
});

test('the shape of a scene in the video names its card, and other shapes name none', () => {
  assert.equal(cardOf({family: 'figures', data: {variant: 'ring'}}).key, 'figures:ring');
  assert.equal(cardOf({family: 'checklist', data: {variant: 'missing'}}).key, 'checklist:missing');
  assert.equal(cardOf({family: 'arabic-type', data: {move: 'decrypt'}}), null);
  assert.equal(cardOf({family: 'intro', data: {}}).key, 'intro');
  assert.equal(cardOf({family: 'one-shot', data: {}}), null);
});

test('the heading of the message board stays the sentence while a card is in focus, so no words stand on the screen twice', () => {
  const data = card('message-board').fill({}, parseContent(STEPS), facts());
  for (const key of ['initialTitle', 'boardTitle', 'focusTitle', 'closingTitle']) assert.equal(data[key], 'رتّب يومك في ثلاث خطوات', key);
  assert.equal(data.items[data.focusIndex].label, 'ابدأ');
});
