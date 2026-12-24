import test from 'node:test';
import assert from 'node:assert/strict';
import {createDirector, PACE} from '../engine/src/review-editor/library/director.ts';
import {viewOf} from '../engine/src/review-editor/library/hands.ts';
import {createSession} from '../engine/src/review-editor/library/session.ts';
import {playOf} from '../engine/src/review-editor/library/tour.ts';
import {createEditorStore} from '../engine/src/review-editor/store.ts';
import {handClock} from './helpers/library-clock.mjs';
import {DRAWN, libraryEdit, styleEdit} from './helpers/library-edits.mjs';

const TEXT = 'ثلاث خطوات ترتب يومك\nاكتب المهام: في المساء\nابدأ بالأهم\nراجع قبل النوم';
const PROJECT = {plate: {src: 'plate.mp4', width: 1080, height: 1920, segments: []}};

function open({style = 'magazine-interview', text = TEXT, calm = false, edit = styleEdit(style)} = {}) {
  const store = createEditorStore(edit), session = createSession(store), clock = handClock(), drawn = [];
  const director = createDirector({store, session, families: (id) => DRAWN[id] ?? new Set(), clock, calm: () => calm});
  director.project(PROJECT); session.open(); session.write({text});
  const keys = () => director.getState().wall.entries.map((entry) => entry.card.key), usable = () => director.getState().wall.entries.filter((entry) => entry.state !== 'waiting').map((entry) => entry.card.key);
  const plays = (kind) => keys().filter((key) => playOf(director.getState().tour, key) === kind);
  let last = new Map();
  director.subscribe(() => { const {wall} = director.getState(); for (const {card: {key}} of wall?.entries ?? []) { const picture = director.shown(key); if (picture && picture !== last.get(key)) { last.set(key, picture); drawn.push(key); } } });
  return {store, session, director, clock, drawn, keys, usable, plays, card: (key) => director.getState().wall.entries.find((entry) => entry.card.key === key).card};
}
/** Opens with the first `count` usable cards on screen and lets them all be drawn. */
function opened(options = {}, count = 5) {
  const o = open(options);
  o.clock.go(PACE.quiet); const seen = new Set(o.usable().slice(0, count)); o.director.see(seen); o.clock.go(16 * count);
  return {...o, seen};
}

test('a box that was never written in shows the shapes with an example, still, until there are words', () => {
  const {session, director, clock, drawn, plays, usable} = open({text: ''});
  clock.go(PACE.quiet); assert.ok(usable().length > 10); assert.match(director.getState().wall.content.headline, /\p{Script=Arabic}/u);
  director.see(new Set(usable().slice(0, 3))); clock.go(100); assert.equal(drawn.length, 3); clock.go(2000); assert.deepEqual(plays('tour'), [], 'nothing moves behind an empty box');
  session.write({text: TEXT}); clock.go(PACE.quiet); assert.equal(director.getState().wall.content.headline, 'ثلاث خطوات ترتب يومك');
  session.write({text: ''}); clock.go(2000); assert.equal(director.getState().wall.content.headline, 'ثلاث خطوات ترتب يومك', 'the last words stay behind an emptied box');
});

test('the wall is worked out once the words rest, and cards on screen are drawn one a turn in wall order', () => {
  const {director, clock, drawn, usable} = open();
  assert.equal(director.getState().wall, null);
  clock.go(PACE.quiet - 1); assert.equal(director.getState().wall, null); clock.go(1);
  assert.ok(usable().length > 10); assert.deepEqual(drawn, [], 'nothing is on screen yet');
  const seen = usable().slice(0, 4); director.see(new Set([...seen].reverse()));
  assert.deepEqual(drawn, seen.slice(0, 1)); clock.go(16); assert.deepEqual(drawn, seen.slice(0, 2)); clock.go(32); assert.deepEqual(drawn, seen);
});

test('the tour starts a beat after the last card is drawn: three cards, half a second apart, and the next when one ends', () => {
  const {director, clock, plays, usable} = opened();
  assert.deepEqual(plays('tour'), []);
  clock.go(PACE.beforeTour); assert.deepEqual(plays('tour'), usable().slice(0, 1));
  clock.go(499); assert.equal(plays('tour').length, 1); clock.go(1); assert.equal(plays('tour').length, 2); clock.go(2000); assert.deepEqual(plays('tour'), usable().slice(0, 3));
  director.ended(usable()[0]); clock.go(1); assert.deepEqual(plays('tour'), usable().slice(1, 4)); assert.ok(plays('rest').includes(usable()[0]));
});

test('a card drawn during the beat before the tour starts the beat again, and the beat waits for cards on screen', () => {
  const {director, clock, plays, usable, seen} = opened({}, 3);
  clock.go(PACE.beforeTour - 50 - 16); director.see(new Set([...seen, usable()[3]])); clock.go(PACE.beforeTour - 1); assert.deepEqual(plays('tour'), [], 'the page is still drawing');
  clock.go(17); assert.deepEqual(plays('tour'), usable().slice(0, 1));
  const late = open(); late.clock.go(PACE.quiet + 3000); const first = late.usable().slice(0, 3); late.director.see(new Set(first)); late.clock.go(100); assert.deepEqual(late.plays('tour'), [], 'nobody was there to see it');
  late.clock.go(PACE.beforeTour); assert.deepEqual(late.plays('tour'), first.slice(0, 1));
});

test('one card is drawn a turn, also when more scroll in, and a card is never played before it is drawn', () => {
  const {director, clock, plays, usable, drawn, seen} = opened({}, 2), [, , c, d] = usable();
  clock.go(PACE.beforeTour + 600); assert.equal(plays('tour').length, 2); drawn.length = 0; clock.paint = 2000;
  director.see(new Set([...seen, c, d])); assert.deepEqual(drawn, [c]); director.see(new Set([c, d])); assert.deepEqual(drawn, [c], 'the page has not had its turn yet');
  clock.go(1990); assert.deepEqual(plays('tour'), [c]); clock.go(20); assert.deepEqual(drawn, [c, d]); clock.go(1); assert.deepEqual(plays('tour'), [c, d]);
});

test('a key freezes what moves at once; each card is let go when its new words are drawn, and then the tour starts again', () => {
  const {session, director, clock, plays, usable, drawn} = opened();
  clock.go(PACE.beforeTour + 1000); const moving = plays('tour'); assert.equal(moving.length, 3);
  session.write({text: `${TEXT} جيدًا`}); assert.deepEqual(plays('frozen'), moving);
  clock.go(PACE.quiet - 1); session.write({text: `${TEXT} دائمًا`}); clock.go(PACE.quiet - 1); assert.deepEqual(plays('frozen'), moving, 'each key starts the wait again');
  drawn.length = 0; clock.go(1);
  const redrawn = () => new Set(drawn);
  for (let turn = 0; turn < 8; turn++) { assert.ok(plays('frozen').every((key) => !redrawn().has(key)), 'a card with its new words is not left in the middle of a move'); clock.go(16); }
  assert.deepEqual(plays('frozen'), []);
  clock.go(PACE.beforeTour); assert.equal(plays('tour').length, 1); assert.ok(usable().length);
  void director;
});

test('typing between two pieces of the work stops it', () => {
  const {session, director, clock} = open();
  clock.cost = 5; clock.go(PACE.quiet + 8); assert.equal(director.getState().wall, null, 'the wall takes more than one piece');
  session.write({text: 'جملة أخرى تمامًا'}); clock.go(200); assert.equal(director.getState().wall, null);
  clock.go(4000); assert.equal(director.getState().wall.content.headline, 'جملة أخرى تمامًا');
});

test('a click ends the tour and changes only the marks', () => {
  const {session, director, clock, plays, keys, drawn, usable, card} = opened();
  clock.go(PACE.beforeTour + 600); const before = keys(), key = usable()[3]; drawn.length = 0;
  director.stop(); assert.ok(session.use(card(key)).ok);
  clock.go(5000); assert.deepEqual(keys(), before); assert.deepEqual(drawn, []); assert.deepEqual(plays('tour'), []);
  const entry = () => director.getState().wall.entries.find((item) => item.card.key === key);
  assert.equal(entry().current, true); assert.equal(entry().same, true);
  let told = 0; const off = director.subscribe(() => { told++; }); session.closeBar(); assert.equal(told, 0, 'the bar is not on the wall'); off();
  session.back(); assert.equal(entry().current, false); clock.go(5000); assert.deepEqual(plays('tour'), []);
});

test('a gap click and undo keep the order and the tour stopped, redrawing only cards whose id changes', () => {
  const edit = styleEdit('section-deck'); edit.scenes.splice(1, 1); delete edit.transitions;
  const o = open({style: 'section-deck', edit}); o.session.aim({kind: 'gap', from: edit.scenes[0].durationInFrames, to: edit.scenes[1].fromFrame}); o.session.write({text: TEXT});
  o.clock.go(PACE.quiet); const visible = o.usable().slice(0, 3);
  o.director.see(new Set(visible)); o.clock.go(100); const before = o.keys(); o.drawn.length = 0; o.director.stop();
  const ids = visible.map((key) => o.director.shown(key).shot.scene.id), changed = visible.filter((_, i) => ids[i] !== ids[1]);
  assert.ok(o.session.use(o.card(visible[1])).ok); o.clock.go(3000);
  assert.deepEqual(o.keys(), before); assert.deepEqual(o.plays('tour'), []); assert.deepEqual(o.drawn, changed);
  assert.ok(visible.every((key) => o.director.shown(key).shot.scene.id === ids[1]));
  o.drawn.length = 0; o.store.undo(); o.clock.go(3000);
  assert.deepEqual(o.keys(), before); assert.deepEqual(o.plays('tour'), []); assert.deepEqual(o.drawn, changed);
  assert.deepEqual(visible.map((key) => o.director.shown(key).shot.scene.id), ids);
});

test('exchanging a gap card draws the very id and head guide that the click will use', () => {
  const edit = libraryEdit({style: 'layered-speaker', scenes: [['intro', 150, {after: 240}], ['process', 160]]});
  const {director, clock, session, card} = open({edit}), box = {x: 150, y: 340, width: 790, height: 720};
  director.project({...PROJECT, headGuide: {scenes: [{id: 'statement', status: 'ok', box}]}});
  session.step(1); session.write({text: 'رتب يومك'}); director.general(true);
  director.see(new Set(['statement', 'layered-speaker'])); clock.go(1500);
  const first = session.use(card('statement')); assert.ok(first.ok); assert.equal(first.scene.id, 'statement');
  clock.go(1500);
  const drawn = director.shown('layered-speaker').shot, second = session.use(card('layered-speaker'));
  assert.ok(second.ok); assert.equal(second.scene.id, first.scene.id);
  assert.deepEqual(drawn.scene, second.scene); assert.deepEqual(drawn.head, box);
});

test('the presenter in a long gap rests at the most common ready length on the wall', () => {
  const edit = libraryEdit({scenes: [['intro', 150, {after: 300}], ['process', 160]]});
  const {session, director, clock} = open({edit});
  session.step(1); session.write({text: 'خطة اليوم\nاكتب: كل المهام\nاختر: أهم ثلاث\nابدأ: بالأصعب'}); clock.go(1500);
  const gap = session.getState().target, entries = director.getState().wall.entries;
  const rows = ['statement', 'process', 'checklist:blueprint'].map((key) => entries.find((e) => e.card.key === key));
  assert.deepEqual(rows.map((e) => e.placed.scene.durationInFrames), [90, 120, 120]);
  assert.equal(viewOf(edit, gap, rows), 246, 'the 120-frame scene rests 96 frames into the gap');
  assert.equal(viewOf(edit, gap, rows.slice(0, 1)), 222, 'a 90-frame scene rests at frame 72');
  assert.equal(viewOf(edit, gap), 150, 'the arrow still seeks to the beginning of the gap');
});

test('a card that scrolls in is drawn and tours once; one that scrolls away gives up its place', () => {
  const {director, clock, plays, usable, drawn} = opened({}, 3);
  clock.go(PACE.beforeTour + 1000); const [a, b, c, d] = usable(); assert.deepEqual(plays('tour'), [a, b, c]);
  director.see(new Set([b, c, d])); assert.deepEqual(plays('tour'), [b, c]); clock.go(1000); assert.ok(drawn.includes(d)); assert.deepEqual(plays('tour'), [b, c, d]);
  for (const key of [b, c, d]) director.ended(key);
  director.see(new Set([a, b, c, d])); clock.go(3000); assert.deepEqual(plays('tour'), [], 'each has had its turn with these words');
});

test('an emptied box keeps the last wall and asks for nothing', () => {
  const {session, director, clock, plays} = opened(), {wall} = director.getState();
  clock.go(PACE.beforeTour); assert.equal(plays('tour').length, 1);
  session.write({text: '  '}); clock.go(5000); assert.equal(director.getState().wall, wall); assert.deepEqual(plays('tour'), []);
  session.write({text: 'عادت الكلمات'}); clock.go(PACE.quiet); assert.equal(director.getState().wall.content.headline, 'عادت الكلمات');
});

test('another target is answered at once, not after the pause of typing', () => {
  const {session, director, clock, store} = opened(), before = director.getState().wall;
  session.step(1); clock.go(1); const {wall} = director.getState();
  assert.notEqual(wall, before); assert.equal(session.getState().target.id, store.getSnapshot().manifest.scenes[1].id);
  assert.ok(wall.entries.some((entry) => entry.placed.ok && entry.placed.scene.id === session.getState().target.id));
});

test('the same words at another target are another wall, and every card has its turn again', () => {
  const {session, director, clock, plays, usable, seen} = opened();
  clock.go(PACE.beforeTour + 1200); for (const key of plays('tour')) director.ended(key);
  session.step(1); session.write({text: TEXT}); clock.go(PACE.quiet + 16 * seen.size + PACE.beforeTour + 20); assert.deepEqual(plays('tour'), usable().filter((key) => seen.has(key)).slice(0, 1));
});

test('a card that lost the number it draws rests with its last picture and never plays it', () => {
  const {session, director, clock, keys, plays} = open({text: 'وفّرت 3 ساعات'}), key = 'figures:counter', played = new Set();
  clock.go(PACE.quiet); director.see(new Set(keys())); clock.go(16 * keys().length); assert.ok(director.shown(key));
  session.write({text: 'وفّرت ساعات'}); clock.go(PACE.quiet + 16 * keys().length + PACE.beforeTour);
  for (let i = 0; i < 80; i++) { clock.go(600); for (const name of plays('tour')) { played.add(name); director.ended(name); } }
  const ready = director.getState().wall.entries.filter((entry) => entry.state === 'ready').map((entry) => entry.card.key); assert.ok(ready.length > 5 && !ready.includes(key));
  assert.deepEqual([...played].sort(), [...ready].sort());
});

test('words that come back within the pause let the frozen cards go, and the tour goes on where it was', () => {
  const {session, director, clock, plays, usable, drawn} = opened();
  clock.go(PACE.beforeTour + 600); director.ended(usable()[0]); const rested = usable()[0]; clock.go(600); const moving = plays('tour');
  drawn.length = 0; session.write({text: `${TEXT}!`}); clock.go(100); assert.deepEqual(plays('frozen'), moving);
  session.write({text: TEXT}); assert.deepEqual(plays('frozen'), []); clock.go(PACE.beforeTour + 2000);
  assert.deepEqual(drawn, []); assert.ok(plays('tour').length > 0); assert.ok(!plays('tour').includes(rested), 'it has had its turn with these words');
});

test('after a click a change of filter lets in only the cards that have not played', () => {
  const {session, director, clock, plays, usable, card, seen} = opened();
  clock.go(PACE.beforeTour + 1200); const played = plays('tour'); assert.equal(played.length, 3);
  director.stop(); session.use(card(usable()[0])); clock.go(3000); assert.deepEqual(plays('tour'), []);
  director.see(new Set([...seen, usable()[5]])); clock.go(3000); assert.deepEqual(plays('tour'), [], 'scrolling does not start it again');
  director.again(); clock.go(3000); assert.ok(plays('tour').length > 0); assert.ok(plays('tour').every((key) => !played.includes(key)));
});

test('an opened list of waiting cards shows each shape, drawn after the usable ones and never touring', () => {
  const {director, clock, keys, plays} = open({text: 'جملة واحدة واضحة'});
  clock.go(PACE.quiet); const waits = () => director.getState().wall.entries.filter((entry) => entry.section === 'own' && entry.state === 'waiting').map((entry) => entry.card.key);
  director.see(new Set(keys())); clock.go(16 * keys().length); assert.ok(waits().length > 3); assert.ok(waits().every((key) => director.shown(key) === null));
  director.waiting('own'); clock.go(16 * keys().length + 200); const bare = waits().filter((key) => !director.shown(key)); assert.deepEqual(bare.filter((key) => key !== 'kinetic-text'), []);
  clock.go(20_000); assert.ok(waits().every((key) => !plays('tour').includes(key)));
  assert.equal(director.getState().waiting, 'own'); director.waiting(null); assert.equal(director.getState().waiting, null);
});

test('an example that cannot be drawn leaves its card without a picture, and is not tried again and again', () => {
  const {director, clock, keys} = open({text: 'جملة واحدة واضحة'}), key = 'figures:counter', entry = () => director.getState().wall.entries.find(({card}) => card.key === key);
  clock.go(PACE.quiet); director.see(new Set(keys())); director.waiting('own'); clock.go(16 * keys().length + 400); assert.ok(director.shown(key));
  const {why} = entry().placed; director.failed(key); assert.equal(director.shown(key), null, 'no hole in the opened list'); assert.deepEqual(entry().placed.why, why, 'it still says what unlocks it');
  director.still('data:image/jpeg;base64,again'); clock.go(20_000); assert.equal(director.shown(key), null);
});

test('a card that could wait and now can be used never shows its example as if it were the scene', () => {
  const {director, clock, keys, session} = open({text: 'جملة واحدة واضحة'}), key = 'figures:counter';
  clock.go(PACE.quiet); director.see(new Set(keys())); director.waiting('own'); clock.go(16 * keys().length + 400); assert.ok(director.shown(key));
  session.write({text: 'وفّرت 3 ساعات'}); clock.go(PACE.quiet); const entry = director.getState().wall.entries.find((item) => item.card.key === key); assert.equal(entry.state, 'ready');
  assert.ok(!director.shown(key) || JSON.stringify(director.shown(key).shot.scene.data).includes('وفّرت')); clock.go(16 * keys().length); assert.match(JSON.stringify(director.shown(key).shot.scene.data), /وفّرت/);
});

test('changing one line of the edit keeps every entry that says the same, so only the marked cards are drawn again on the page', () => {
  const {session, director, clock, card, usable} = opened(), before = director.getState().wall.entries, key = usable()[2];
  director.stop(); session.use(card(key)); clock.go(1); const after = director.getState().wall.entries;
  assert.deepEqual(after.filter((entry, i) => entry !== before[i]).map((entry) => entry.card.key).filter((name) => name !== key && !before.find((entry) => entry.card.key === name).current), []);
});

test('the creator\'s frame is given only to the cards that show him, and only they are drawn again', () => {
  const {director, clock, drawn, keys} = open({style: 'section-deck'});
  clock.go(PACE.quiet); director.see(new Set(keys())); clock.go(16 * keys().length); drawn.length = 0;
  director.still('data:image/jpeg;base64,AA'); clock.go(16 * keys().length);
  const showing = director.getState().wall.entries.filter((entry) => entry.placed.ok && entry.placed.scene.layout !== 'takeover').map((entry) => entry.card.key);
  assert.ok(showing.length > 0 && showing.length < keys().length); assert.deepEqual([...drawn].filter((key) => !showing.includes(key)), []); assert.ok(showing.every((key) => director.shown(key).still));
});

test('a change elsewhere in the video works the wall out again and draws only what looks different', () => {
  const {store, director, clock, drawn, seen} = opened(), edit = store.getSnapshot().manifest;
  drawn.length = 0;
  store.apply({...edit, captions: {...edit.captions, words: edit.captions.words.map((word, i) => (i ? word : {...word, text: 'بداية'}))}}, 'caption', {coalesce: false});
  clock.go(PACE.quiet + 200); assert.deepEqual(drawn.filter((key) => key !== 'kinetic-text'), []);
  store.apply({...store.getSnapshot().manifest, digits: 'arabic-indic'}, 'digits', {coalesce: false}); clock.go(PACE.quiet + 200);
  assert.deepEqual(new Set(drawn.filter((key) => seen.has(key))), seen, 'the digits stand in every picture');
  void director;
});

test('the general shapes are worked out when they are opened, and the tour goes on', () => {
  const {director, clock, plays, keys} = opened({style: 'grid-glide', text: 'رتّب يومك قبل أن يبدأ'}), before = keys();
  clock.go(PACE.beforeTour + 100); const moving = plays('tour'); assert.ok(moving.length);
  assert.ok(director.getState().wall.entries.every((entry) => entry.section !== 'general'));
  director.general(true); clock.go(50); assert.ok(keys().length > before.length); assert.deepEqual(plays('tour').slice(0, 1), moving.slice(0, 1));
  director.general(false); clock.go(50); assert.deepEqual(keys(), before);
  director.stop(); director.general(true); clock.go(5000); assert.deepEqual(plays('tour'), [], 'what ended the tour still holds');
});

test('nothing plays by itself for who asked for less motion or while the preview plays, but a card pointed at does', () => {
  const {director, clock, plays, usable} = opened({calm: true});
  clock.go(5000); assert.deepEqual(plays('tour'), []);
  director.hover(usable()[1]); assert.deepEqual(plays('loop'), [usable()[1]]); director.hover(null); assert.deepEqual(plays('loop'), []);
});

test('closing the tab leaves no work behind', () => {
  const {director, session, clock} = open();
  clock.go(PACE.quiet); const {wall} = director.getState(); director.close(); session.write({text: 'بعد الإغلاق'}); clock.go(5000); assert.equal(director.getState().wall, wall);
  const closed = (until) => { const o = opened(); until(o); assert.ok(o.clock.pending() > 0); o.director.close(); return o.clock.pending(); };
  assert.equal(closed(({session: s}) => s.write({text: 'كلمات جديدة'})), 0, 'the answer to a key'); assert.equal(closed(({director: d, usable}) => d.see(new Set(usable()))), 0, 'drawing');
  assert.equal(closed(() => {}), 0, 'the beat before the tour'); assert.equal(closed(({clock: c}) => c.go(PACE.beforeTour + 10)), 0, 'the next card of the tour');
});

test('a card that cannot be drawn with these words waits for shorter ones, and is tried again with the next', () => {
  const {session, director, clock, usable, drawn} = opened(), key = usable()[1], entry = () => director.getState().wall.entries.find(({card}) => card.key === key);
  clock.go(PACE.beforeTour + 600); const before = usable();
  director.failed(key);
  assert.equal(entry().state, 'waiting'); assert.deepEqual({kind: entry().placed.why.kind, long: entry().placed.why.long, crash: entry().placed.why.crash}, {kind: 'refused', long: true, crash: true});
  assert.equal(director.shown(key), null, 'an empty picture is not shown'); assert.equal(usable().length, before.length - 1);
  director.failed(key); director.failed('no such card'); assert.equal(entry().state, 'waiting');
  drawn.length = 0; session.write({text: `${TEXT} جيدًا`}); clock.go(PACE.quiet);
  assert.notEqual(entry().state, 'waiting'); assert.equal(director.shown(key), null, 'the picture that failed is not shown again while its new words are drawn');
  clock.go(200); assert.ok(drawn.includes(key)); assert.ok(director.shown(key));
});

test('a failure of the last words does not put a card aside that already has new ones to draw', () => {
  const {session, director, clock, usable} = opened(), key = usable()[3], entry = () => director.getState().wall.entries.find(({card}) => card.key === key);
  session.write({text: `${TEXT} جيدًا`}); clock.go(PACE.quiet); director.failed(key);
  assert.notEqual(entry().state, 'waiting'); assert.equal(director.shown(key), null); clock.go(200); assert.ok(director.shown(key));
});

test('a click on a card that still shows other words is made when the card shows the words in the box, and only if it can still be used', () => {
  const {session, director, clock, usable, drawn} = opened(), made = [], click = (key) => director.when(key, () => made.push(key)), [first, second, third] = usable();
  click(first); assert.deepEqual(made, [first], 'a card that is up to date is used at once');
  session.write({text: `${TEXT} دائمًا`}); clock.go(20); click(second); assert.deepEqual(made, [first], 'its picture is of the words before'); drawn.length = 0;
  clock.go(1); assert.equal(drawn[0], second, 'nobody types any more, so the wall answers now, and this card is drawn first'); assert.deepEqual(made, [first], 'the page has not shown it yet');
  clock.go(16); assert.deepEqual(made, [first, second]); clock.go(5000); assert.deepEqual(made, [first, second], 'once');
  session.write({text: `${TEXT} كل يوم`}); click(second); click(third); clock.go(200); assert.deepEqual(made.slice(2), [third], 'the last click counts');
  session.write({text: TEXT}); click(first); session.write({text: `${TEXT} غدًا`}); clock.go(1000); assert.deepEqual(made.slice(3), [], 'words typed after the click take it back');
});

test('a click on a card that the new words leave short of a line, or that they cannot fill, puts nothing in the video', () => {
  const {session, director, clock, usable} = opened({}, 40), made = [], entry = (key) => director.getState().wall.entries.find(({card}) => card.key === key), click = (key) => director.when(key, () => made.push(key));
  assert.ok(['process', 'checklist:blueprint', 'statement'].every((key) => usable().includes(key)));
  session.write({text: 'رتّب يومك\nاكتب المهام\nابدأ بالأهم'}); click('process'); clock.go(1000); assert.equal(entry('process').state, 'gap'); assert.deepEqual(made, [], 'he has not seen the empty line');
  click('process'); assert.deepEqual(made, ['process'], 'now he has');
  session.write({text: 'رتّب يومك غدًا\nاكتب المهام\nابدأ بالأهم'}); click('process'); clock.go(1000); assert.deepEqual(made, ['process', 'process'], 'the card he clicked on lacked the same line');
  session.write({text: 'رتّب يومك'}); click('process'); clock.go(1000); assert.equal(entry('process').state, 'waiting'); assert.equal(made.length, 2); click('process'); clock.go(1000); assert.equal(made.length, 2, 'a card that waits is not used');
  // The wall has answered already, and this card still shows the picture of three points.
  session.write({text: TEXT}); clock.go(5000); session.write({text: 'رتّب يومك\nاكتب المهام\nابدأ بالأهم'}); clock.go(PACE.quiet + 1); assert.equal(entry('process').state, 'gap');
  assert.ok(JSON.stringify(director.shown('process').shot.scene.data).includes('راجع قبل النوم')); click('process'); clock.go(1000); assert.equal(made.length, 2, 'the picture he clicked on lacked nothing');
  click('process'); assert.equal(made.length, 3, 'now he sees the empty line');
});

test('a click that waits is forgotten when its card leaves the screen', () => {
  const {session, director, clock, usable, seen} = opened(), made = [], [, second] = usable();
  session.write({text: `${TEXT} دائمًا`}); director.when(second, () => made.push(second)); director.see(new Set([...seen].filter((key) => key !== second))); clock.go(1000);
  director.see(seen); clock.go(1000); assert.deepEqual(made, []); director.when(second, () => made.push(second)); assert.deepEqual(made, [second]);
});

test('typing back to the displayed words cancels a click held for different words', () => {
  const {director, session, clock, card, store} = opened({}, 40);
  session.write({text: 'عنوان جديد'});
  director.when('statement', () => session.use(card('statement')));
  assert.equal(store.getSnapshot().dirty, false);
  session.write({text: TEXT}); clock.go(1500);
  assert.equal(store.getSnapshot().dirty, false, 'returning to the old wall must not release the click');
});

test('the card in the video can be used again as soon as the words change, and an example is never put in it', () => {
  const {session, director, clock, usable, card} = opened({}, 40), made = [], use = (key) => director.when(key, () => { made.push(session.getState().draft.text); session.use(card(key)); }), key = usable()[1];
  use(key); assert.equal(made.length, 1); use(key); assert.equal(made.length, 1, 'the video shows it already');
  session.write({text: `${TEXT} دائمًا`}); use(key); clock.go(1000); assert.deepEqual(made.slice(1), [`${TEXT} دائمًا`]);
  const blank = open({text: ''}); blank.clock.go(PACE.quiet); blank.director.see(new Set(blank.usable())); blank.clock.go(1000); const shown = []; blank.session.write({text: 'رتّب يومك'});
  blank.director.when('statement', () => shown.push(blank.director.shown('statement').shot.scene.data.title)); assert.deepEqual(shown, []); blank.clock.go(1000); assert.deepEqual(shown, ['رتّب يومك']);
});

test('a card that fails while the general shapes are being worked out takes nothing down with it', () => {
  for (const cost of [0, 3]) {
    const {director, clock, usable, keys} = opened({style: 'grid-glide', text: 'رتّب يومك قبل أن يبدأ'}), [key] = usable(), before = keys().length;
    clock.cost = cost; director.general(true); if (cost) clock.go(1);
    director.failed(key); clock.cost = 0; clock.go(500);
    assert.equal(director.getState().wall.entries.find((entry) => entry.card.key === key).state, 'waiting'); assert.ok(keys().length > before);
  }
});

test('a place where nobody wrote and nothing is said shows the shapes with the example, not with the words of the place before', () => {
  const edit = libraryEdit({style: 'magazine-interview', scenes: [['intro', 150], ['process', 150, {after: 120}], ['proof', 180]]}); edit.captions.words = edit.captions.words.filter((word) => word.endMs < 9800 || word.startMs > 14200);
  const {session, director, clock, plays, usable} = opened({edit}); session.step(1); session.step(1);
  assert.equal(session.getState().target.kind, 'gap'); assert.equal(session.getState().draft.text, ''); const {wall: last} = director.getState();
  clock.go(1); const {wall} = director.getState(); assert.notEqual(wall, last); assert.notEqual(wall.content.headline, 'ثلاث خطوات ترتب يومك'); assert.ok(usable().length > 10);
  assert.ok(wall.entries.filter(({placed}) => placed.ok).every(({placed}) => placed.scene.fromFrame === 300), 'at the length of this place'); clock.go(5000); assert.deepEqual(plays('tour'), []);
  session.write({text: 'كلمات هنا'}); clock.go(PACE.quiet); session.write({text: ''}); clock.go(5000); assert.equal(director.getState().wall.content.headline, 'كلمات هنا', 'a box he emptied keeps its last wall');
});

test('a closed tab does nothing with what is told to it later', () => {
  const {director, clock, store, usable} = opened(), [key] = usable(), told = []; clock.go(PACE.beforeTour + 100); director.close(); const state = director.getState(); director.subscribe(() => told.push(1));
  for (const late of [() => director.still('data:image/jpeg;base64,AA'), () => director.still(null), () => director.project({plate: null}), () => director.see(new Set(usable())), () => director.hover(key), () => director.ended(key), () => director.failed(key), () => director.when(key, () => told.push(2)), () => director.again(), () => director.general(true), () => director.waiting('own'), () => director.stop(), () => store.seek(10)]) { late(); assert.equal(clock.pending(), 0, String(late)); }
  clock.go(9000); assert.deepEqual(told, []); assert.equal(director.getState(), state);
});
