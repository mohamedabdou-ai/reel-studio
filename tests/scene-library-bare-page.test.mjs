import test from 'node:test';
import assert from 'node:assert/strict';
import {bundleEngine, setSsrFps, setSsrFrame} from './helpers/engine-bundle.mjs';
import {styleEdit} from './helpers/library-edits.mjs';
import {parseContent} from '../engine/src/review-editor/library/content.ts';
import {CARDS} from '../engine/src/review-editor/library/cards.ts';
import {placeCard} from '../engine/src/review-editor/library/place.ts';
import {lookOf, shotOf} from '../engine/src/review-editor/library/shot.ts';
import {targetsOf} from '../engine/src/review-editor/library/target.ts';
import {buildReviewApp, indexHtml} from '../scripts/lib/review-editor-build.mjs';

// An exported video is drawn on a page with no styles at all, in English. The editor's own page is Arabic, dark, set in Cairo and has a reset, and none of
// that may reach the film: a design that leaves a word without a face or a colour of its own must look the same in the editor as in the video.
// What a browser makes of these rules is measured by scripts/library-check.mjs, element by element.
const BARE = '<div class="rv-film" lang="en" dir="ltr">';
const PLATE = {src: 'plate.mp4', width: 1080, height: 1920, segments: []};
const api = await bundleEngine(`
  import React from 'react';
  import {renderToStaticMarkup} from 'react-dom/server';
  import {PreviewComposition} from './engine/src/review-editor/PreviewComposition';
  import {CardScene} from './engine/src/review-editor/panels/_library-picture';
  export const preview = (props) => renderToStaticMarkup(<PreviewComposition {...props}/>);
  export const card = (props) => renderToStaticMarkup(<CardScene {...props}/>);
`, {ssr: true, media: true, plateStub: true, timeline: true});

test('text is measured on the body, so the body is as bare as the page of an export, and the editor speaks Arabic inside its own root', () => {
  const page = indexHtml({title: 'Review Editor'});
  assert.match(page, /<html lang="en">/); assert.match(page, /<body>/); // a detached canvas takes its direction from the page
  assert.match(page, /<div id="root" lang="ar" dir="rtl"><\/div>/);
});

test('the preview and every card draw the film on the bare page', () => {
  setSsrFps(30); setSsrFrame(20);
  const edit = styleEdit('section-deck'), preview = api.preview({edit, plate: PLATE, plates: [], guides: false, sounds: []});
  assert.ok(preview.startsWith(BARE), preview.slice(0, 120)); assert.ok(preview.endsWith('</div>'));
  const placed = placeCard(edit, targetsOf(edit)[0], CARDS.find(({key}) => key === 'process'), parseContent('ثلاث خطوات\nالأولى\nالثانية\nالثالثة'));
  const card = api.card({shot: shotOf(placed.edit, placed.scene), look: lookOf(placed.edit, {plate: PLATE}), still: null});
  assert.ok(card.startsWith(BARE), card.slice(0, 120));
});

test('the whole stylesheet of the editor is one layer, and the film steps out of it', async () => {
  const {files} = await buildReviewApp(), css = files.get('/app.css').contents.toString('utf8');
  assert.match(css, /^@layer editor\s*\{/); assert.equal((css.match(/@layer/g) ?? []).length, 1);
  let depth = 0; const outside = css.replace(/"[^"]*"|'[^']*'|\/\*[\s\S]*?\*\//g, '').slice('@layer editor'.length).split('').filter((c) => { if (c === '{') depth += 1; const out = depth === 0; if (c === '}') depth -= 1; return out && c.trim(); });
  assert.deepEqual(outside, [], 'nothing stands outside the layer');
  const rule = (selector) => css.match(new RegExp(`(?:^|[}\\s])${selector.replace(/[.*#()[\]:]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(rule('.rv-film'), /all:\s*initial/); assert.match(rule('.rv-film'), /display:\s*contents/);
  // An export sets `border-box` on elements only, so a scene's own `::before` keeps its size.
  const inFilm = (what) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector]) => selector.split(',').some((part) => part.trim() === `#root .rv-film ${what}`)).map(([, , said]) => said.replace(/\s/g, '')).join(';');
  assert.match(inFilm('*'), /all:revert-layer;/); assert.match(inFilm('*'), /box-sizing:border-box/);
  for (const what of ['::before', '::after']) { assert.match(inFilm(what), /all:revert-layer/); assert.doesNotMatch(inFilm(what), /box-sizing/); }
  // The body holds the editor's ground and nothing that a measured word would take from it.
  assert.match(rule('body'), /all:\s*initial/); assert.match(css, /#root\s*\{[^}]*Cairo/); assert.doesNotMatch(css, /(?:html|body)\s*\{[^}]*Cairo/);
});
