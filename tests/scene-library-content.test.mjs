import test from 'node:test';
import assert from 'node:assert/strict';
import {numbersIn, parseContent, rangeOf, sameUnit, tapWord, unclearIn} from '../engine/src/review-editor/library/content.ts';
import {sceneText, spokenText} from '../engine/src/review-editor/library/content.ts';
import {formFamilies, fieldsForFamily} from '../engine/src/review-editor/panels/form-schema.ts';
import {TEMPLATE_DATA} from '../engine/src/review-editor/ops/demo.ts';
import {ARABIC_SCENES} from './fixtures/arabic-scenes.mjs';
import {ASK} from '../engine/src/review-editor/library/placeholders.ts';
import {reviewManifest} from './helpers/review-manifest.mjs';

const number = (text, choice) => { const n = parseContent(text, choice).number; return n && [n.value, n.unit, n.max]; };

test('the first line is the sentence and each further line is a point split at its first colon', () => {
  const c = parseContent('  رتّب يومك في ثلاث خطوات \n\nالكتابة: اكتب المهام\nالوقت: من 10:30 إلى 11\nراجع\n');
  assert.equal(c.headline, 'رتّب يومك في ثلاث خطوات');
  assert.deepEqual(c.points.map(({label, detail}) => [label, detail]), [['الكتابة', 'اكتب المهام'], ['الوقت', 'من 10:30 إلى 11'], ['راجع', '']]);
  assert.deepEqual(parseContent('الساعة 10:30').points, []);
  assert.deepEqual(parseContent(''), {headline: '', keyword: '', points: [], number: null});
});

test('a number is read from the text in Arabic and Latin digits, with the percent sign on either side', () => {
  assert.deepEqual(number('وفّرت 10% من الوقت'), [10, '%', 100]);
  assert.deepEqual(number('وفّرت %10 من الوقت'), [10, '%', 100]);
  assert.deepEqual(number('وفّرت ١٠٪ من الوقت'), [10, '%', 100]);
  assert.deepEqual(number('زادت 150% هذا الشهر'), [150, '%', null], 'a ring cannot draw more than its whole');
  assert.deepEqual(number('نجح 7 من 10'), [7, '', 10]);
  assert.deepEqual(number('كسبت 5 من 10 ساعات'), [5, 'ساعات', 10]);
  assert.deepEqual(number('وصلنا 12,500 متابع'), [12500, 'متابع', null]);
  assert.deepEqual(number('وصلنا ١٢٬٥٠٠ متابع'), [12500, 'متابع', null]);
  assert.deepEqual(number('أسرع 3.5 مرة'), [3.5, 'مرة', null]);
  assert.deepEqual(number('شربت 0,5 لتر'), [0.5, 'لتر', null]);
  assert.deepEqual(number('وصلنا 10K متابع'), [10000, 'متابع', null]);
  assert.deepEqual(number('وصلنا 50 ألف متابع'), [50, 'ألف متابع', null]);
  assert.deepEqual(number('كل يوم 3 ساعات مونتاج'), [3, 'ساعات', null]);
  for (const text of ['كسبت 500$', 'كسبت $500']) assert.deepEqual(number(text), [500, '$', null], text);
});

test('digits that are not an amount are never drawn as one', () => {
  for (const text of ['جرّب GPT5 الآن', 'جرّب GPT-5 الآن', 'الساعة 10:30', 'من 3-5 دقائق', 'من 3 - 5 دقائق', 'الإصدار 1.2.3', 'انخفض -20 درجة', 'بلا أرقام', 'المركز #1', 'يوم 15 مارس', 'رقمي 01001234567']) assert.deepEqual(numbersIn(text), [], text);
});

test('a number that reads two ways is not read at all', () => {
  // To one reader 1.500 is fifteen hundred, to another one and a half; and digits typed with spaces are one number or two.
  for (const text of ['السعر 1.500 جنيه', 'وصلنا 3.000.000 مشاهدة', 'وصلنا 1 000 000 مشاهدة', 'السعر ١٫٥٠٠ جنيه']) assert.deepEqual(numbersIn(text), [], text);
  assert.deepEqual(parseContent('السعر\nقبل: 1.500 جنيه\nبعد: 900 جنيه').points.map((p) => p.number?.value ?? null), [null, 900]);
  // The creator is told how to write it instead of being told that a number is missing.
  assert.deepEqual(['السعر 1.500 جنيه', 'السعر ١٫٥٠٠ جنيه', 'وصلنا 3.000.000 مشاهدة', 'وصلنا 1 000 000 مشاهدة'].map((text) => unclearIn(text)), [[{raw: '1.500', as: ['1500', '1.5']}], [{raw: '١٫٥٠٠', as: ['1500', '1.5']}], [{raw: '3.000.000', as: ['3000000']}], [{raw: '1 000 000', as: ['1000000']}]]);
  for (const text of ['السعر 1,500 جنيه', 'وزنه 1.25 كيلو', 'الدقة 99.999%', 'رقمي 010 123 456', 'الإصدار 1.2.3', 'سنة 2024 100 يوم', '3 مهام و 500 كلمة']) assert.deepEqual(unclearIn(text), [], text);
  assert.deepEqual(number('السعر 1,500 جنيه'), [1500, 'جنيه', null]); assert.deepEqual(number('نزلت 1.5 كيلو'), [1.5, 'كيلو', null]);
});

test('a year, a model name, a place in a row and a resolution are offered, never chosen, unless a counted word follows', () => {
  for (const [text, raw] of [['أفضل أدوات 2026', '2026'], ['سنة 2024 كانت صعبة', '2024'], ['iPhone 15 Pro أحسن موبايل', '15'], ['الخطوة 2 أهم من غيرها', '2'], ['نحن رقم 1 في السوق', '1'], ['صوّر فيديو 4K بهاتفك', '4K']]) {
    assert.equal(number(text), null, text); assert.deepEqual(numbersIn(text).map((n) => [n.raw, n.doubt, n.unit]), [[raw, true, '']], text);
  }
  assert.deepEqual(number('أفضل أدوات 2026', {number: '2026'}), [2026, '', null], 'he may still pick it');
  assert.deepEqual(number('في 2025 هتكسب 1000 دولار'), [1000, 'دولار', null]);
  assert.deepEqual(number('أفضل 5 أدوات في 2026'), [5, 'أدوات', null]);
  assert.deepEqual(number('وصلنا 2000 متابع'), [2000, 'متابع', null]);
  assert.deepEqual(number('استخدم Notion 5 مرات'), [5, 'مرات', null]);
  assert.deepEqual(number('وصلنا 4K متابع'), [4000, 'متابع', null]);
});

test('the word after a number is its unit only when it is a counted word or closes the sentence', () => {
  assert.deepEqual(number('قبل 180 وبعد 10'), [180, '', null]);
  assert.deepEqual(number('كسبت 50 ألف وصرفتها'), [50, 'ألف', null]);
  assert.deepEqual(number('عندي 3 مفاجآت لك'), [3, '', null]);
  assert.deepEqual(number('عندي 3 مفاجآت'), [3, 'مفاجآت', null]);
  assert.deepEqual(number('اكتب 3 ورقات كل يوم'), [3, 'ورقات', null]);
  assert.equal(parseContent('قارن\nالأول: 180 وبعده راحة').points[0].number.unit, '');
});

test('what numbers or marks a list is its order: never an amount, and not part of the words', () => {
  for (const marks of [['1- ', '2- '], ['1. ', '2. '], ['1) ', '2) '], ['(1) ', '(2) '], ['١) ', '٢) '], ['1ـ ', '2ـ '], ['1 - ', '2 - '], ['1.', '2.'], ['1️⃣ ', '2️⃣ '], ['- ', '- '], ['• ', '• '], ['', '']]) {
    const {points} = parseContent(`طريقة القهوة\n${marks[0]}سخّن الماء\n${marks[1]}أضف البن: ملعقة`);
    assert.deepEqual(points.map((p) => [p.label, p.detail, p.number]), [['سخّن الماء', '', null], ['أضف البن', 'ملعقة', null]], marks[0]);
  }
  assert.deepEqual(parseContent('الوصفة\n1. 5 أكواب دقيق\n2) 3 بيضات').points.map((p) => [p.label, p.number.value]), [['5 أكواب دقيق', 5], ['3 بيضات', 3]]);
  assert.deepEqual(parseContent('قائمة\n1- اكتب\n2-\n-').points.length, 1, 'a mark alone is a point that is still being typed');
  assert.equal(number('1- افتح البرنامج'), null); assert.equal(parseContent('1- افتح البرنامج').headline, '1- افتح البرنامج');
  assert.deepEqual(parseContent('خطة الأسبوع\n١- ٣ فيديوهات\n٢- ٥ صور').points.map((p) => [p.label, p.number.value]), [['٣ فيديوهات', 3], ['٥ صور', 5]], 'a list that counts its own lines');
  assert.deepEqual(parseContent('الوصفة\n1-2 ملعقة\n2-3 أكواب').points.map((p) => [p.label, p.number]), [['1-2 ملعقة', null], ['2-3 أكواب', null]]);
  assert.deepEqual(parseContent('الوصفة\n1.5 كيلو سكر\n10-15 دقيقة').points.map((p) => [p.label, p.number?.value]), [['1.5 كيلو سكر', 1.5], ['10-15 دقيقة', undefined]], 'a decimal and a range are not marks');
});

test('a fraction said in words is part of its number, wherever it is said', () => {
  assert.deepEqual(number('وزنه 2 ونص كيلو'), [2.5, 'كيلو', null]); assert.deepEqual(number('نمت 3 ساعات ونصف'), [3.5, 'ساعات', null]);
  assert.deepEqual(number('كسبت 2 مليون ونص'), [2.5, 'مليون', null]); assert.deepEqual(number('انتظر 5 دقائق وربع'), [5.25, 'دقائق', null]);
  assert.deepEqual(parseContent('نتيجتي\nالوزن: 2 ونص كيلو\nالطول: 3 ونص متر').points.map((p) => [p.number.value, p.number.unit]), [[2.5, 'كيلو'], [3.5, 'متر']]);
  for (const text of ['وزنه 2 وثلث كيلو', 'نمت 3 ساعات إلا ربع', 'الساعة 5 وتلت']) assert.deepEqual(numbersIn(text), [], `${text}: not read rather than read short`);
  assert.deepEqual([number('نمت 3 ساعات ونصف الوقت راحة'), number('مشيت 2 كيلو ونص ساعة'), number('خصم 50% ونص السعر مقدم')], [[3, 'ساعات', null], [2, 'كيلو', null], [50, '%', 100]], 'half of something else is another part of the sentence');
  assert.deepEqual(['وزنه 2 ونص كيلو', 'نمت 3 ساعات ونصف'].map((text) => parseContent(text).number).map((n) => [n.raw, n.beside]), [['2 ونص', 'وزنه 2 ونص كيلو'], ['3 ساعات ونصف', 'نمت 3 ساعات ونصف']]);
});

test('the two ends of a range, and a whole without its part, are offered and never chosen', () => {
  for (const text of ['من 0 ل 100 ألف متابع', 'من 3 إلى 5 دقائق', 'بين 3 و 5 دقائق', '3 أو 5 دقائق', '5 لـ 10 دقائق', 'غرفة 3 في 4', 'واحد من 3 أشخاص يفشل', 'ربع من 10', 'Windows 11 أحسن من 10']) {
    assert.equal(number(text), null, text); assert.ok(numbersIn(text).every((n) => n.doubt), text);
  }
  assert.deepEqual(number('من 0 ل 100 ألف متابع', {number: '100'}), [100, 'ألف متابع', null]);
  assert.deepEqual(parseContent('مواعيد الشغل\nقبل: من 9 ل 5\nبعد: من 10 ل 2').points.map((p) => p.number), [null, null]);
  assert.deepEqual(parseContent('مواعيد النوم\nقبل: من 9 ساعات إلى 10 ساعات\nبعد: 3 ساعات و 20 دقيقة\nالآن: 8 ساعات في 3 أيام').points.map((p) => p.number?.value ?? null), [null, null, 8], 'one end of a range, or hours without their minutes, is never compared');
  for (const text of ['المدة ساعة و 30 دقيقة', 'وصلنا مليون و 500 ألف متابع']) assert.equal(number(text), null, `${text}: only its smaller part is in digits`);
  assert.deepEqual(['من 180 دقيقة إلى 10 دقائق', 'من 4 آلاف ل 40 ألف في سنة', 'من 200 متابع ل 50 ألف في 90 يوم'].map((text) => number(text).slice(0, 2)), [[10, 'دقائق'], [40, 'ألف'], [50, 'ألف']], 'when each end says its own unit, the sentence is about where it arrived');
  for (const text of ['نام من 9 الصبح ل 5 المغرب', 'صحيت 5 الفجر']) assert.equal(number(text), null, text);
  assert.deepEqual(number('من 3 سنوات بدأت'), [3, 'سنوات', null]); assert.deepEqual(number('أكثر من 500 عميل'), [500, 'عميل', null]);
});

test('an amount is not chosen by one of its parts, while another thing beside it is another number', () => {
  for (const text of ['كسبت ألفين و 500 جنيه', 'وصلنا مليونين و 300 ألف مشاهدة', 'معي مية و 50 جنيه', 'طولها مترين و 10 سم', 'وزنه كيلوين و 300 جرام', 'انتظر ساعتين و 10 دقائق']) { assert.equal(number(text), null, `${text}: the bigger part is said in words`); assert.ok(numbersIn(text)[0].doubt, text); }
  for (const text of ['كسبت 3 آلاف و 500 جنيه', 'وزنه 3 كيلو و 200 جرام', 'جريت 5 كيلومتر و 300 متر', 'انتظر 3 ساعات و 20 دقيقة', 'وصلنا 3 آلاف متابع و 500']) { assert.equal(number(text), null, text); assert.equal(numbersIn(text).length, 2, 'both are offered'); }
  assert.deepEqual(['صوّرت 5 مقاطع و 3 صور', 'عندي 3 أطفال و 2 قطط', 'مشيت 5 كيلو و 30 دقيقة'].map((text) => number(text).slice(0, 2)), [[5, 'مقاطع'], [3, ''], [5, 'كيلو']]);
  assert.deepEqual(number('اجتمع المهندسين و 5 مصممين'), [5, 'مصممين', null], 'a plural is not two of something');
  assert.deepEqual(parseContent('الراتب\nقبل: ألفين و 500 جنيه\nبعد: 9000 جنيه').points.map((p) => p.number?.value ?? null), [null, 9000]);
});

test('a share and a percentage are read in the words people use for them', () => {
  assert.deepEqual(number('9 من كل 10 يخطئون'), [9, '', 10]); assert.deepEqual(number('3 من أصل 10 طلاب'), [3, 'طلاب', 10]);
  assert.equal(parseContent('9 من كل 10 يخطئون').number.word, 'من كل 10'); assert.deepEqual(number('التقييم 9 على 10'), [9, '', 10]);
  assert.deepEqual(parseContent('هل تستحق؟\nالسهولة: 8/10\nالسعر: 4.5/5\nالدعم: 24/7\nالموعد: يوم 5/10').points.map((p) => p.number && [p.number.value, p.number.max, p.number.word]), [[8, 10, 'من 10'], [4.5, 5, 'من 5'], null, null], 'a score is typed with a slash as well');
  for (const text of ['خصم 20 في المية', 'خصم 20 بالمئة', 'خصم 20 في المائة']) assert.deepEqual(number(text), [20, '%', 100], text);
  assert.deepEqual(number('الدقة 99.999%'), [99.999, '%', 100], 'a percentage has no thousands');
});

test('a plus after the digits keeps the unit; the number of a place or a size is only offered', () => {
  assert.deepEqual(number('خدمنا 500+ عميل'), [500, 'عميل', null]); assert.equal(parseContent('خدمنا 500+ عميل').number.raw, '500+');
  assert.deepEqual(number('السعر:500 جنيه'), [500, 'جنيه', null], 'a colon without a space is not a time');
  for (const text of ['18+ فقط', 'آيفون 16 برو ماكس', 'ترتيبي 3 على الدفعة', 'سورة 2', 'المادة 5 من القانون', 'مقاس 42', 'عمارة 12', 'ص 15']) { assert.equal(number(text), null, text); assert.ok(numbersIn(text)[0].doubt, text); }
  for (const text of ['.5 ثانية', 'نزل 20-']) assert.deepEqual(numbersIn(text), [], text);
});

test('the creator switches the number off or picks the other one, and the choice survives more typing', () => {
  const text = 'من 180 دقيقة إلى 10 دقائق';
  assert.deepEqual(number(text), [10, 'دقائق', null]);
  assert.deepEqual(number(text, {number: '180'}), [180, 'دقيقة', null]);
  assert.equal(number(text, {number: 'off'}), null);
  assert.deepEqual(number(`${text} فقط`, {number: '180'}), [180, 'دقيقة', null]);
  assert.deepEqual(number('بقي 7 فقط', {number: '10'}), [7, '', null], 'a chosen number that was deleted falls back');
  assert.deepEqual(numbersIn('10% 20 ساعة').map((n) => [n.value, n.unit]), [[10, '%'], [20, 'ساعة']]);
});

test('the sentence stays whole beside a number; only a number that closes it is lifted out', () => {
  const beside = (text, choice) => parseContent(text, choice).number.beside;
  assert.equal(beside('كل يوم 3 ساعات مونتاج'), 'كل يوم 3 ساعات مونتاج');
  assert.equal(beside('وفّرت أكثر من 90%'), 'وفّرت أكثر من');
  assert.equal(beside('النتيجة: 90%.'), 'النتيجة');
  assert.equal(beside('كسبت $500'), 'كسبت');
  assert.equal(beside('السعر بـ500'), 'السعر بـ500', 'a letter joined to the number is not left hanging');
  assert.equal(beside('من 180 إلى 10', {number: '180'}), 'من 180 إلى 10', 'the closing number is not the one drawn');
  assert.equal(beside('90%'), '90%');
});

test('a share keeps its whole beside the number, as it was typed', () => {
  const read = (text) => { const n = parseContent(text).number; return [n.raw, n.word, n.beside]; };
  assert.deepEqual(read('نجح 7 من 10'), ['7 من 10', 'من 10', 'نجح']);
  assert.deepEqual(read('نجح ٧ من ١٠ طلاب'), ['٧ من ١٠', 'من ١٠ طلاب', 'نجح ٧ من ١٠ طلاب']);
  assert.deepEqual(read('وفّرت 3 ساعات'), ['3', 'ساعات', 'وفّرت 3 ساعات']);
  assert.deepEqual(read('وفّرت 10%'), ['10%', '', 'وفّرت']);
  assert.deepEqual(read('وصلنا (+500)'), ['500', '', 'وصلنا (+500)'], 'the sentence still says more than 500');
  assert.deepEqual(parseContent('قارن\nأ: 3 من 10 تمارين في اليوم\nب: 5').points.map((p) => p.number.word), ['من 10 تمارين', '']);
});

test('the picked word is the closing content word, or the closing pair after a small word', () => {
  const word = (text, keyword) => parseContent(text, {keyword}).keyword;
  assert.equal(word('أنت تستخدم 10% فقط من كلود كود'), 'كلود كود');
  assert.equal(word('رتّب مكتبك اليوم!'), 'اليوم');
  assert.equal(word('استخدم Next.js.'), 'Next.js');
  assert.equal(word('شكرًا جدًا'), 'جدًا');
  assert.equal(word('90%'), '90%');
  assert.equal(word('رتّب مكتبك اليوم', 'مكتبك'), 'مكتبك');
  assert.equal(word('رتّب وقتك اليوم', 'مكتبك'), 'اليوم', 'a picked word that was deleted falls back');
  assert.equal(word('تعلّم من كلود، كود؟'), 'كود', 'a pair never crosses a comma');
});

test('tapping a neighbour joins it, tapping another word replaces it, tapping inside a pair keeps that word', () => {
  const text = 'رتّب مكتبك في عشر دقائق';
  assert.equal(tapWord(text, 'دقائق', 3), 'عشر دقائق');
  assert.equal(tapWord(text, 'عشر دقائق', 3), 'عشر');
  assert.equal(tapWord(text, 'عشر دقائق', 1), 'مكتبك');
  assert.equal(tapWord(text, 'دقائق', 1), 'مكتبك');
  assert.deepEqual(rangeOf(text, 'عشر دقائق'), {from: 3, to: 4});
  assert.equal(rangeOf(text, 'غير موجودة'), null);
});

test('a point carries its number, its whole and its name', () => {
  const points = parseContent('قارن\nقبل: 180 دقيقة\nبعد 10 دقائق\nالسهولة: 8 من 10\nالمتابعون: 2000.\n2024: iPhone 15').points;
  assert.deepEqual(points.map((p) => p.number && [p.name, p.number.value, p.number.unit, p.number.max]),
    [['قبل', 180, 'دقيقة', null], ['بعد', 10, 'دقائق', null], ['السهولة', 8, '', 10], ['المتابعون', 2000, '', null], null], 'a number that is the whole detail is the amount; a model name is not');
  assert.deepEqual(parseContent('قارن\nأ: 3 تمارين في اليوم').points[0].number.unit, 'تمارين', 'a point names what it counts, so two different things are told apart');
});

test('the forms and spellings of one Arabic unit are the same unit, and different units are not', () => {
  for (const [a, b] of [['دقيقة', 'دقايق'], ['نصيحة', 'نصايح'], ['رسايل', 'رسالة'], ['دقائق', 'دقيقتين'], ['ساعة', 'ساعات'], ['ساعه', 'ساعة'], ['جنيهًا', 'جنية'], ['ايام', 'يومًا'], ['ألف متابع', 'الف متابعين'], ['آلاف جنيه', 'ألف جنيه'], ['ملايين', 'مليون'], ['كيلو', 'كجم'], ['كيلومتر', 'كم'], ['$', 'دولار'], ['', '']]) assert.ok(sameUnit(a, b), `${a} ${b}`);
  for (const [a, b] of [['ساعات', 'دقائق'], ['%', 'دقيقة'], ['', 'دقيقة'], ['ألف جنيه', 'مليون جنيه'], ['تمارين', 'كتب'], ['كجم', 'كم']]) assert.ok(!sameUnit(a, b), `${a} ${b}`);
});

const read = (id) => sceneText(ARABIC_SCENES.find((scene) => scene.id === id)).split('\n');

test('the box is prefilled with the words a scene already shows, its points on their own lines', () => {
  assert.deepEqual(read('intro'), ['فكرة واضحة', 'اشرح فكرتك في 3 جمل']);
  assert.deepEqual(read('process'), ['ثلاث خطوات', 'اختر: الخطوة 1', 'عدّل: الخطوة 2', 'راجع: الخطوة 3']);
  assert.deepEqual(read('comparison'), ['الفرق واضح', 'قبل: كنا 5 أشخاص', 'بعد: صرنا 50 شخصًا']);
  assert.deepEqual(read('checklist'), ['راجع قبل النشر', 'العنوان: تم 1', 'الصورة: تم 2', 'الوصف: تم 3']);
  assert.deepEqual(read('figures'), ['قيمة توضيحية 2 42 وحدة']);
  assert.deepEqual(read('figures-bars'), ['الفئة 1: 42 وحدة', 'الفئة 2: 64 وحدة']);
  assert.deepEqual(read('chat-thread-bubbles'), ['رسالة كاملة 42', 'رد واضح 3']);
  assert.deepEqual(read('proof'), ['عدد المتابعين 12500%']);
  assert.deepEqual(read('statement'), ['جملة واحدة تهم']);
  assert.deepEqual(read('outcome'), ['ماذا تحصل', 'نتيجة 1', 'نتيجة 2', 'نتيجة 3']);
  assert.deepEqual(read('chapter-quote'), ['اقتباس من المتحدث في 2024']);
  assert.deepEqual(read('meter-receipt'), ['قارن الوحدة نفسها', 'الخيار 1: 25.5 وحدة', 'الخيار 2: 60 وحدة']);
  assert.deepEqual(sceneText({family: 'glide-lines', data: {lines: [{words: ['رتّب', 'يومك'], role: 'lead', at: 6, cadence: 7}, {words: ['الآن'], role: 'hero', at: 30, cadence: 7}], grid: false, enter: {kind: 'cut'}, exit: {kind: 'cut'}}}), 'رتّب يومك الآن');
  assert.deepEqual(sceneText({family: 'claim-proof', data: {claim: ['الترتيب', 'يوفّر'], keyIndex: 1, rows: [{label: 'أمس', value: 9}, {label: 'اليوم', value: 4}], diff: {label: 'الفرق', value: 5}, unit: 'ساعة', note: 'قياس', claimFrame: 4, receiptFrame: 14, totalFrame: 54}}).split('\n'),
    ['الترتيب يوفّر', 'أمس: 9 ساعة', 'اليوم: 4 ساعة']);
});

test('no choice, colour, file or name of a concept is ever read as words, in any family', () => {
  const choices = (fields) => fields.flatMap((field) => field.kind === 'enum' ? field.options.map(String) : field.kind === 'object' ? choices(field.fields) : field.kind === 'array' ? choices([field.item])
    : field.kind === 'union' ? field.variants.flatMap((variant) => [...Object.values(variant.consts).map(String), ...choices(variant.field.fields)]) : []);
  for (const family of formFamilies()) {
    const banned = new Set(choices(fieldsForFamily(family)).filter((word) => /\p{L}{2}/u.test(word)));
    const scenes = [...ARABIC_SCENES.filter((scene) => scene.family === family), ...(TEMPLATE_DATA[family] ? [{family, data: TEMPLATE_DATA[family]}] : [])];
    for (const scene of scenes) for (const line of sceneText(scene).split('\n')) {
      assert.ok(!banned.has(line), `${family}: read the choice ${line}`);
      assert.doesNotMatch(line, /\.(png|svg|mp4)|#[0-9a-f]{6}|[a-f0-9]{40}/i, family);
    }
  }
});

test('template words and the library placeholders are not prefilled', () => {
  for (const family of formFamilies().filter((name) => TEMPLATE_DATA[name])) assert.equal(sceneText({family, data: TEMPLATE_DATA[family]}), '', family);
  const half = structuredClone(ARABIC_SCENES.find((scene) => scene.family === 'process'));
  half.data.steps[2] = {title: ASK.point[2], detail: ASK.detail};
  assert.equal(sceneText(half).split('\n').length, 3);
  const receipt = structuredClone(ARABIC_SCENES.find((scene) => scene.family === 'meter-receipt')); receipt.data.unit = ASK.unit;
  assert.deepEqual(sceneText(receipt).split('\n'), ['قارن الوحدة نفسها', 'الخيار 1: 25.5', 'الخيار 2: 60'], 'the line that asks for a unit is not a unit');
});

test('a number changed in the form comes back inside its sentence, not after it', () => {
  const figures = (data) => sceneText({family: 'figures', data: {variant: data.max ? 'ring' : 'counter', ...data}});
  assert.equal(figures({value: 5, unit: 'ساعات', label: 'وفّرت 3 ساعات كل يوم'}), 'وفّرت 5 ساعات كل يوم');
  assert.equal(figures({value: 5, unit: 'ساعات', label: 'وفّرت 3 ساعات في 5 أيام'}), 'وفّرت 5 ساعات في 5 أيام');
  assert.equal(figures({value: 4, unit: 'سنين', label: 'قرأت 33 كتابًا في 3 سنين'}), 'قرأت 33 كتابًا في 4 سنين');
  assert.equal(figures({value: 4, unit: 'ساعات', label: 'نمت 3 ساعات ونصف كل يوم'}), 'نمت 4 ساعات كل يوم');
  assert.equal(figures({value: 8, max: 10, label: 'نجح 7 من 10 طلاب'}), 'نجح 8 من 10 طلاب');
  assert.equal(figures({value: 80, max: 100, label: '90% من الناس يعرفون'}), '80% من الناس يعرفون');
  assert.equal(figures({value: 700, unit: '$', label: 'كسبت $500 في أسبوع'}), 'كسبت $700 في أسبوع');
  assert.equal(sceneText({family: 'count', data: {kicker: 'بالأرقام', title: 'كسبت 500 في يوم', value: 700, suffix: '', unit: 'يوم', rollFrame: 0, rollDuration: 10, unitFrame: 12}}), 'كسبت 700 في يوم');
  assert.equal(sceneText({family: 'proof', data: {label: 'يوم', value: 5, suffix: '', source: ASK.numberSource, caption: 'وفّرت 3 ساعات كل يوم'}}), 'وفّرت 5 ساعات كل يوم');
  // A sentence written elsewhere may hold a number that is not the one drawn.
  assert.equal(figures({value: 40, unit: '%', label: 'في 2025 زادت المبيعات'}), 'في 2025 زادت المبيعات 40%'); assert.equal(figures({value: 500, unit: 'جنيه', label: 'أول 3 شهور'}), 'أول 3 شهور 500 جنيه');
});

test('words made of digits, the sign, the whole and the unit of a number come back; a unit said twice does not', () => {
  const figures = (data) => sceneText({family: 'figures', data});
  assert.equal(figures({variant: 'ring', value: 90, max: 100, label: 'نسبة الإنجاز'}), 'نسبة الإنجاز 90%');
  assert.equal(figures({variant: 'ring', value: 7, max: 10, label: 'نجح'}), 'نجح 7 من 10');
  assert.equal(figures({variant: 'counter', value: 7, unit: 'من 10', label: 'نجح'}), 'نجح 7 من 10');
  assert.equal(figures({variant: 'counter', value: 3, unit: 'ساعات', label: 'وفّرت 3 ساعات'}), 'وفّرت 3 ساعات');
  assert.equal(figures({variant: 'bars', max: 100, label: 'النتيجة', bars: [{label: '2024', value: 40}, {label: '2025', value: 80}]}), 'النتيجة\n2024: 40\n2025: 80');
  assert.equal(sceneText({family: 'count', data: {kicker: 'بالأرقام', title: 'وفّرت', value: 10, suffix: '%', unit: 'وفّرت', rollFrame: 0, rollDuration: 10, unitFrame: 12}}), 'وفّرت 10%');
  for (const title of ['2025', '24/7', '9/10', 'A/B']) assert.equal(sceneText({family: 'statement', data: {kicker: 'سنة', title}}), title);
  assert.equal(sceneText({family: 'data-story', data: {kicker: 'وقت', title: 'وقت المونتاج', sourceNote: 'قياس', display: 'metric', suffix: '', unit: 'ساعات', animateFrames: 30, items: [{label: 'وقت', value: 3, atFrame: 10}]}}), 'وقت المونتاج 3 ساعات');
  assert.equal(sceneText({family: 'ticket-offer', data: {kicker: 'خصم', title: 'خصم 50%', ticket: {label: 'العرض', value: '50%', detail: 'المدة: أسبوع واحد', atFrame: 12}, footer: 'الشروط: للأعضاء'}}), 'خصم 50%\nالمدة: أسبوع واحد\nالشروط: للأعضاء');
});

test('a page built from parts gives back its headline, its steps, its bodies and its numbers, without the small line above', () => {
  const at = {frame: 0}, parts = [{id: 'k', kind: 'kicker', at, text: 'عنوان صغير'}, {id: 'h', kind: 'headline', at, text: 'رتّب يومك'}, {id: 's', kind: 'steps', at, items: [{title: 'اكتب', detail: 'كل المهام', offsetFrames: 0}, {title: 'اختر', offsetFrames: 5}]},
    {id: 'l', kind: 'list', at, items: [{text: 'راجع', detail: 'في المساء'}]}, {id: 'c', kind: 'card', at, title: 'بطاقة', body: 'نص البطاقة'}, {id: 'n', kind: 'number', at, value: 3, unit: 'ساعات', label: 'وفّرت'}, {id: 'r', kind: 'ring', at, value: 8, max: 10, label: 'السهولة'}];
  assert.deepEqual(sceneText({family: 'compose', data: {arrangement: 'stack', parts}}).split('\n'), ['رتّب يومك', 'اكتب: كل المهام', 'اختر', 'راجع: في المساء', 'بطاقة: نص البطاقة', 'وفّرت: 3 ساعات', 'السهولة: 8 من 10']);
});

test('a scene without words is prefilled with what is said during it', () => {
  const m = reviewManifest('library-spoken');
  m.source.totalFrames = 600; m.segments = [{fromFrame: 0, toFrame: 600}];
  m.captions.words = 'رتّب يومك قبل أن يبدأ. ثم راجع قائمتك في المساء'.split(' ').map((text, i) => ({text, startMs: i * 500, endMs: i * 500 + 400, confidence: 1}));
  assert.equal(spokenText(m, 0, 600), 'رتّب يومك قبل أن يبدأ.');
  assert.equal(spokenText(m, 75, 600), 'ثم راجع قائمتك في المساء');
  assert.equal(spokenText(m, 580, 600), '');
  m.captions.words = Array.from({length: 30}, (_, i) => ({text: 'كلمة', startMs: i * 300, endMs: i * 300 + 200, confidence: 1}));
  const long = spokenText(m, 0, 600);
  assert.ok(long.length <= 60 && long.endsWith('كلمة'), 'the prefill ends on a whole word');
});
