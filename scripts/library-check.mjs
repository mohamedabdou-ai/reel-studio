// The browser check of the editor's scene library: every card of every style, as the tab draws it and as the video shows it after a click.
// Run it before a release, and whenever a card or a design changes. It needs any prepared project with a recording of twenty-four seconds or
// more; the edit is changed in memory only and never saved.
import path from 'node:path';
import {existsSync, writeFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import './lib/project-tmp.mjs';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {LETTER} from '../engine/src/review-editor/library/letters.ts';
import known from '../engine/src/review-editor/library/limits.json' with {type: 'json'};
import {slow, unused} from './lib/library-check-judge.mjs';
import {limitsFile, renewed} from './lib/library-check-limits.mjs';
import {checkLooks, checkStyle, measureSpeed, measureStyle, openEditor} from './lib/library-check-run.mjs';
import {parseArgs, ROOT} from './lib/media.mjs';

const USAGE = `Usage: node scripts/library-check.mjs --project Projects/<slug>/edit.json [--styles a,b] [--cards key,key] [--font "Cairo" | --limits] [--browsers 1|2|3] [--out state/library-check]
  --font     check with this font in place of each style's own
  --limits   first measure how much text each card holds and write engine/src/review-editor/library/limits.json (a quarter of an hour or more for each style)
  --browsers how many work together, three if not said; fewer on a computer that is short of memory`;
const LIMITS = path.join(ROOT, 'engine/src/review-editor/library/limits.json');

const args = parseArgs(process.argv.slice(2), {out: 'state/library-check'});
const list = (name, all) => {
  if (args[name] === undefined) return null;
  const asked = String(args[name]).split(',').filter(Boolean), strange = asked.filter((item) => !all.includes(item));
  if (!asked.length || strange.length) { console.error(`--${name}: ${strange.join(', ') || 'nothing named'}. Known: ${all.join(', ')}`); process.exit(1); }
  return asked;
};
if (typeof args.project !== 'string' || (args.font !== undefined && args.limits)) { console.error(USAGE); process.exit(1); }
const styles = list('styles', Object.keys(known)) ?? Object.keys(known), cards = list('cards', CARDS.map(({key}) => key)), font = list('font', Object.keys(LETTER))?.[0], browsers = Number(list('browsers', ['1', '2', '3'])?.[0] ?? 3), out = path.resolve(ROOT, String(args.out));
if (!existsSync(path.resolve(ROOT, args.project))) { console.error(`--project: there is no ${args.project}`); process.exit(1); }
await mkdir(out, {recursive: true});

const started = Date.now(), say = (who) => (line) => console.log(`${String(Math.round((Date.now() - started) / 1000)).padStart(5)}s  ${who}: ${line}`);
const inEditor = async (options, work) => { const editor = await openEditor(args.project, options); try { return await work(editor); } finally { await editor.close(); } };
/** The styles, a few browsers at a time. The speed of the tab is measured afterwards, alone. */
const together = async (work) => { const waiting = [...styles]; await Promise.all(Array.from({length: Math.min(browsers, waiting.length)}, async () => { for (let style = waiting.shift(); style; style = waiting.shift()) await work(style); })); };
const save = (name, value) => writeFile(path.join(out, name), typeof value === 'string' ? Buffer.from(value, 'base64') : `${JSON.stringify(value, null, 1)}\n`);

if (args.limits) {
  await together((style) => inEditor({kept: false}, async (editor) => {
    const result = await measureStyle(editor, style, cards, {say: say(style)}); await save(`measure-${style}.json`, result);
    // The placing rules read the same object, so the check that follows works with the new numbers. Each style is written when it is done, so a run that breaks off keeps them.
    known[style] = renewed(known[style], result.limits, cards); writeFileSync(LIMITS, limitsFile(known));
  }));
}

const faults = [], judged = [], clicks = [], speed = {};
await together((style) => inEditor({}, async (editor) => {
  const result = await checkStyle(editor, style, Object.keys(known[style]).filter((key) => !cards || cards.includes(key)), {say: say(style), font, sheet: (name, picture) => save(`${name}.png`, picture)});
  faults.push(...result.faults); judged.push(...result.judged);
  for (const {pictures, ...click} of result.clicks) {
    clicks.push(click);
    if (result.faults.some(({card, kind}) => card === click.card && kind === 'picture')) for (const [side, picture] of [['card', pictures[0]], ['video', pictures[1]]]) await save(`${style}-${click.card.replace(':', '-')}-${side}.png`, picture);
  }
}));
if (!cards) {
  faults.push(...await inEditor({}, (editor) => checkLooks(editor, styles[0])));
  await inEditor({view: {width: 1440, height: 900, deviceScaleFactor: 1}, timed: true}, async (editor) => {
    for (const style of styles) { speed[style] = await measureSpeed(editor, style); faults.push(...slow(speed[style]).map(({name, ms, most, kind}) => ({style, card: '', sentence: '', kind, by: ms, text: [`${name} took ${ms} ms, at most ${most}`]}))); say(style)(JSON.stringify(speed[style])); }
  });
}
const notNeeded = cards || font ? [] : unused(judged, styles);
await save('report.json', {styles, faults, clicks, notNeeded, speed});
for (const {style, card, sentence, kind, by, text} of faults) console.log(`FAULT ${[style, card, sentence, kind, by || ''].filter(Boolean).join(' ')} ${text.map((part) => `«${part}»`).join(' ')}`);
for (const {card, kind, why} of notNeeded) console.log(`NOTE  no card needed this purpose any more: ${card} ${kind} (${why})`);
console.log(`${judged.length} pictures and ${clicks.length} clicks in ${styles.length} styles: ${faults.length} faults. ${path.relative(ROOT, path.join(out, 'report.json')).replaceAll('\\', '/')}`);
process.exit(faults.length ? 1 : 0);
