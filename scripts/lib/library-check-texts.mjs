/** The sentences the check writes in the library's box. Neutral examples: they speak about ordering a day and judging a tool, never about a person. */

/** One short, one middle and one long text for each kind of thing a card can ask for: three steps with and without a detail, two numbers in one unit, and scores out of ten. */
export const TEXTS = {
  'steps-s': 'أنجزت 7 من 10\nاكتب: الآن\nابدأ: غدًا\nراجع: مساءً',
  'steps-m': 'أنجزت 7 من 10 مهام هذا الأسبوع\nاكتب المهام: في ورقة واحدة\nابدأ بالأهم: قبل العاشرة\nراجع كل مساء: خمس دقائق',
  'steps-l': 'سبعة أشياء تجعل يومك أوضح من 10 أشياء تتركها للصدفة كل صباح\nاكتب كل مهام اليوم في ورقة واحدة: ثم اختر منها الأهم\nابدأ بأصعب مهمة عندك: قبل أن تفتح الرسائل\nراجع القائمة كل مساء: خمس دقائق تكفي لترتيب الغد',
  'plain-s': 'رتّب يومك\nاكتب\nابدأ\nراجع',
  'plain-m': 'ثلاث خطوات ترتب يومك\nاكتب المهام كلها\nابدأ بالأهم\nراجع كل مساء',
  'plain-l': 'ثلاث خطوات صغيرة ترتب يومك من الصباح قبل أن تفتح أول رسالة\nاكتب كل مهام اليوم في ورقة واحدة\nابدأ بأصعب مهمة عندك قبل العاشرة\nراجع القائمة خمس دقائق كل مساء',
  'pair-s': 'أسرع بكثير\nقبل: 180 دقيقة\nبعد: 10 دقائق',
  'pair-m': 'وفّرت 170 دقيقة كل يوم\nالمونتاج اليدوي: 180 دقيقة\nالمونتاج الجديد: 10 دقائق',
  'pair-l': 'المونتاج الذي كان يأخذ نصف يوم صار ينتهي في 10 دقائق فقط\nطريقة العمل القديمة: 180 دقيقة\nطريقة العمل الجديدة: 10 دقائق',
  'score-s': 'أيهما أفضل؟\nالأول: 8 من 10\nالثاني: 5 من 10',
  'score-m': 'أي أداة تناسب فيديوهاتك؟\nسهولة البداية: 8 من 10\nسرعة التصدير: 5 من 10\nجودة العربية: 9 من 10',
  'score-l': 'أي أداة تناسبك فعلًا إذا كنت تنشر ثلاثة فيديوهات كل أسبوع؟\nسهولة البداية من أول يوم: 8 من 10\nسرعة التصدير على جهازك: 5 من 10\nجودة الخط العربي: 9 من 10',
};
/** Names of two English words inside Arabic lines, the usual text of a creator who speaks about tools: at the end of the sentence, where a design marks its last word, in the points and in a detail. */
export const NAMED = {
  'steps-names': 'أنجزت 3 مهام مع Claude Code\nافتح Google Ads: ثم اختر Smart Bidding\nراجع Looker Studio: قبل نهاية اليوم\nشارك Excel Online: مع كل الفريق',
  'pair-names': 'وفّرت 170 دقيقة مع Claude Code\nقبل Claude Code: 180 دقيقة\nبعد Claude Code: 10 دقائق',
};

/**
 * What the limits are measured with. A limit counts letters, and letters are not one width, so each length is tried three times: a sentence as people write it,
 * one full of wide letters (about a tenth wider in every font of the studio), and an English one, which some Arabic display fonts draw much wider.
 * No longer word is written twice, in the sentence or in the points: a word that a page lost would be found in another line.
 */
export const PARAGRAPHS = {
  wide: {
    headline: 'أنجزت 7 من 10 تصميمات تستحق المشاهدة لأني خصصت ساعتين صباحًا للتصوير وتركت المكتب حتى تكتمل كل اللقطات بشكل متناسق ثم شاركت التفاصيل كلها',
    points: 'اضبط إضاءة الغرفة وسجّل ملاحظاتك بصوت مسموع واستبدل المقاطع الضعيفة بمشاهد أقصر تختصر المضمون وتشرح الخطوات بتسلسل يستطيع المشتركون تطبيقه بسهولة وضع النصوص فوق الصورة بمساحات تسمح بتكبيرها على شاشة صغيرة واسأل شخصًا يتصفحها سريعًا ثم سلّم النسخة المصححة مساء الخميس واستقبل تعليقات المتابعين بصدر متسع وصنّف أسئلتهم حسب الموضوع واكتشف مقتطفات مشوقة لتستثمرها ضمن مجموعات مختارة وتشمل قصصًا ستضيفها صفحاتك',
  },
  ordinary: {
    headline: 'أنجزت 7 من 10 مهام هذا الأسبوع لأني كتبت كل شيء في ورقة واحدة قبل بداية اليوم ثم راجعت القائمة كل مساء وبدأت بأصعب مهمة عندي في الصباح',
    points: 'اختر أهم ثلاث خطوات وابدأ بها مبكرًا وأغلق الهاتف ساعة كاملة وأكمل ما بين يديك دون مقاطعة وحدد موعدًا ثابتًا للرد على الرسائل وخذ راحة قصيرة بعد الظهر ودوّن الأفكار الجديدة داخل دفتر صغير وجهّز أدوات الغد وراقب تقدمك نهاية الشهر واحذف ما لم يعد يفيدك ولا تؤجل القرار السهل واطلب رأي زميل تثق به وعدّل الخطة حين تتغير الظروف واحتفل بكل نجاح مهما بدا بسيطًا وشارك تجربتك مع أصدقائك واشكر من ساعدك وخطط لعطلة هادئة',
  },
  english: {
    headline: 'Finished 70% Of The Small Habits That Make Your Working Day Much Clearer Than The Ten Things You Leave To Chance Every Morning Before The First Message',
    points: 'Choose Three Steps Tonight Then Silence Notifications Until Lunch Arrives Answer People During Fixed Hours Take Short Walks After Meetings Keep Fresh Ideas Inside A Pocket Notebook Prepare Tomorrow Review Progress Each Friday Remove Whatever Stopped Helping Ask Someone Trusted About Difficult Decisions Adjust Plans When Life Changes Share Results Early Celebrate Quiet Wins With Friends And Sleep Guilt Free Somewhere Calm',
  },
};
/** Words to pick, from one short word to three long ones, in Arabic letters and in English ones, in the order of their length. */
export const KEYWORDS = ['يوم', 'Day', 'Work', 'المهام', 'Morning', 'الاستمرار', 'Every Day', 'ورقة واحدة', 'Working Day', 'الاستمرارية', 'والاستمرارية', 'Every Morning', 'المونتاج الجديد', 'وباستراتيجياتهم', 'Working Mornings', 'المحتوى الاحترافي', 'Many Working Homes', 'الاستمرارية الحقيقية', 'Much Warmer Welcomes', 'More Memorable Moments', 'استخدام الذكاء الاصطناعي', 'Many More Working Mornings', 'المستخدمين المحترفين الجدد'];
export const POINTS = [2, 3, 4, 5, 6];

/** The start of a text, cut after its last whole word that fits. The first word is never cut. */
export function cutAt(text, length) {
  const cut = text.length <= length ? text : text.slice(0, Math.max(text.lastIndexOf(' ', length), 0) || (text.indexOf(' ') + 1 || text.length + 1) - 1);
  return cut.replace(/[\s،,]+$/, '');
}
/** Points are cut from one paragraph. The first three start a third of it apart, so that even long ones share no word, and the next three between them. A detail goes on where its label ends. */
const START = [0, 2, 4, 1, 3, 5].map((sixth) => sixth / 6);
const from = ({points}, i, after = '') => { const at = START[i] ? points.indexOf(' ', Math.round(points.length * START[i])) + 1 : 0; return `${points.slice(at)} ${points.slice(0, at)}`.trim().slice(after ? after.length + 1 : 0); };

/** A cut at a word can leave a long word open. The longest words this text does not use yet fill each piece up to the length it was asked for, so what is clean at a length was tried at it. */
function filled({headline, points}, pieces) {
  const used = new Set(pieces.flatMap(({text}) => text.split(/[\s،,]+/))), spare = `${headline} ${points}`.split(' ').filter((word) => /^[\p{L}\p{M}]+$/u.test(word) && !used.has(word)).sort((a, b) => b.length - a.length);
  return pieces.map(({text, length = 0}) => { for (let at; (at = spare.findIndex((word) => word.length < length - text.length)) >= 0;) text += ` ${spare.splice(at, 1)[0]}`; return text; });
}

/** The lengths worth trying: about every sixth letter while a card is likely to be full, wider apart after that. */
const STEPS = {headline: [14, 20, 26, 32, 38, 44, 50, 56, 64, 74, 86, 100, 116, 140], label: [6, 11, 16, 21, 26, 31, 37, 44, 52, 62, 74], detail: [6, 11, 16, 21, 26, 31, 37, 44, 52, 62, 74], line: [10, 16, 22, 27, 32, 38, 44, 52, 62, 74, 90, 110, 130]};
/** The lengths at which this paragraph really grows: every point of a list is longer than it was at the length before. */
export function lengthsOf(paragraph, field) {
  const kept = [], texts = (length) => { const [first, ...list] = grown(paragraph, 'steps', {[field]: length, points: 4}).text.split('\n'); return field === 'headline' ? [first] : list.map((one) => field === 'line' ? one : one.split(': ')[field === 'label' ? 0 : 1]); };
  for (const length of STEPS[field]) if (!kept.length || texts(length).every((text, i) => text.length > texts(kept.at(-1))[i].length)) kept.push(length);
  return kept;
}

const NUMBERS = {pair: ['180 دقيقة', '10 دقائق'], score: ['8 من 10', '5 من 10', '9 من 10', '6 من 10', '7 من 10', '4 من 10']};
const LABELS = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'], DETAILS = ['الآن', 'غدًا', 'مساءً', 'صباحًا', 'ظهرًا', 'ليلًا'];
const HEADLINE = {steps: 'أنجزت 7 من 10', plain: 'أنجزت 7 من 10', two: 'أنجزت 7 من 10', pair: 'أسرع بكثير', score: 'أيهما أفضل؟'};
/** A text in one of the forms cards ask for, short everywhere but in the fields that are given a length. */
export function grown(paragraph, form, {headline, label, detail, line, points = form === 'steps' || form === 'plain' ? 3 : 2, keyword} = {}) {
  // A point typed on one line gives two fifths of it to its label.
  const piece = (i, length, after) => ({text: cutAt(from(paragraph, i, after), length), length});
  // A point may begin with two long words. A shorter line begins at the first two that fit it, or at the shortest pair.
  const skipped = (i, length) => { const words = from(paragraph, i).split(' ').slice(0, 9), pairs = words.slice(1).map((word, at) => words[at].length + 2 + word.length), fits = pairs.findIndex((pair) => pair <= length); return words.slice(0, fits < 0 ? pairs.indexOf(Math.min(...pairs)) : fits).join(' '); };
  const list = Array.from({length: points}, (_, i) => {
    if (form === 'plain') { const length = line ?? label; return [length === undefined ? {text: LABELS[i]} : piece(i, length)]; }
    if (line !== undefined) { const before = skipped(i, line), {text} = piece(i, Math.round(line * 0.4), before); return [{text}, piece(i, line - text.length - 2, [before, text].filter(Boolean).join(' '))]; }
    const name = label === undefined ? {text: LABELS[i]} : piece(i, label), number = NUMBERS[form]?.[i];
    return [name, number ? {text: number} : detail === undefined ? {text: DETAILS[i]} : piece(i, detail, label === undefined ? '' : name.text)];
  });
  const [first, ...rest] = filled(paragraph, [headline === undefined ? {text: HEADLINE[form]} : {text: cutAt(paragraph.headline, headline), length: headline}, ...list.flat()]);
  return {text: [keyword ? `${first} ${keyword}` : first, ...list.map((own) => rest.splice(0, own.length).join(': '))].join('\n'), choice: keyword ? {keyword} : {}};
}
/** The shortest text of each kind, and one with a single point, for a card that holds less than these sentences say. */
export const SHORTEST = {...Object.fromEntries(Object.keys(HEADLINE).map((form) => [`${form}-shortest`, grown(PARAGRAPHS.ordinary, form).text])), 'one-shortest': grown(PARAGRAPHS.ordinary, 'two', {points: 1}).text};

/** The longest run of up to `picked` neighbouring words of a sentence that has no more letters than `most`. */
function longestPick(sentence, most, picked) {
  const words = sentence.split(' '), runs = words.flatMap((_, i) => [1, 2, 3].slice(0, picked).map((n) => words.slice(i, i + n).join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '')));
  return runs.filter((run) => run.length <= most).reduce((best, run) => run.length > best.length ? run : best, '');
}
/** Some cards take a sentence of four words at most, and some a picked word of two. These are tried in order, the fullest first. */
export const ROOM = [{}, {picked: 2}, {picked: 1}, {said: 4}, {said: 4, picked: 2}, {said: 4, picked: 1}];
/** The text in which every part a card has a limit for is as long as that lets it be, and the picked words are the longest the sentence offers. */
export function fullest(paragraph, form, {headline, label, detail, line, keyword}, points, {said = Infinity, picked = 3} = {}) {
  const [first, ...list] = grown(paragraph, form, {headline: headline ?? (keyword ? 64 : undefined), label, detail, line, points}).text.split('\n'), sentence = first.split(' ').slice(0, said).join(' ');
  const word = keyword ? longestPick(sentence, keyword, picked) : '';
  return {text: [sentence, ...list].join('\n'), choice: word ? {keyword: word} : {}};
}
