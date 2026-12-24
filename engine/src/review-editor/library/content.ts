import type { EditManifest, EditScene } from "../../prepared-edit/schema.ts";
import { compileEdit } from "../../prepared-edit/timeline.ts";
import { SAMPLE_NUMBER } from "../../prepared-edit/sample-numbers.ts";
import { sceneDemoFields } from "../ops/demo.ts";
import { fieldsForFamily, variantIndex, type Field } from "../panels/form-schema.ts";
import { placeholderFields } from "./placeholders.ts";

export type Amount = { value: number; unit: string; max: number | null; word: string }; // `word`: what is read right after it («ساعات», «من 10»)
export type Point = { label: string; detail: string; name: string; number: Amount | null };
export type Figure = Amount & { raw: string; beside: string }; // as typed; the sentence a card shows beside it
export type Content = { headline: string; keyword: string; points: Point[]; number: Figure | null };
export type Choice = { keyword?: string | null; number?: string | "off" | null };

const latin = (text: string): string => text
  .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
  .replace(/٫/g, ".").replace(/٬/g, ",").replace(/٪/g, "%");

const MARKS = /[ً-ْٰـ]/g;
const DIGIT = /[\d٠-٩۰-۹%٪]/;
/** One spelling for the ways a word is typed: «ساعه» and «ساعة», «جنيهًا» and «جنيه», «أيام» and «ايام», «دقائق» and «دقايق». */
const fold = (word: string): string => word.replace(/ًا$|اً$/, "").replace(MARKS, "").replace(/[أإآ]/g, "ا").replace(/ئ/g, "ي").replace(/ة$/, "ه").replace(/ى$/, "ي");
const listed = (words: string): ReadonlySet<string> => new Set(words.split(" ").map(fold));

/** Words that open or join a sentence and never carry its point. */
const SMALL = listed("في من على إلى عن مع هو هي ده دي دا هذا هذه ذلك تلك اللي الذي التي بس فقط كل لما لو ما مش لا يا أن أنت انت أنا نحن كان بقى كمان عشان بين بعد قبل تحت فوق حتى ثم أو و بدون غير يعني منها منه فيها فيه عليها عليه بها به لها له هل قد لم لن");
/** Each group is one word in the forms Arabic gives it, under the first of them. */
const grouped = (groups: readonly string[]): ReadonlyMap<string, string> => new Map(groups.flatMap((forms) => forms.split(" ").map((form, _, all) => [fold(form), all[0]] as const)));
const THOUSANDS = grouped(["ألف آلاف", "مليون ملايين", "مليار مليارات"]), HUNDREDS = listed("مية مئة مائة ميتين مئتين مائتين");
/** What creators count: «180 دقيقة» and «10 دقائق» are one unit. */
const COUNTED = grouped([
  "ثانية ثواني ثوان ثانيتين", "دقيقة دقايق دقائق دقيقتين", "ساعة ساعات ساعتين", "يوم أيام يومين", "أسبوع أسابيع أسبوعين", "شهر شهور أشهر شهرين", "سنة سنين سنوات سنتين عام أعوام عامين", "مرة مرات مرتين",
  "دولار دولارات $", "جنيه جنيهات جنية ج.م ج", "ريال ريالات ر.س ر.ق", "درهم دراهم د.إ", "دينار دنانير د.ك", "ليرة ليرات", "يورو €", "قرش قروش", "سنت سنتات", "هللة هللات", "متر أمتار", "سم سنتيمتر سنتيمترات", "كيلومتر كيلومترات كم", "كيلو كيلوجرام كيلوغرام كجم كغم كغ", "جرام غرام جرامات غرامات", "لتر لترات", "ملي مللي ملليلتر", "جيجا جيجابايت", "ميجا ميجابايت", "درجة درجات", "وحدة وحدات",
  "متابع متابعين متابعون", "مشترك مشتركين مشتركون", "مشاهدة مشاهدات", "زيارة زيارات", "تعليق تعليقات", "إعجاب إعجابات", "لايك لايكات", "رسالة رسائل", "شخص أشخاص", "عميل عملاء", "مستخدم مستخدمين", "طالب طلاب", "موظف موظفين", "زائر زوار",
  "فيديو فيديوهات", "مقطع مقاطع", "ريل ريلز", "منشور منشورات", "بوست بوستات", "صورة صور", "كلمة كلمات", "جملة جمل", "سطر أسطر سطور", "صفحة صفحات", "درس دروس", "كتاب كتب", "مشروع مشاريع", "منتج منتجات", "طلب طلبات", "شركة شركات", "موقع مواقع", "تطبيق تطبيقات", "حساب حسابات",
  "فكرة أفكار", "خطوة خطوات خطوتين", "نقطة نقاط", "سؤال أسئلة", "سبب أسباب", "طريقة طرق", "أداة أدوات", "خطأ أخطاء", "نصيحة نصائح", "ميزة ميزات مزايا مميزات", "مهمة مهام", "عادة عادات", "قاعدة قواعد", "نوع أنواع", "مرحلة مراحل", "محاولة محاولات", "تجربة تجارب", "جلسة جلسات", "ضعف أضعاف", "قناة قنوات", "لغة لغات", "دولة دول", "مدينة مدن", "هدية هدايا", "عضو أعضاء", "مقال مقالات", "سلايد سلايدات", "مثال أمثلة", "شيء أشياء", "حاجة حاجات", "وصفة وصفات", "ورقة ورقات", "وجبة وجبات", "كوب أكواب", "ملعقة ملاعق", "سعرة سعرات", "قطعة قطع", "تمرين تمارين", "وسيلة وسائل", "وظيفة وظائف",
]);
/** Units of one measure: a smaller one after a bigger one completes it («3 كيلو و 200 جرام»). */
const MEASURES = [listed("ثانية دقيقة ساعة يوم أسبوع شهر سنة"), listed("كيلو جرام"), listed("كيلومتر متر سم"), listed("لتر ملي"), listed("جنيه دولار ريال درهم دينار ليرة يورو قرش سنت هللة")];
/** Words that make the number after them a name or a place in a row: «سنة 2024», «الخطوة 2», «رقم 1». */
const ORDERED = listed("سنة السنة عام العام رقم الرقم خطوة الخطوة جزء الجزء حلقة الحلقة مركز المركز درس الدرس فصل الفصل إصدار الإصدار نسخة النسخة مستوى المستوى مرحلة المرحلة محاولة المحاولة سؤال السؤال صفحة الصفحة ص نقطة النقطة قاعدة القاعدة اليوم الأسبوع الشهر الساعة سورة السورة آية الآية مادة المادة باب الباب مقاس المقاس عمارة العمارة شارع الشارع دور الدور موسم الموسم تمرين التمرين نصيحة النصيحة سبب السبب فكرة الفكرة طريقة الطريقة خيار الخيار مثال المثال خطأ الخطأ عادة العادة أداة الأداة ترتيب الترتيب ترتيبي المرتبة مرتبة شقة الشقة غرفة الغرفة طابق الطابق موديل الموديل آيفون آيباد جالاكسي ماك ويندوز أندرويد بلايستيشن كلود جيميني");
/** What follows the number of a date or an hour. */
const WHEN = listed("يناير فبراير مارس أبريل مايو يونيو يونيه يوليو يوليه أغسطس سبتمبر أكتوبر نوفمبر ديسمبر محرم صفر ربيع جمادى رجب شعبان رمضان شوال الصبح الصباح صباحًا الظهر الضهر ظهرًا العصر عصرًا المغرب العشاء العشا المساء مساءً ليلًا بالليل الفجر فجرًا ص");
/** «أكثر من 500» is an amount; «واحد من 3» and «أحسن من 10» are not. */
const MORE = listed("أكثر أكتر أقل أكبر أصغر أعلى أزيد أقرب بدل بدلًا"), SOME = listed("واحد واحدة اثنان اثنين اتنين ثلاثة تلاتة نصف نص ربع ثلث تلت");

export const wordsOf = (text: string): string[] => text.split(/\s+/).filter(Boolean);
/** A word without the punctuation around it; what stands inside it stays (Next.js, جدًا). */
export const trimWord = (word: string): string => word.replace(/^[^\p{L}\p{N}%٪]+|[^\p{L}\p{M}\p{N}%٪]+$/gu, "");
const bare = (word: string | undefined): string => fold(trimWord(word ?? ""));
const solid = (word: string | undefined): boolean => { const one = bare(word); return one.length > 1 && !SMALL.has(one) && !DIGIT.test(one); };

function closingWords(headline: string): string {
  const words = wordsOf(headline);
  let i = words.length - 1;
  while (i >= 0 && !solid(words[i])) i--;
  if (i < 0) return trimWord(words[0] ?? "");
  const pair = i >= 2 && solid(words[i - 1]) && !solid(words[i - 2]) && /[\p{L}\p{M}]$/u.test(words[i - 1]);
  return words.slice(pair ? i - 1 : i, i + 1).map(trimWord).join(" ");
}

/** Where the picked word or pair stands in the sentence; the last place when it is said twice. */
export function rangeOf(headline: string, keyword: string): { from: number; to: number } | null {
  const words = wordsOf(headline).map(trimWord), size = wordsOf(keyword).length;
  if (!size) return null;
  for (let from = words.length - size; from >= 0; from--) if (words.slice(from, from + size).join(" ") === keyword) return { from, to: from + size - 1 };
  return null;
}

export function tapWord(headline: string, keyword: string, index: number): string {
  const words = wordsOf(headline).map(trimWord), at = rangeOf(headline, keyword);
  if (!words[index]) return keyword;
  if (at && at.from === at.to && Math.abs(index - at.from) === 1) return words.slice(Math.min(index, at.from), Math.max(index, at.from) + 1).join(" ");
  return words[index];
}

/** What numbers or marks a line of a list: «1- », «٢) », «• ». A digit after it makes a decimal (1.5) or a range (10-15) instead. */
const MARK = /^(?:[•●▪◦‣]\s*|[-–—*·](?:\s+|$)|[([]\d{1,2}[)\]]\s*|\d{1,2}(?:\)|\uFE0F?\u20E3|\s*[-–—ـ](?!\s*\d)|\s*\.(?!\d))\s*)/u;
/** The sentence, then each further line without its mark. */
export function linesOf(text: string): string[] {
  const [head = "", ...rest] = text.split("\n").map((line) => line.trim().replace(/\s+/g, " ")).filter(Boolean);
  // «1- 3 فيديوهات» could be a range, unless every line opens with its own place in the list.
  const ranked = rest.length > 1 && rest.every((line, i) => new RegExp(`^${i + 1}[-–—ـ] `).test(latin(line)));
  return [head, ...rest.map((line) => (ranked ? line.replace(/^\S+ /, "") : line.slice(MARK.exec(latin(line))?.[0].length ?? 0)))].filter(Boolean);
}

/** The value of a run of digits. Null when it is a code (0100…) or reads two ways: 1.500 is fifteen hundred to one reader and one and a half to another. */
function readNumber(digits: string): number | null {
  if (/^0\d/.test(digits) || /^[1-9]\d{0,2}\.\d{3}$/.test(digits)) return null;
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(digits)) return Number(digits.replace(/,/g, ""));
  return /^\d+([.,]\d+)?$/.test(digits) ? Number(digits.replace(",", ".")) : null;
}
/** Digits a card cannot draw until they are written one way: «1.500» is 1500 or 1.5, «1 000 000» is 1000000. */
export const unclearIn = (text: string): { raw: string; as: string[] }[] =>
  [...latin(text).matchAll(/(?<![\d.,]|\d )[1-9]\d{0,2}(?:(?:\.\d{3})+|(?: \d{3})+)(?![.,]?\d|\s*%)/g)].map(({ 0: digits, index }) => ({ raw: text.slice(index, index + digits.length),
    as: [digits.replace(/[ .]/g, ""), ...(/^\d+\.\d+$/.test(digits) ? [String(Number(Number(digits).toFixed(2)))] : [])] }));

/** A half or a quarter said after a number: «2 ونص», «3 ساعات وربع». The value is null when digits do not say it the same way: a third, «إلا ربع». */
function partIn(text: string): { value: number | null; length: number } | null {
  const hit = /^\s+(?:و\s*(نصف|نص|ربع|ثلثين|تلتين|ثلث|تلت|(?:ثلاثة|ثلاث|تلاتة|تلات)\s+(?:أرباع|ارباع|تربع))|(?:إلا|الا)\s+(?:نصف|نص|ربع|ثلث|تلت|خمسة?|عشرة?))(?![\p{L}\p{M}])(?!\s+ال)/u.exec(text), said = hit?.[1] ?? "";
  return hit && { value: said.startsWith("نص") ? 0.5 : said === "ربع" ? 0.25 : /ع$/.test(said) ? 0.75 : null, length: hit[0].length };
}
/** What a number counts, read right after it: «ألف متابع». `length` covers the words that are surely its unit. */
function countedIn(text: string) {
  const words = [...text.matchAll(/\S+/g)], many = THOUSANDS.has(bare(words[0]?.[0])), at = many ? 1 : 0, noun = trimWord(words[at]?.[0] ?? ""), known = COUNTED.has(bare(noun)), last = known ? words[at] : many ? words[0] : null;
  // «180 وبعد 10»: a word joined with «و» starts another part of the sentence, unless it is one people count («ورقة»); and a noun with «ال» is never counted.
  const next = [many ? trimWord(words[0][0]) : "", known || (solid(noun) && !/^(و|ال)/.test(noun)) ? noun : ""].filter(Boolean).join(" ");
  return { many: many ? trimWord(words[0][0]) : "", noun: known || next.endsWith(noun) ? noun : "", known, next, closing: at === words.length - 1, length: last ? last.index + last[0].length : 0 };
}
/** Whether a word says an amount by itself: «ساعة», «مية», and the dual through the word it doubles: «ألفين», «مترين». */
const amounts = (word: string): boolean => COUNTED.has(word) || THOUSANDS.has(word) || HUNDREDS.has(word) || (/ين$/.test(word) && (COUNTED.has(word.slice(0, -2)) || THOUSANDS.has(word.slice(0, -2))));
const JOINS = "لـ?|إلى|الى|الي|لحد|حتى|و|أو|او";
const PAIR_AHEAD = new RegExp(`\\d[KkM]?\\s*(?:${JOINS}|في|على|من)\\s*$`, "u"), PAIR_NEXT = new RegExp(`^\\s*(?:${JOINS}|في|على|من)\\s*\\d`, "u"), LINKED = new RegExp(`^\\s*(${JOINS})\\s*\\d+(?:[.,]\\d+)*`, "u");
/** Whether an amount is only a part of what is said: another end of its range follows, or a smaller part of the same measure. «3 مهام و 5 أهداف» are two things. */
function goesOn(text: string, noun: string): boolean {
  const join = LINKED.exec(text), other = join && countedIn(text.slice(join[0].length)).noun;
  return join !== null && (join[1] !== "و" || !noun || !other || sameUnit(noun, other) || MEASURES.some((units) => units.has(unitKey(noun)) && units.has(unitKey(other))));
}

/** `at`: where it stands in the line. `next`: the word after it, a unit or not. `doubt`: offered to the creator, never chosen for him. `linked`: another amount is joined to it. `part`: that amount completes it («3 ساعات و 20 دقيقة»). */
type Found = Figure & { at: number; next: string; doubt: boolean; linked: boolean; part: boolean };
export function numbersIn(line: string): Found[] {
  const text = latin(line), out: Found[] = [];
  let used = MARK.exec(text)?.[0].length ?? 0;
  for (const { 0: digits, index: start } of text.matchAll(/\d+(?:[.,]\d+)*/g)) {
    if (start < used) continue;
    const ahead = text.slice(0, start);
    let end = start + digits.length;
    const rest = (): string => text.slice(end);
    // A name or a version (GPT-5, v4), a rank (#1), a time (10:30), a range (3-5), a minus sign on either side, digits typed with spaces, a date or an hour: not an amount a card may draw.
    if (/[\p{Script=Latin}_\-–−/#×.]$|\d:$|\d\s*[-–]?\s*$/u.test(ahead) || /^[:/×]\d|^\s+\d|^\s*[-–]\s*\d|^[-–−](?!\S)|^\uFE0F?\u20E3/u.test(rest()) || WHEN.has(bare(wordsOf(rest())[0]))) continue;
    const times = /^(?:([Kk])|M)(?!\p{L})/u.exec(rest());
    if (times) end++; else if (/^\p{Script=Latin}/u.test(rest())) continue;
    const lead = /([%$€£])\s*$/.exec(text.slice(used, start)), tail = /^\s*([%$€£])|^\s+(?:في\s+ال|بال)(?:مية|ميه|مئة|مائة)(?!\p{L})/u.exec(rest()), sign = lead?.[1] ?? (tail ? tail[1] ?? "%" : ""), percent = sign === "%";
    // A percentage has no thousands, so 99.999% reads one way.
    const read = readNumber(digits) ?? (percent && /^\d+\.\d+$/.test(digits) ? Number(digits) : null);
    if (read === null) continue;
    const from = lead ? start - lead[0].length : start, plus = /\+\s*$/.test(ahead) || rest().startsWith("+");
    end += tail ? tail[0].length : rest().startsWith("+") ? 1 : 0;
    const half = partIn(rest());
    if (half) end += half.length;
    let value: number | null = times ? Math.round(read * (times[1] ? 1000 : 1_000_000)) : read;
    const of = sign ? null : /^\s*(?:من(?:\s+(?:كل|أصل|اصل))?|على)\s*(\d+(?:[.,]\d+)*)(?!\s*%|[\p{L}\d])/u.exec(rest()), whole = of && readNumber(of[1]), shared = whole !== null && value <= whole;
    const share = shared ? line.slice(end, end + of![0].length).trim() : "";
    if (shared) end += of![0].length;
    const { many, noun, known, next, closing, length } = sign ? { many: "", noun: "", known: false, next: "", closing: false, length: 0 } : countedIn(rest()), after = text.slice(end + length);
    // «3 ساعات ونصف»: the half said after the unit; with another unit behind it, it is another amount («2 كيلو ونص ساعة»).
    const late = half || share || !length ? null : partIn(after), other = late && bare(wordsOf(after.slice(late.length))[0]), part = half ?? (other && COUNTED.has(other) && !sameUnit(other, next) ? null : late);
    if (part) value = part.value === null || times || !Number.isInteger(value) ? null : value + part.value;
    if (value === null) continue;
    const typed = part && part === late ? end + length + late.length : end, alone = !sign && !share && !length;
    // «واحد من 3», «أحسن من 10»; and «ساعة و 30 دقيقة», where the digits say only the smaller part.
    const parted = /(?:^|\s)(\S+)\s+من(?:\s+(?:كل|أصل|اصل))?\s*$/u.exec(ahead), whose = bare(parted?.[1]), larger = bare(/(\S+)\s+و\s*$/u.exec(ahead)?.[1]);
    const doubt = !share && (amounts(larger) || PAIR_AHEAD.test(ahead) || (alone && PAIR_NEXT.test(rest())) || (parted !== null && (SOME.has(whose) || (alone && !MORE.has(whose))))
      || (alone && (/^(19|20)\d\d$/.test(digits) || /\p{Script=Latin}/u.test(wordsOf(ahead).at(-1) ?? "") || ORDERED.has(bare(wordsOf(ahead).at(-1))) || (times !== null && /^[248]$/.test(digits)) || (plus && value < 100))));
    // A word nobody counts is the unit only when it closes the sentence, and never after a share («9 من كل 10 يخطئون»).
    const unit = sign || (known || (next !== many && !doubt && !share && closing) ? next : many), max = percent ? (value <= 100 ? 100 : null) : shared ? whole : null;
    const closes = !plus && typed === end && !/[\p{L}\p{N}]/u.test(rest()) && !/[\p{L}ـ]$/u.test(text.slice(0, from)), head = line.slice(0, from).replace(/[\s:：،,\-–~≈("«]+$/u, "");
    const following = text.slice(Math.max(typed, end + length));
    out.push({ value, unit, max, raw: line.slice(from, typed).trim(), word: percent ? "" : [share, unit].filter(Boolean).join(" "), beside: closes && head ? head : line.trim(), at: from, next, doubt, linked: LINKED.test(following), part: goesOn(following, noun) });
    used = typed;
  }
  return out;
}

function parsePoint(line: string): Point {
  const text = latin(line);
  let at = -1;
  for (let i = 0; i < text.length && at < 0; i++) if (/[:：]/.test(text[i]) && !(/\d/.test(text[i - 1] ?? "") && /\d/.test(text[i + 1] ?? ""))) at = i;
  const label = at > 0 ? line.slice(0, at).trim() : line.replace(/^[:：]\s*/, ""), detail = at > 0 ? line.slice(at + 1).trim() : "";
  // «المتابعون: 2000» is an amount, although 2000 inside a sentence may be a year. An amount that goes on («3 ساعات و 20 دقيقة») is not the whole of it, so nothing is compared with it. A score may be typed with a slash («8/10»).
  const first = numbersIn(detail.replace(/^(\S+)\/(5|10|100|٥|١٠|١٠٠)$/, "$1 من $2") || label).find((n) => !n.doubt || trimWord(n.raw) === trimWord(detail)), number = first && !first.linked ? first : null;
  // «بعد 10 دقائق» without a colon: the bar is called «بعد», while a list still shows the whole line.
  const typed = number && !detail ? label.slice(0, label.indexOf(number.raw)).trim() : "";
  // A point names what it counts even in the middle of a sentence, so «3 تمارين» and «5 كتب» are told apart.
  return { label, detail, name: typed || label, number: number && { value: number.value, max: number.max, unit: number.unit || number.next, word: number.unit ? number.word : [number.word, number.next].filter(Boolean).join(" ") } };
}

export function parseContent(text: string, choice: Choice = {}): Content {
  const [headline = "", ...points] = linesOf(text), found = numbersIn(headline);
  const picked = choice.number === "off" ? null : found.find((n) => n.raw === choice.number) ?? found.find((n) => !n.doubt && !n.part) ?? null;
  const number = picked && (({ at: _at, next: _next, doubt: _doubt, linked: _linked, part: _part, ...figure }) => figure)(picked);
  return { headline, keyword: choice.keyword && rangeOf(headline, choice.keyword) ? choice.keyword : closingWords(headline), points: points.map(parsePoint), number };
}

/** A unit in the first form of its words: «آلاف جنيه» is «ألف جنيه». One word for two amounts that Arabic counts in two forms. */
export const plainUnit = (unit: string): string => wordsOf(unit).map((word) => COUNTED.get(fold(word)) ?? THOUSANDS.get(fold(word)) ?? word).join(" ");
const unitKey = (unit: string): string => wordsOf(plainUnit(unit)).map(fold).join(" ");
export const sameUnit = (a: string, b: string): boolean => unitKey(a) === unitKey(b);

type Copy = string | number | Copy[] | { [key: string]: Copy };
type Tree = { [key: string]: Copy };

/** Fields that are furniture or an answer to "which one", not the sentence of the scene. */
const QUIET = new Set(["kicker", "caption", "footer", "source", "sourceNote", "note", "badge", "stamp", "handle", "keyword", "prompt", "url", "app", "id", "font", "accent", "color", "country", "credit", "sha256", "sourceSha256",
  "src", "image", "icon", "media", "speaker", "role", "chapter", "section", "watermark", "boardTitle", "focusTitle", "closingTitle", "verdict", "tag", "field", "file", "filename", "viewBox", "d", "visualSrc", "productIcon", "skin", "base", "iris", "frame", "pill", "platforms"]);
/** Read with the number they stand beside, never as a line of their own. */
const BESIDE = new Set(["unit", "suffix"]);
const PATH = /^(https?:|\/|#[0-9a-f]{3,8}$|(?=.*[a-z])[\w-]+(\/[\w.-]+){2,}$|\S+\.(png|jpe?g|webp|svg|mp4|webm|mov)$)/i;

const cache = new Map<string, Field[]>();
const fieldsOf = (family: string): Field[] => cache.get(family) ?? (cache.set(family, fieldsForFamily(family)), cache.get(family)!);

/** The one fixed pair of rows (claim-proof) is raw data to the form; its rows still carry a label and a value. */
const ROW = [{ key: "label", kind: "string" }, { key: "value", kind: "number" }] as unknown as Field[];
const record = (fields: Field[], value: unknown, path: string, skip: ReadonlySet<string>): Tree => {
  // A family with several shapes is one nameless union, and its value is the data itself.
  if (fields.length === 1 && fields[0].key === "") return (keep(fields[0], value, path, skip) ?? {}) as Tree;
  const out: Tree = {};
  for (const field of fields) {
    const kept = keep(field, (value as Record<string, unknown> | null)?.[field.key], path ? `${path}.${field.key}` : field.key, skip);
    if (kept !== undefined) out[field.key] = kept;
  }
  return out;
};
function keep(field: Field, value: unknown, path: string, skip: ReadonlySet<string>): Copy | undefined {
  if (value === undefined || value === null || QUIET.has(field.key)) return undefined;
  switch (field.kind) {
    case "string": return typeof value === "string" && !field.asset && !skip.has(path) && (BESIDE.has(field.key) ? value !== "" : /[\p{L}\p{N}]/u.test(value) && !PATH.test(value)) ? value.trim() : undefined;
    case "number": return ["value", "max", "outOf"].includes(field.key) && typeof value === "number" && value !== SAMPLE_NUMBER ? value : undefined;
    case "object": return record(field.fields, value, path, skip);
    // The parts of a page carry the same small lines as the scenes do («kicker»).
    case "union": { const { consts, field: shape } = field.variants[variantIndex(field, value)]; return QUIET.has(String(consts.kind)) ? undefined : record(shape.fields, value, path, skip); }
    case "array": return Array.isArray(value) ? value.flatMap((item, i) => keep(field.item, item, `${path}.${i}`, skip) ?? []) : undefined;
    case "json": return field.key === "rows" && Array.isArray(value) ? value.map((row, i) => record(ROW, row, `${path}.${i}`, skip)) : undefined;
    default: return undefined;
  }
}

const strings = (copy: Copy | undefined): string[] => typeof copy === "string" ? [copy] : Array.isArray(copy) ? copy.flatMap(strings)
  : copy && typeof copy === "object" ? Object.entries(copy).flatMap(([key, value]) => BESIDE.has(key) ? [] : strings(value)) : [];
const first = (tree: Tree, keys: readonly string[]): string => keys.map((key) => tree[key]).find((value): value is string => typeof value === "string") ?? "";
/** A number as a creator types it: with its whole, its sign or its unit. A ring out of a hundred is a percentage. */
function amountText({ value, max, outOf, unit = "", suffix = "" }: Tree): string {
  if (unit === "%" || suffix === "%" || (max === 100 && !unit && !suffix)) return `${value}%`;
  return [`${value}${suffix}`, ...(outOf ?? max ? [`من ${outOf ?? max}`] : []), ...(unit ? [unit] : [])].join(" ");
}
/** A sentence with its number. When the sentence says another amount of the same thing, the number was changed since, and takes its place. A number whose sentence is still a template word says nothing. */
function withAmount(text: string, tree: Tree): string {
  const { value } = tree;
  if (!text || typeof value !== "number") return text;
  const said = numbersIn(text), unit = typeof tree.unit === "string" ? tree.unit : "", whole = tree.max ?? tree.outOf, percent = unit === "%" || tree.suffix === "%" || (whole === 100 && !unit && !tree.suffix);
  const mine = said.filter((n) => percent ? n.unit === "%" : n.unit !== "%" && (n.word === unit || (n.max !== null && n.max === whole) || (unit ? sameUnit(n.unit || n.next, unit) || (!n.unit && !n.max && text.includes(unit)) : false)));
  const own = mine.find((n) => n.value === value) ?? mine.find((n) => !n.doubt) ?? said.find((n) => n.value === value);
  if (!own) return `${text} ${amountText({ ...tree, unit: text.includes(unit) ? "" : unit })}`;
  if (own.value === value) return text;
  // Its digits change and its sign stays; a whole, a half said in words and a «K» belong to the old amount.
  const now = percent ? `${value}%` : own.max !== null ? `${value} من ${whole ?? own.max}` : /[\p{L}]/u.test(own.raw) ? [value, own.raw.includes(own.unit) ? own.unit : ""].filter(Boolean).join(" ") : own.raw.replace(/\p{N}[\p{N}.,٫٬]*/u, String(value));
  return text.slice(0, own.at) + now + text.slice(own.at + own.raw.length);
}

/** The points a list shows. `beside` is the unit its values share; a part of a page brings its own list and its own unit. */
function lines(list: Copy | undefined, { unit = "", suffix = "" }: Tree): string[] {
  return !Array.isArray(list) ? [] : list.flatMap((item): string[] => {
    if (typeof item === "string") return [item];
    if (typeof item !== "object" || Array.isArray(item)) return [];
    const inner = item.items ?? item.messages ?? item.blocks;
    if (inner) return lines(inner, item);
    const said = [first(item, ["label", "title", "name", "author"]), first(item, ["text"]), first(item, ["detail", "body", "value"]) || strings(item.tokens).join(" ")].filter(Boolean);
    // A value whose label is still a template word says nothing; a number that a page shows with its own unit does.
    return said.length || item.unit ? [[...said, ...(typeof item.value === "number" ? [amountText({ unit, suffix, ...item })] : [])].join(": ")] : [];
  });
}

const LEADS = ["quote", "title", "question", "initialTitle", "firstTitle", "promise", "message", "text", "ordinal", "label"] as const;

export function sceneText(scene: Pick<EditScene, "family" | "data">, style?: EditManifest["style"]): string {
  const data = scene.data as Record<string, unknown>, skip = new Set([...sceneDemoFields(scene), ...placeholderFields(data)]);
  const whole = record(fieldsOf(scene.family), data, "", skip), tree = (whole.config ?? whole.values ?? whole) as Tree;
  /** A small line that holds the creator's words in this one family. */
  const small = (key: string): string => typeof data[key] === "string" && !skip.has(key) ? data[key] : "";
  let lead = "", points: string[] = [];
  if (scene.family === "chat-thread") [lead = "", ...points] = lines(tree.messages, tree);
  else if (scene.family === "proof-screen") { [lead = "", ...points] = lines(tree.blocks, tree); lead ||= first(tree, ["title"]); }
  else if (scene.family === "proof") {
    // This drawing has no place for a unit, so the sentence below it says what the number counts.
    const label = first(tree, ["label"]), caption = small("caption"), counted = parseContent(caption).number;
    lead = label && caption.includes(label) ? withAmount(caption, counted && !tree.suffix ? { ...tree, unit: counted.word } : tree) : withAmount(label, tree);
  }
  else if (scene.family === "ticket-offer") {
    const { value = "", detail = "" } = (tree.ticket ?? {}) as { value?: string; detail?: string }, title = first(tree, ["title"]);
    lead = title.includes(value) ? title : `${title} ${value}`; points = [detail, small("footer")];
  } else if (scene.family === "data-story" && data.display === "metric") {
    const [shown, ...more] = (tree.items ?? []) as Tree[];
    lead = withAmount(first(tree, ["title"]), { ...tree, ...shown }); points = lines(more, tree);
  } else {
    // A sentence kept as words or short lines is one sentence again.
    const parts = tree.claim ?? tree.lines ?? tree.words;
    lead = Array.isArray(parts) ? strings(parts).join(" ") : withAmount([first(tree, LEADS), first(tree, ["secondTitle", "to"])].filter(Boolean).join(" "), tree);
    points = lines(Object.values(tree).find((value) => Array.isArray(value) && value !== parts), tree);
    if (tree.beforeTitle || tree.afterTitle) points = [[tree.beforeTitle, tree.beforeDetail], [tree.afterTitle, tree.afterDetail]].map((pair) => pair.filter(Boolean).join(": "));
    // The intro joins the labels of several points with this dot, and shows a single point whole. On a receipt this line is a source.
    if (typeof tree.subtitle === "string" && !(scene.family === "intro" && style === "calligraphic-receipts")) points = tree.subtitle.includes(": ") ? [tree.subtitle] : tree.subtitle.split(" · ");
    if (!lead && !points.length) [lead = "", ...points] = strings(tree);
  }
  return [...new Set([lead, ...points].map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean))].join("\n");
}

/** A prefill long enough to say something and short enough for most cards. */
const SPOKEN_MAX = 60;
export function spokenText(edit: EditManifest, from: number, to: number): string {
  let words: { text: string; fromFrame: number }[];
  try { words = compileEdit(edit).words; } catch { return ""; }
  const said = words.filter((word) => word.fromFrame >= from && word.fromFrame < to).map((word) => word.text.trim()).filter(Boolean);
  const stop = said.findIndex((word, i) => i > 0 && /[.!?؟؛]$/.test(word));
  let out = "";
  for (const word of stop < 0 ? said : said.slice(0, stop + 1)) { if (out && out.length + word.length + 1 > SPOKEN_MAX) break; out = out ? `${out} ${word}` : word; }
  return out;
}
