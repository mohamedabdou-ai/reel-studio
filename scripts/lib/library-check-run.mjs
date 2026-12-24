import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {CARDS, line} from '../../engine/src/review-editor/library/cards.ts';
import {letterShare} from '../../engine/src/review-editor/library/letters.ts';
import {limitsOf, placeCard} from '../../engine/src/review-editor/library/place.ts';
import {parseContent} from '../../engine/src/review-editor/library/content.ts';
import {CREATOR, checkEdit} from './library-check-edit.mjs';
import {apartInPicture, fieldsOf, inkedOf, judge, judgeVideo, leaning, longestClean, lostWords, moved, onCaption, ratioOf, slow, tightened} from './library-check-judge.mjs';
import {heldBack} from './library-check-limits.mjs';
import {installCheck, watchPage} from './library-check-page.mjs';
import {KEYWORDS, NAMED, PARAGRAPHS, POINTS, ROOM, SHORTEST, TEXTS, fullest, grown, lengthsOf} from './library-check-texts.mjs';
import {renderChromiumOptions} from './render-gl.mjs';
import {createReviewServer} from './review-editor-server.mjs';

const requireFromEngine = createRequire(new URL('../../engine/package.json', import.meta.url));
/** Tall enough for a whole wall, because a card outside the window is not drawn. */
const TALL = {width: 1440, height: 5200, deviceScaleFactor: 1};

/** A computer that is short of memory for a moment can fail one picture, and an hour of measuring with it. */
export const twice = (work, rest = 1000) => work().catch(async () => { await new Promise((done) => setTimeout(done, rest)); return work(); });

/**
 * Opens the editor on a project in the studio's own browser. The check changes the edit in memory only and never saves. `timed` is for the pass that measures speed: the cards move. That pass, and
 * the one that measures how much text fits, compare no pictures with a video (`kept: false`), so the graphics card draws for them.
 */
export async function openEditor(manifestPath, {view = TALL, timed = false, kept = !timed, log = () => {}} = {}) {
  const manifest = JSON.parse(await readFile(new URL(`../../${manifestPath}`, import.meta.url), 'utf8'));
  // A check is not a day of use, so it is not counted as one.
  const server = await createReviewServer({manifestPath, port: 0, log, deps: {recordStudioEvent: async () => {}}});
  let browser;
  const close = async () => { try { await browser?.close({silent: true}); } finally { await server.close(); } };
  try {
    browser = await requireFromEngine('@remotion/renderer').openBrowser('chrome', {logLevel: 'error', chromiumOptions: renderChromiumOptions({}, {kept})});
    const page = await browser.newPage({context: () => null, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: () => {}, onLog: () => {}});
    await page.setViewport(view); await page.evaluateOnNewDocument(watchPage);
    // Cards rest instead of touring, so what is measured stands still.
    if (!timed) await page._client().send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
    await page.goto({url: server.url, timeout: 60000});
    await page.evaluate(async () => { for (let i = 0; i < 300 && !(window.__review?.store && document.querySelector('.rv-tabs button')); i += 1) await new Promise((done) => setTimeout(done, 100)); await document.fonts.ready; });
    const ask = (name, ...args) => page.evaluate((method, list) => window.__check[method](...list), name, args);
    /** Loads the check's edit in this style and opens the library on one of its two scenes. */
    const show = async (style, {scene = 'process', ...options} = {}) => {
      await page.evaluate(async (edit, id) => {
        const {store} = window.__review, rest = (ms) => new Promise((done) => setTimeout(done, ms)), tabs = [...document.querySelectorAll('.rv-tabs button')], library = tabs.find((tab) => tab.textContent.trim() === 'مكتبة المشاهد');
        tabs.find((tab) => tab !== library).click(); await rest(60); store.replace(edit); store.select({kind: 'scene', id}); await rest(300); library.click(); await rest(200);
      }, checkEdit(manifest, style, options), scene);
      await page.evaluate(installCheck);
    };
    /** Types as fingers do, letter after letter. */
    const type = async (text, gap) => { for (const letter of text) { await page._client().send('Input.insertText', {text: letter}); await new Promise((done) => setTimeout(done, gap)); } };
    const picture = async (clip, width) => (await twice(() => page._client().send('Page.captureScreenshot', {format: 'png', clip: {...clip, scale: width / clip.width}}))).value.data;
    return {ask, send: (method, params) => page._client().send(method, params), eval: (run, ...args) => page.evaluate(run, ...args), again: () => page.evaluate(installCheck), show, type, picture, close, manifest};
  } catch (error) { await close(); throw error; }
}

/** Points across the picture of one card beside the same part of the video, across the frame of the video, and across the picture of a whole wall, where the smallest words still stand apart from their ground. */
const WIDE = 270, FRAME = 720, WALL = 1800;
/** What stands out from its ground is asked of the drawn points, so it is known only where a picture was taken. */
const standing = (drawn) => Array.isArray(drawn) ? drawn.map(({strips, ...item}) => strips ? {...item, ratio: ratioOf(item.color, strips), inked: inkedOf(item.color, strips)} : item) : drawn;
/** What a card shows beside the typed words and must not lose: the creator's account, name and word where the scene takes them, and a word the card adds and says so. */
const promisedBy = (key, words = [], handle = CREATOR.handle) => [...(CARDS.find((card) => card.key === key)?.fixed ?? []), ...[handle, CREATOR.name, CREATOR.word].filter((text) => words.includes(text))];

/** The parts of a text as long as most people write them, and the shortest worth a third line. */
const USUAL = {headline: 48, line: 48, label: 20, detail: 30, keyword: 15, points: 4}, LEAST = {headline: 32, line: 20};
/** The longest texts there are to try. */
const LONGEST = Object.fromEntries(Object.keys(LEAST).map((field) => [field, lengthsOf(PARAGRAPHS.wide, field).at(-1)]));
/** How far the plate of a caption reaches around its words, in pixels of the frame. */
const PLATE = 22;
/** Cards that write each point on one line: their room is counted by the whole line, and not by its two parts. */
const LINES = new Set(CARDS.filter(({lines}) => lines).map(({key}) => key));
/** The texts tried inside the limits of such a card, sentence by line. */
const INSIDE = {headline: [14, 26, 38, 50, 64], line: [11, 19, 27, 38, 52, 74, 110]};
const writes = (key, field) => field === 'line' ? LINES.has(key) : !['label', 'detail'].includes(field) || !LINES.has(key);
const bare = (keys) => Object.fromEntries(keys.map((key) => [key, {}])), ownLimits = (style, keys) => Object.fromEntries(keys.map((key) => [key, limitsOf(style, CARDS.find((card) => card.key === key)) ?? {}]));
const TEXT_FIELDS = ['headline', 'label', 'detail', 'line', 'keyword'], FIELDS = [...TEXT_FIELDS, 'points'];
/** The forms a field is tried in, in order: a card is measured in the first one it can draw. */
const FORMS = {headline: ['steps', 'plain', 'two', 'pair', 'score'], label: ['steps', 'plain', 'two', 'pair', 'score'], detail: ['steps', 'two'], line: ['steps', 'two'], keyword: ['steps', 'plain', 'two', 'pair', 'score'], points: ['steps', 'plain', 'score']};
/** A card that never writes a detail large enough to read is measured with points that have none. */
const onlyDetails = ({is, fields}) => is === 'faulty' && fields?.join() === 'detail';
/** The same letters in other words. */
const swapped = ({headline, points}) => ({headline: points, points: headline});
/** The widest Arabic letters and the English ones find the length. Ordinary letters are narrower, and all three are drawn once more at the limits. */
const paragraphsOf = (field) => field === 'keyword' || field === 'points' ? [PARAGRAPHS.ordinary] : [PARAGRAPHS.wide, PARAGRAPHS.english];
/** The longest clean trial of a card, and the shortest that was not. */
const endsOf = (list) => ({best: longestClean(list), stop: list.filter(({clean}) => !clean).sort((a, b) => a.length - b.length)[0]});
const triesOf = (field, paragraph) => field === 'keyword' ? KEYWORDS.map((keyword) => ({keyword})) : field === 'points' ? POINTS.map((points) => ({points})) : lengthsOf(paragraph, field).map((length) => ({[field]: length}));
function sizeOf(field, {text, choice}) {
  const c = parseContent(text, choice);
  return field === 'headline' ? c.headline.length : field === 'keyword' ? c.keyword.length : field === 'points' ? c.points.length : Math.max(...c.points.map((p) => (field === 'line' ? line(p) : p[field]).length));
}

/** The largest number of these for which something holds, when it holds for every smaller one too. Nothing when it does not hold for the first, unless that is `known`. */
async function largest(from, to, holds, known = false) {
  if (known && from >= to || await holds(to)) return to;
  if (from >= to || !known && !await holds(from)) return 0;
  let low = from; for (let high = to; high - low > 1;) { const middle = Math.floor((low + high) / 2); if (await holds(middle)) low = middle; else high = middle; }
  return low;
}

/** The number in the engine's own refusal of a text that is too long. */
const mostOf = (why) => Number(/<=(\d+) characters/.exec(why?.detail ?? '')?.[1] ?? NaN);

/**
 * How much text each of these cards holds in this style. One field grows at a time while the others stay short; then every card is drawn with all its
 * fields at their limits, and where they break one another, each grows as far as the others let it.
 */
export async function measureCards(editor, style, keys, say = () => {}) {
  const limits = {}, forms = {}, most = {}, notes = [], captions = new Map(); let offered = keys;
  // No card shows the caption, so one click on each tells where the video has it. A long text has to end above its plate.
  for (const text of [...['steps', 'pair', 'score', 'plain'].map((form) => TEXTS[`${form}-m`]), ...Object.values(SHORTEST)]) {
    const left = keys.filter((key) => !captions.has(key)); if (!left.length) break;
    await editor.ask('write', text, {}, bare(left)); const ready = (await editor.ask('cards', null)).filter(({why}) => !why).map(({key}) => key);
    for (const key of left.filter((key) => ready.includes(key))) { const {drawn = []} = await editor.ask('click', key); captions.set(key, drawn.filter(({caption}) => caption).map((item) => ({...item, left: item.left - PLATE, right: item.right + PLATE, top: item.top - PLATE, bottom: item.bottom + PLATE}))); await editor.ask('back'); }
  }
  const underCaption = (key, drawn) => Array.isArray(drawn) ? onCaption([...drawn.filter(({kind}) => kind === 'text'), ...captions.get(key) ?? []]).map((found) => ({...found, text: found.text.slice(0, 1)})) : [];
  /** Writes one text with only these cards on the wall and says what became of each: absent, asking, refused, clean or faulty. */
  const look = async (cards, asked, coloured = false) => {
    await editor.ask('write', asked.text, asked.choice, bare(cards)); const content = parseContent(asked.text, asked.choice);
    const wall = new Map((await editor.ask('cards', coloured ? await editor.picture(await editor.ask('wall'), WALL) : null)).map((card) => [card.key, card]));
    return new Map(cards.map((key) => {
      const card = wall.get(key); if (!card) return [key, {is: 'absent'}];
      // A card that names what it needs, or how long, has its own words for that. Only its size is measured here.
      if (card.why) return [key, card.why.kind !== 'refused' ? {is: 'asking'} : card.why.crash ? {is: 'faulty', by: card.why.detail} : {is: 'refused', by: card.why.detail, max: mostOf(card.why)}];
      const drawn = standing(card.drawn), faults = [...judge({style, card: key}, drawn, card.words, asked.text, promisedBy(key, card.words)).faults, ...underCaption(key, drawn)];
      return [key, {is: faults.length ? 'faulty' : 'clean', words: JSON.stringify(card.words), whole: !lostWords(card.words, [content.headline], content.headline).length, fields: fieldsOf(faults, content, LINES.has(key)), by: faults.map((f) => `${f.kind} ${f.by} \u00ab${f.text.join('\u00bb \u00ab')}\u00bb`).join('; ')}];
    }));
  };
  for (const field of FIELDS) {
    let left = offered.filter((key) => writes(key, field));
    for (const form of FORMS[field]) {
      if (!left.length) break;
      // The two shortest texts tell which cards take this form, and which of them draw this field at all.
      const [short, ...longer] = triesOf(field, PARAGRAPHS.ordinary), one = await look(left, grown(PARAGRAPHS.ordinary, form, short)), two = new Map();
      offered = offered.filter((key) => one.get(key)?.is !== 'absent');
      const takes = left.filter((key) => ['clean', 'faulty'].includes(one.get(key).is) && (field === 'detail' || !onlyDetails(one.get(key))));
      // A move for one Arabic word has no answer to an English one, so a picked word goes on to the next until each card has two.
      for (const part of longer.slice(0, field === 'keyword' ? longer.length : 1)) { const open = takes.filter((key) => (two.get(key)?.is ?? 'asking') === 'asking'); if (!open.length) break; for (const [key, answer] of await look(open, grown(PARAGRAPHS.ordinary, form, part))) two.set(key, answer); }
      // A card that draws the picked word alone changes with the sentence it is picked from, and is not held to its length.
      const here = takes.filter((key) => two.get(key).is !== 'asking' && one.get(key).words !== two.get(key).words && (field !== 'headline' || two.get(key).whole));
      left = left.filter((key) => offered.includes(key) && !takes.includes(key));
      const trials = new Map(here.map((key) => [key, []]));
      const tryAll = async (cards, part, paragraph, length) => { for (const [key, {is, by, max}] of await look(cards, grown(paragraph, form, part))) if (is !== 'asking') trials.get(key).push({length, clean: is === 'clean', is, by, max}); };
      for (const paragraph of paragraphsOf(field)) {
        for (const part of triesOf(field, paragraph)) {
          const length = sizeOf(field, grown(paragraph, form, part)), cards = here.filter((key) => !trials.get(key).some((trial) => !trial.clean && trial.length <= length));
          if (!cards.length) break;
          await tryAll(cards, part, paragraph, length);
        }
        // Where the engine itself says how long the text may be, that very length is tried too.
        if (field === 'points' || field === 'keyword') continue;
        const exact = Map.groupBy(here.filter((key) => { const {best, stop} = endsOf(trials.get(key)); return stop?.is === 'refused' && stop.max >= (best ?? Infinity) && stop.max < stop.length; }), (key) => trials.get(key).find(({is}) => is === 'refused').max);
        for (const [max, cards] of exact) await tryAll(cards, {[field]: max}, paragraph, max);
      }
      // The steps stand six letters apart and more, so the middle between the last clean one and the first fault is tried as well.
      const between = field === 'points' || field === 'keyword' ? [] : Map.groupBy(here.filter((key) => { const {best, stop} = endsOf(trials.get(key)); return best && stop?.is === 'faulty' && stop.length - best > 2; }), (key) => { const {best, stop} = endsOf(trials.get(key)); return Math.round((best + stop.length) / 2); });
      for (const [middle, cards] of between) for (const paragraph of paragraphsOf(field)) { const part = {[field]: middle}, length = sizeOf(field, grown(paragraph, form, part)); await tryAll(cards.filter((key) => endsOf(trials.get(key)).stop.length > length), part, paragraph, length); }
      for (const [key, list] of trials) {
        const {best, stop} = endsOf(list);
        forms[key] ??= form;
        if (stop) notes.push({key, field, form, best, at: stop.length, is: stop.is, by: stop.by});
        if (field === 'points') most[key] = best;
        // A refusal of several fields together is the engine's to explain. A number is written for a fault, for the engine's own length, and for the longest text tried.
        if (stop?.is === 'refused' ? best === stop.max : field !== 'points' || stop) limits[key] = {...limits[key], [field]: best ?? 0};
        // A card without a number is not offered, so a word the engine itself holds short carries the longest it was seen with.
        else if (field === 'keyword') limits[key] ??= {keyword: best ?? 0};
      }
    }
    say(`${field}: ${Object.values(limits).filter((limit) => field in limit).length} of ${offered.length}`);
  }
  /** What goes wrong when all parts of one card are this long, in any kind of letters: nothing when every one of them is clean. The texts are kept in `drawn`. */
  const breaks = async (key, part, drawn = []) => {
    const {points = most[key], ...parts} = part;
    for (const paragraph of Object.values(PARAGRAPHS)) {
      let found; for (const room of ROOM) { const text = fullest(paragraph, forms[key], parts, points, room); found = (await look([key], text, true)).get(key); if (found.is !== 'asking') { drawn.push(text); break; } }
      // What a card asks for in words of its own is no matter of length, but a page has to take the points it is asked for.
      if (found.is === 'clean' || found.is === 'asking' && !LINES.has(key)) continue;
      notes.push({key, field: 'together', form: forms[key], best: JSON.stringify(part), is: found.is, by: found.by}); return found;
    }
    return null;
  };
  const holds = async (key, part) => !await breaks(key, part);
  /** Words end where they end, so a text can be a letter or two shorter than it was asked for: a number is what was really drawn. */
  const asDrawn = async (key, part, fields) => { const drawn = []; await breaks(key, part, drawn); return {...part, ...Object.fromEntries(fields.map((field) => [field, Math.min(part[field], Math.max(...drawn.map((text) => sizeOf(field, text))))]))}; };
  /**
   * A page that writes each point on one line holds its sentence, its lines and their number together. As many points as most lists have come first, with a picked word as long as most: the
   * longest lines are looked for beside a sentence as long as most, and beside shorter ones where that leaves them short. Where not even a short sentence and short lines fit, fewer whole
   * lines say more, unless they stay about as short. A shape that never draws the second is left with one.
   */
  const pageOf = async (key) => {
    const full = most[key] ?? 0, floor = {headline: 1, line: LEAST.line / 2}, worth = (one) => Object.keys(LEAST).reduce((all, field) => all * Math.min(one[field] / USUAL[field], 1), 1);
    const wordOf = async (points) => { const trials = []; for (const part of triesOf('keyword')) { const text = grown(PARAGRAPHS.ordinary, forms[key], {...part, points}); trials.push({length: sizeOf('keyword', text), clean: (await look([key], text)).get(key).is === 'clean'}); } return longestClean(trials) ?? 0; };
    let own = limits[key], best = null;
    for (let points = Math.min(full || USUAL.points, USUAL.points); points > 0; points -= 1) {
      const top = points > 2 ? own : LONGEST; if (top.headline < floor.headline || top.line < floor.line) continue;
      // The fields were measured with three points. With fewer, the picked word is asked again as well.
      if (points < 3 && 'keyword' in own) { own = {...own, keyword: await wordOf(points)}; if (!own.keyword) continue; }
      const word = 'keyword' in own ? {keyword: Math.min(own.keyword, USUAL.keyword)} : {}; let page = null;
      for (const headline of new Set([USUAL.headline, 42, 37, LEAST.headline].map((length) => Math.min(length, top.headline)))) {
        const whole = await largest(floor.line, top.line, (length) => holds(key, {headline, line: length, ...word, points}));
        if (whole && (!page || worth({headline, line: whole}) > worth(page))) page = {headline, line: whole, ...word, points};
        if (whole >= Math.min(USUAL.line, top.line)) break;
      }
      if (!page) continue;
      const roomy = points < 3 || page.headline >= LEAST.headline && page.line >= LEAST.line;
      if (!best || roomy && worth(page) >= 1.5 * worth(best.page)) best = {page, own, top};
      if (roomy) break;
    }
    if (!best) return {...own, headline: 0, line: 0};
    const {page, top} = best; own = best.own;
    page.headline = await largest(page.headline, top.headline, (length) => holds(key, {...page, headline: length}), true);
    while (page.points >= USUAL.points && page.points < full && await holds(key, {...page, points: page.points + 1})) page.points += 1;
    if ('keyword' in own) page.keyword = await largest(page.keyword, own.keyword, (length) => holds(key, {...page, keyword: length}), true);
    const {points: count, ...rest} = await asDrawn(key, page, Object.keys(page).filter((field) => field !== 'points'));
    return {...own, ...rest, ...(own.points || count < full || !full ? {points: count} : {})};
  };
  const pages = offered.filter((key) => LINES.has(key) && limits[key]);
  for (const key of pages) { limits[key] = await pageOf(key); say(`${key}: ${JSON.stringify(limits[key])}`); }
  // Type that grows while a page is empty can break a text shorter than the longest, so these are tried inside their limits as well.
  const broken = [];
  for (const [count, cards] of Map.groupBy(pages, (key) => limits[key].points ?? most[key])) for (const [y, whole] of INSIDE.line.entries()) for (const [x, headline] of INSIDE.headline.entries()) for (const [letters, paragraph] of Object.entries(PARAGRAPHS)) {
    const text = grown(paragraph, 'steps', {headline, line: whole, points: count}), size = {headline: sizeOf('headline', text), line: sizeOf('line', text)}, inside = cards.filter((key) => size.headline <= limits[key].headline && size.line <= limits[key].line);
    const faulty = inside.length ? [...await look(inside, text)].filter(([, {is}]) => is === 'faulty') : [], keys = faulty.map(([key]) => key), others = keys.length ? await look(keys, grown(swapped(paragraph), 'steps', {headline, line: whole, points: count})) : null;
    for (const [key, {by}] of faulty) broken.push({key, letters, x, y, size, count, by, again: others.get(key).is === 'faulty'});
  }
  for (const {key, letters, x, y, size, count, by, again} of broken) {
    // A fault that neither other words of this length show, nor other letters here or one step away, comes from the words of that one text. No length would mend it.
    const alone = !again && !broken.some((other) => other.key === key && other.letters !== letters && Math.abs(other.x - x) + Math.abs(other.y - y) < 2), field = size.headline > USUAL.headline ? 'headline' : 'line';
    if (!alone && size.headline <= limits[key].headline && size.line <= limits[key].line) {
      // Clean one step before, broken here: the end is looked for between the two.
      const step = field === 'line' ? y : x, there = {...limits[key], headline: INSIDE.headline[x], line: INSIDE.line[y], points: count};
      limits[key] = {...limits[key], [field]: await largest(INSIDE[field][step - 1] ?? 1, size[field] - 1, (length) => holds(key, {...there, [field]: length}))};
    }
    if (alone) say(`${key}: these words alone break inside its room, ${by}`);
    notes.push({key, field: alone ? 'letters' : 'inside', form: 'steps', best: JSON.stringify({...size, points: count}), is: 'faulty', by});
  }
  /** Every part at its longest at once. */
  const cornerOf = async (key) => {
    const own = limits[key], fields = TEXT_FIELDS.filter((field) => field in own); let now = own, found = await breaks(key, now);
    // What the engine refuses by itself needs no number: it is asked again just inside its own rule.
    for (let turn = 0; found?.is === 'refused' && turn < 40; turn += 1) { now = tightened(now, fields); found = await breaks(key, now); }
    if (!found) return own;
    // Most lists have three or four points, so a long list gives up points before every list gives up words.
    let top = own; if ((own.points ?? most[key]) > USUAL.points) { top = {...own, points: USUAL.points}; if (await holds(key, top)) return top; }
    // They break one another. Parts as long as most people write them come first, and then each grows as far as the others let it.
    now = {...top, ...Object.fromEntries(fields.map((field) => [field, Math.min(own[field], USUAL[field])]))};
    for (let turn = 0; turn < 40 && (found = await breaks(key, now)); turn += 1) { const atFault = fields.filter((field) => found.is !== 'refused' && found.fields?.includes(field)); now = tightened(now, atFault.length ? atFault : fields); }
    for (const field of fields) now = {...now, [field]: await largest(now[field], own[field], (length) => holds(key, {...now, [field]: length}), true)};
    return asDrawn(key, now, fields.filter((field) => now[field] !== own[field]));
  };
  for (const key of offered) if (Object.keys(limits[key] ?? {}).some((field) => field !== 'points')) { const before = JSON.stringify(limits[key]); limits[key] = await cornerOf(key); if (JSON.stringify(limits[key]) !== before) say(`${key}: ${before} together ${JSON.stringify(limits[key])}`); }
  return {limits, notes, absent: keys.filter((key) => !offered.includes(key))};
}

/** Where cards are tried: the first scene for most, the last one for an ending, and a project without captions for the two moves that need the caption's place. */
export function placesFor(style, keys) {
  const ending = (key) => /^(glide-)?(comment|follow)$/.test(key), bareOnly = (key) => style !== 'magazine-interview' && /^arabic-type:(redacted-stamp|echo-stack)$/.test(key);
  return [
    {options: {}, keys: keys.filter((key) => !ending(key) && !bareOnly(key))},
    ...['comment', 'follow'].map((kind) => ({options: {scene: 'process-2', ending: kind}, keys: keys.filter((key) => ending(key) && key.endsWith(kind))})),
    {options: {captions: false}, keys: keys.filter(bareOnly)},
  ].filter(({keys: some}) => some.length);
}

/** Measures these cards, or every card this style offers. The scenes are long, so time never stops a text from growing. */
export async function measureStyle(editor, style, keys = null, {say = () => {}, font} = {}) {
  const all = {limits: {}, notes: [], absent: []};
  await editor.show(style, {font});
  for (const place of placesFor(style, keys ?? await editor.ask('keys'))) {
    await editor.show(style, {...place.options, font, seconds: LONG}); await editor.ask('write', TEXTS['steps-m'], {}, bare(place.keys));
    const offered = (await editor.ask('cards')).filter(({key, section}) => place.keys.includes(key) && !heldBack(style, key, section)).map(({key}) => key);
    const {limits, notes, absent} = await measureCards(editor, style, offered, say); Object.assign(all.limits, limits); all.notes.push(...notes); all.absent.push(...absent);
  }
  return all;
}

/** The middle sentences first: a card is used once, on the first of them it can draw. */
const SENTENCES = [...['m', 's', 'l'].flatMap((size) => ['steps', 'pair', 'score', 'plain'].map((form) => [`${form}-${size}`, TEXTS[`${form}-${size}`]])), ...Object.entries(NAMED)];
/** Thirty letters and the sign: the longest name an account can have. */
const LONGEST_NAME = '@example_creator_with_long_name';

/** One card and the same part of the video, and how far apart they are. What WebGL draws in the preview comes a moment after the words, and the wall may still move, so a difference counts when it stays. */
export async function sideBySide(editor, key, rest = 1500) {
  await editor.ask('bare', true);
  try {
    for (let turn = 0; ; turn += 1) {
      const at = await editor.ask('windows', key), card = await editor.picture(at.card, WIDE), video = await editor.picture(at.preview, WIDE), off = await editor.ask('differ', card, video);
      if (!apartInPicture(off).length || turn === 6) return {off, pictures: [card, video]};
      await new Promise((done) => setTimeout(done, rest));
    }
  } finally { await editor.ask('bare', false); }
}

/** The longest list a text of the check has, and the seconds of a scene in which no word is short of time. */
const MANY = 6, LONG = 12;
/** The fullest text this card takes in this place, for each kind of letters it writes: every part at its limit, as many points as it draws, in the first form that suits it. Null where none fits. */
export function fullestFor(edit, target, key) {
  const card = CARDS.find((one) => one.key === key), share = letterShare(edit), limit = Object.fromEntries(Object.entries(ownLimits(edit.style, [key])[key]).map(([field, most]) => [field, field === 'points' ? most : Math.floor(most * share)]));
  const placed = ({text, choice}) => placeCard(edit, target, card, parseContent(text, choice)), first = (paragraph) => {
    for (const form of FORMS.headline) for (let points = limit.points ?? MANY; points; points -= 1) for (const room of ROOM) { const full = fullest(paragraph, form, limit, points, room); if (placed(full).ok) return full; }
    return null;
  };
  // Some moves join Arabic letters or write them from the right, and an English word is not theirs to draw.
  return Object.entries(PARAGRAPHS).filter(([, {headline}]) => placed({text: headline}).why?.need?.ask !== 'arabic-word').map(([name, paragraph]) => [name, first(paragraph)]);
}

/**
 * Checks every card of one style: its picture with each of the fourteen sentences, one click on it, compared with what the video shows after it, and last its picture and a click with the
 * fullest text it takes, in three kinds of letters. A card that holds less than all of them say gets a text it can hold, and a card nothing fits is a fault, so none passes unseen.
 * The ending that shows the account is judged a second time, with the longest name.
 * `sheet` gets a picture of the whole wall for each middle sentence.
 */
export async function checkStyle(editor, style, keys, {say = () => {}, sheet = null, font} = {}) {
  const faults = [], judged = [], clicks = [], used = new Set(), seen = new Set(), at = (card) => ({style, card, ...(font ? {font: true} : {})});
  const fault = (card, sentence, found) => faults.push({style, card, sentence, ...found}), keep = (sentence, verdict) => { judged.push(verdict); for (const found of verdict.faults) fault(verdict.card, sentence, found); };
  for (const {options, keys: here} of placesFor(style, keys).flatMap((place) => place.options.ending === 'follow' ? [place, {...place, options: {...place.options, handle: LONGEST_NAME}}] : [place])) {
    await editor.show(style, {...options, font});
    /** Judges the cards that are on the wall with these words. */
    const look = async (sentence, text) => {
      const wall = await editor.picture(await editor.ask('wall'), WALL), cards = (await editor.ask('cards', wall)).filter(({key}) => here.includes(key)).map((card) => ({...card, drawn: standing(card.drawn)}));
      for (const {key, why, drawn, words} of cards) {
        seen.add(key);
        if (why?.crash) fault(key, sentence, {kind: 'crash', by: 0, text: [why.detail]});
        if (!why) keep(sentence, judge(at(key), drawn, words, text, promisedBy(key, words, options.handle)));
      }
      return {wall, cards};
    };
    const click = async (key, card, sentence, text) => {
      const {ms, same, late, refused, drawn} = await editor.ask('click', key);
      if (refused) return fault(key, sentence, {kind: 'refused', by: 0, text: [JSON.stringify(refused)]});
      if (late) fault(key, sentence, {kind: 'late', by: 0, text: ['the preview did not finish the scene in twenty seconds']});
      if (!same) fault(key, sentence, {kind: 'another scene', by: 0, text: []});
      const {off, pictures} = await sideBySide(editor, key), video = await editor.ask('video', await editor.picture(await editor.ask('frame'), FRAME));
      for (const found of [...onCaption(drawn), ...moved(card, drawn), ...apartInPicture(off)]) fault(key, sentence, found);
      keep(sentence, judgeVideo(at(key), standing(video), text));
      clicks.push({style, card: key, sentence, ms, off, pictures});
      if (!await editor.ask('back')) fault(key, sentence, {kind: 'no way back', by: 0, text: []});
    };
    const errors = async (sentence) => { for (const message of await editor.ask('errors')) fault('', sentence, {kind: 'error', by: 0, text: [message]}); };
    // Outside the first place only the cards that belong there are on the wall: the rest was seen already.
    const only = options.ending || options.captions === false ? ownLimits(style, here) : undefined;
    const visit = async (sentence, text) => {
      await editor.ask('write', text, {}, only);
      if (!seen.size) for (const found of leaning(await editor.ask('page'))) fault('', sentence, found);
      const {wall, cards} = await look(sentence, text);
      if (sheet && sentence.endsWith('-m')) await sheet(`${style}-${sentence}${options.ending ? `-${options.ending}` : options.captions === false ? '-bare' : ''}${options.handle ? '-long' : ''}`, wall);
      for (const {key, drawn} of cards.filter(({key, why}) => !why && !used.has(key))) { used.add(key); await click(key, drawn, sentence, text); }
      await errors(sentence);
    };
    for (const [sentence, text] of SENTENCES) await visit(sentence, text);
    for (const [sentence, text] of Object.entries(SHORTEST)) if (here.some((key) => !used.has(key))) await visit(sentence, text);
    for (const key of here) if (!used.has(key)) fault(key, '', {kind: 'never used', by: 0, text: [seen.has(key) ? 'no text of the check fits this card' : 'this card is not on the wall']});
    await editor.show(style, {...options, font, seconds: LONG}); const edit = checkEdit(editor.manifest, style, {...options, font, seconds: LONG}), target = {kind: 'scene', id: options.scene ?? 'process'};
    for (const key of here) if (used.has(key)) for (const [name, full] of fullestFor(edit, target, key)) {
      const sentence = `fullest ${name}`;
      if (!full) { fault(key, sentence, {kind: 'never full', by: 0, text: ['no text as long as its limits fits this card']}); continue; }
      await editor.ask('write', full.text, full.choice, ownLimits(style, [key]));
      const {cards} = await look(sentence, full.text), card = cards.find((one) => one.key === key && !one.why);
      // The longest text reaches the farthest, and only the video has captions and the creator's own film beside it.
      if (card) await click(key, card.drawn, sentence, full.text); else fault(key, sentence, {kind: 'never full', by: 0, text: ['the tab refuses what its limits allow']});
    }
    await errors('fullest');
    const {cards: canvases, lost} = await editor.ask('gl');
    if (canvases || lost) fault('', '', {kind: 'webgl', by: canvases || lost, text: [`${canvases} in cards, ${lost} lost`]});
    say(`${options.handle ? 'follow with a long name' : options.ending ?? (options.captions === false ? 'without captions' : 'cards')}: ${used.size} used, ${faults.length} faults`);
  }
  return {faults, judged, clicks};
}

/** The film and paper looks draw on the picture card by card: a flat twin in the card, the real layer in the video. Two shapes tell whether a twin has drifted. */
export async function checkLooks(editor, style) {
  const faults = [];
  for (const look of ['film', 'paper']) {
    await editor.show(style, {look}); await editor.ask('write', TEXTS['steps-m']);
    for (const key of ['process', 'statement']) {
      const {late, drawn, refused} = await editor.ask('click', key), fault = (found) => faults.push({style, card: key, sentence: look, ...found});
      if (refused || late) { fault({kind: late ? 'late' : 'refused', by: 0, text: []}); continue; }
      const {off} = await sideBySide(editor, key);
      const card = (await editor.ask('cards')).find((other) => other.key === key).drawn; for (const found of [...moved(card, drawn), ...apartInPicture(off)]) fault(found);
      await editor.ask('back');
    }
  }
  return faults;
}

/**
 * How long a creator waits in this style, in the window he works in and with the cards moving: opening the tab, typing at two speeds, new words in every card in sight, and the slowest
 * click among those cards. Another program can slow a pass down, so the fastest of two counts, and of four where two were slow. Run it with nothing else at work.
 */
export async function measureSpeed(editor, style) {
  const passes = [], fastest = () => Object.fromEntries(Object.keys(passes[0]).map((name) => [name, Math.min(...passes.map((pass) => pass[name]))]));
  for (const words of [' بسرعة', ' اليوم', ' هنا', ' غدًا']) {
    if (passes.length > 1 && !slow(fastest()).length) break;
    await editor.show(style); await editor.ask('write', TEXTS['steps-m']);
    const opened = await editor.ask('opening'); await editor.again(); await editor.ask('listen');
    await editor.type(words, 110); const quick = await editor.ask('heard'), answered = await editor.ask('answered');
    await editor.type(' جدا', 420); const all = [...quick, ...await editor.ask('heard')], clicks = []; await editor.ask('answered');
    for (const key of await editor.ask('usable')) { const {ms, refused} = await editor.ask('click', key); if (!refused) { clicks.push(ms); await editor.ask('back'); } }
    passes.push({...opened, key: quick[quick.length >> 1], typing: Math.max(...all), ...answered, click: Math.max(...clicks)});
  }
  return fastest();
}
