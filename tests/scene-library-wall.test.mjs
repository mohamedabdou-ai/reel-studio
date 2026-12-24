import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {parseContent} from '../engine/src/review-editor/library/content.ts';
import limits from '../engine/src/review-editor/library/limits.json' with {type: 'json'};
import {placeCard} from '../engine/src/review-editor/library/place.ts';
import {arrange, entryFor, mostlyShort, offersFor, unlockLine} from '../engine/src/review-editor/library/wall.ts';
import {dialectIn} from './helpers/dialect.mjs';
import {bundleEngine} from './helpers/engine-bundle.mjs';
import {DRAWN, STYLES, libraryEdit, styleEdit} from './helpers/library-edits.mjs';

const BOTH = {cta: 'خطة', followCard: true}, NONE = new Set();
const at = (edit, i = 1) => ({edit, target: {kind: 'scene', id: edit.scenes[i].id}});
const wall = (edit, text, section = 'own', i = 1) => {
  const content = parseContent(text), base = at(edit, i);
  return arrange(offersFor(base, DRAWN[edit.style] ?? NONE).filter((offer) => offer.section === section).map((offer) => entryFor(base, content, offer, edit.scenes[i])), content, null);
};
const usable = (entries) => entries.filter((entry) => entry.state !== 'waiting');
const THREE = 'رتّب يومك في ثلاث خطوات\nاكتب: كل المهام\nاختر: أهم ثلاث\nابدأ: بالأصعب';
const magazine = () => libraryEdit({style: 'magazine-interview', scenes: [['intro', 240], ['process', 240], ['proof', 240]]});

test('the copy of the drawn families in the test helper is the real table', async () => {
  const {FAMILY_DESIGNS} = await bundleEngine(`export {FAMILY_DESIGNS} from './engine/src/styles/family-designs';`, {ssr: true, media: true, timeline: true});
  assert.deepEqual(Object.fromEntries(Object.entries(DRAWN).map(([style, set]) => [style, [...set].sort()])), Object.fromEntries(Object.entries(FAMILY_DESIGNS).map(([style, designs]) => [style, Object.keys(designs).sort()])));
});

test('a project gets the cards its style draws, the writing moves and the general ones, each once', () => {
  for (const style of STYLES) {
    const edit = styleEdit(style), offers = offersFor(at(edit), DRAWN[style] ?? NONE, {unmeasured: true}), keys = offers.map((offer) => offer.card.key);
    assert.equal(new Set(keys).size, keys.length); assert.equal(new Set(offers.map((offer) => offer.card.name)).size, keys.length, `${style}: two cards share a name`);
    for (const {card, section} of offers) assert.equal(section, card.family === 'arabic-type' ? 'moves' : DRAWN[style]?.has(card.family) || (style === 'grid-glide' && card.family.startsWith('glide-')) || card.family === style ? 'own' : 'general', `${style} ${card.key}`);
  }
});

test('cards that nothing typed can unlock are absent: presenter cards without a presenter, crossing cards over captions, endings elsewhere', () => {
  const has = (edit, key, i = 0) => offersFor(at(edit, i), DRAWN[edit.style] ?? NONE).some((offer) => offer.card.key === key), scenes = [['intro', 150], ['process', 150], ['proof', 150]];
  const filmed = libraryEdit({style: 'liquid-glass', scenes}), graphics = libraryEdit({style: 'liquid-glass', scenes, graphics: true});
  assert.ok(has(filmed, 'statement') && has(filmed, 'count')); assert.ok(!has(graphics, 'statement') && !has(graphics, 'count'));
  assert.ok(!has(filmed, 'arabic-type:redacted-stamp') && !has(filmed, 'arabic-type:echo-stack')); assert.ok(has(graphics, 'arabic-type:redacted-stamp') && has(graphics, 'arabic-type:echo-stack'));
  assert.ok(has(libraryEdit({style: 'magazine-interview', scenes}), 'arabic-type:echo-stack'), 'magazine draws its own');
  const open = libraryEdit({style: 'liquid-glass', scenes, ending: BOTH});
  assert.deepEqual([0, 1, 2].map((i) => [has(open, 'comment', i), has(open, 'follow', i)]), [[false, false], [true, false], [false, true]]);
  const done = libraryEdit({style: 'liquid-glass', scenes: [['intro', 150], ['comment', 150], ['follow', 150]], ending: BOTH});
  assert.deepEqual(offersFor(at(done, 2), DRAWN['liquid-glass']).map((offer) => offer.card.key), ['follow'], 'a complete ending is only replaced by itself');
  const glide = libraryEdit({style: 'grid-glide', scenes, ending: BOTH});
  assert.ok(has({...glide}, 'glide-comment', 1) && !has(glide, 'comment', 1));
});

test('a pair that is not in the measured list is not on the wall', () => {
  const edit = libraryEdit({style: 'magazine-interview', scenes: [['intro', 150], ['process', 150]]}), key = 'route-stops', on = (options) => offersFor(at(edit), DRAWN[edit.style], options).some((offer) => offer.card.key === key);
  const numbers = limits[edit.style], measured = numbers[key];
  try { numbers[key] = {headline: 60}; assert.equal(on(), true); delete numbers[key]; assert.equal(on(), false); assert.equal(on({unmeasured: true}), true); } finally { if (measured) numbers[key] = measured; else delete numbers[key]; }
});

test('the first row answers what was written and brings two cards of a meaning at a time', () => {
  const lead = (text) => usable(wall(magazine(), text)).slice(0, 5).map((entry) => entry.card.group);
  assert.equal(lead('وفّرت 3 ساعات')[0], 'numbers'); assert.equal(lead(THREE)[0], 'steps');
  assert.equal(lead('قارن الطريقتين\nقبل: فوضى كل يوم\nبعد: قائمة واحدة')[0], 'compare'); assert.equal(lead('رتّب يومك اليوم')[0], 'strong');
  for (const text of ['وفّرت 3 ساعات', THREE, 'رتّب يومك اليوم']) {
    const ready = wall(magazine(), text).filter((entry) => entry.state === 'ready').map((entry) => entry.card.group);
    ready.forEach((group, i) => { if (i >= 2 && ready[i - 1] === group && ready[i - 2] === group) assert.ok(ready.slice(i).every((later) => later === group), `three cards of ${group} in a row in ${text}, while another meaning waits`); });
  }
});

test('an ending leads where the video needs one', () => {
  const edit = libraryEdit({style: 'section-deck', scenes: [['intro', 150], ['process', 150], ['proof', 150]], ending: BOTH}), content = parseContent('تابعني للمزيد'), base = at(edit, 2);
  const entries = offersFor(base, DRAWN['section-deck']).map((offer) => entryFor(base, content, offer, edit.scenes[2]));
  assert.equal(arrange(entries, content, 'follow')[0].card.key, 'follow');
});

test('complete cards come first, then cards that miss a line, and waiting cards say what unlocks them', () => {
  const entries = wall(magazine(), 'رتّب يومك اليوم'), states = entries.map((entry) => entry.state), order = ['ready', 'gap', 'waiting'];
  assert.deepEqual(states, [...states].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  const line = unlockLine(entries, 30), reasons = line.split(': ')[1].split(' · ');
  assert.match(line, /^\+\d+ (شكل ينتظر|شكلان ينتظران|أشكال تنتظر|شكلًا ينتظر): /);
  assert.ok(reasons.includes('اكتب رقمًا') && reasons.includes('اكتب نقطتين')); assert.equal(new Set(reasons).size, reasons.length, 'each reason once'); assert.deepEqual(dialectIn(line), []);
  assert.equal(unlockLine(entries.filter((entry) => entry.state === 'ready'), 30), null);
});

test('the shape in the video is marked from the edit, and a click that would change nothing says so', () => {
  const edit = libraryEdit({scenes: [['intro', 150], ['process', 150], ['proof', 150]]});
  assert.deepEqual(wall(edit, THREE).filter((entry) => entry.current).map((entry) => [entry.card.key, entry.same]), [['process', false]]);
  const placed = placeCard(edit, at(edit).target, CARDS.find((card) => card.key === 'process'), parseContent(THREE));
  const entry = entryFor(at(edit), parseContent(THREE), {card: CARDS.find((card) => card.key === 'process'), section: 'own'}, placed.scene);
  assert.deepEqual([entry.current, entry.same], [true, true]);
  assert.equal(entryFor(at(edit), parseContent(THREE), {card: CARDS.find((card) => card.key === 'process'), section: 'own'}, null).current, false);
});

test('one line warns when most of the wall waits for time, and the lengths are one reason', () => {
  const moves = (frames) => wall(libraryEdit({scenes: [['intro', 120], ['process', frames], ['proof', 120]]}), 'رتّب يومك', 'moves');
  assert.equal(mostlyShort(moves(60)), true); assert.equal(mostlyShort(moves(240)), false);
  assert.match(unlockLine(moves(60), 30), /^\+\d أشكال تنتظر: يحتاج من \d\.\d إلى \d\.\d ث$/);
});
