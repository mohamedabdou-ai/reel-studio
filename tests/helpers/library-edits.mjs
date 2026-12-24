// tests/helpers/library-edits.mjs
import assert from 'node:assert/strict';
import {ARABIC_SCENES} from '../fixtures/arabic-scenes.mjs';
import {TEMPLATE_DATA} from '../../engine/src/review-editor/ops/demo.ts';
import {KIT_LAYOUT} from '../../engine/src/review-editor/ops/templates.ts';
import {validateManifest} from '../../engine/src/review-editor/validate.ts';
import {defaultFontFor} from '../../engine/src/styles/registry.ts';
import {reviewManifest} from './review-manifest.mjs';

const SAID = 'رتّب يومك قبل أن يبدأ ثم راجع قائمتك في المساء وابدأ بأصعب مهمة عندك كل صباح'.split(' ');
export const PROFILE = {displayName: 'اسم صانع المحتوى', handle: '@example.creator'};

/**
 * A valid edit of scenes laid out back to back: [family, frames, {after, camera, chapter}], where `after` leaves empty frames behind a scene.
 * `transitions: 'both-sides'` puts an entrance on the second scene that a presenter layout refuses, and a sheet pull after it that needs full screens.
 */
export function libraryEdit({style = 'section-deck', fps = 30, scenes, ending = null, graphics = false, tail = 0, transitions, font = defaultFontFor(style)}) {
  const m = reviewManifest('library-fixture'), seen = {};
  let at = 0;
  m.style = style; m.fontFamily = font; m.source.fps = fps; m.sounds = []; m.camera = []; delete m.transitions; delete m.layoutTransitions;
  m.scenes = scenes.map(([family, frames, {after = 0, ...extra} = {}]) => {
    const kept = ARABIC_SCENES.find((scene) => scene.family === family);
    seen[family] = (seen[family] ?? 0) + 1;
    const scene = {id: seen[family] === 1 ? family : `${family}-${seen[family]}`, family, layout: kept?.layout ?? KIT_LAYOUT[family] ?? (family === 'layered-speaker' ? 'presenter' : 'takeover'), motion: 'quiet',
      fromFrame: at, durationInFrames: frames, data: structuredClone(kept?.data ?? TEMPLATE_DATA[family]), ...extra};
    at += frames + after;
    return scene;
  });
  m.source.totalFrames = at + tail; m.segments = [{fromFrame: 0, toFrame: at + tail}];
  const every = 1000 * 0.4;
  m.captions = {...m.captions, words: graphics ? [] : Array.from({length: Math.floor(((at + tail) / fps) * 1000 / every)}, (_, i) => ({text: SAID[i % SAID.length], startMs: i * every, endMs: i * every + 300, confidence: 1}))};
  if (graphics) Object.assign(m, {contentMode: 'graphics', presenter: false, captions: {...m.captions, status: 'reviewed', reviewer: 'Reviewed'}});
  m.creator = {...PROFILE, ending: {cta: null, followCard: false, signOff: null, ...ending}};
  for (const scene of m.scenes) { if ('keyword' in scene.data && ending?.cta) scene.data.keyword = ending.cta; if ('handle' in scene.data) scene.data.handle = PROFILE.handle; }
  // The fixture's board is timed at 30 frames a second; the engine scales the same five frames when it adds one.
  for (const scene of m.scenes) if (scene.family === 'message-board') for (const key of ['gatherFrame', 'gatherDurationFrames', 'focusFrame', 'focusDurationFrames', 'closingFrame']) if (scene.data[key] !== undefined) scene.data[key] = Math.round(scene.data[key] * fps / 30);
  if (transitions === 'both-sides') m.transitions = [{atFrame: m.scenes[1].fromFrame, durationInFrames: 14, kind: 'whip-pan'}, {atFrame: m.scenes[2].fromFrame, durationInFrames: 14, kind: 'paper-pull'}];
  const check = validateManifest(m);
  assert.ok(check.ok, `the fixture edit is not valid: ${check.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.detail ?? issue.message).join('; ')}`);
  return m;
}

/** Three neighbours each style draws, in seconds, so the same edit exists at every frame rate. One-shot and cartoon are one scene and have no target. */
const SECONDS = {
  'section-deck': [['intro', 4], ['process', 5], ['proof', 6]], 'kinetic-paper': [['intro', 5], ['ticket-offer', 5], ['process', 6]],
  'calligraphic-receipts': [['intro', 5], ['meter-receipt', 5], ['proof', 6]], 'paper-collage': [['intro', 5], ['message-board', 6], ['process', 6]],
  'liquid-glass': [['intro', 5], ['token-lens', 5], ['proof', 6]], 'magazine-interview': [['intro', 5], ['chapter-quote', 5], ['process', 6]],
  'grid-glide': [['glide-chapter', 4], ['glide-lines', 5], ['process', 6]], documentary: [['intro', 5], ['process', 5], ['proof', 6]], 'layered-speaker': [['intro', 5], ['layered-speaker', 5], ['proof', 6]],
};
export const STYLES = Object.keys(SECONDS);
export const styleEdit = (style, {fps = 30, ...options} = {}) => libraryEdit({style, fps, scenes: SECONDS[style].map(([family, seconds]) => [family, Math.round(seconds * fps)]), ...options});

/** The families each style draws itself. Copied from FAMILY_DESIGNS, which is TSX; tests/scene-library-wall.test.mjs compares the copy with the real table. */
const TWELVE = ['intro', 'proof', 'process', 'comparison', 'comment', 'follow', 'checklist', 'statement', 'count', 'figures', 'chat-thread', 'proof-screen'];
export const DRAWN = {
  'section-deck': new Set(TWELVE), 'kinetic-paper': new Set([...TWELVE, 'ticket-offer', 'comment-stack']), 'liquid-glass': new Set([...TWELVE, 'token-lens', 'meter-receipt']),
  'calligraphic-receipts': new Set([...TWELVE, 'meter-receipt', 'claim-proof']), 'paper-collage': new Set([...TWELVE, 'message-board', 'evidence-wipe']),
  'magazine-interview': new Set([...TWELVE, 'chapter-quote', 'verdict', 'compose', 'token-lens', 'meter-receipt', 'ticket-offer', 'comment-stack', 'route-stops', 'evidence-wipe', 'outcome', 'image-compare', 'screens', 'data-story',
    'kinetic-text', 'kinetic-hook', 'creator-cta', 'message-board', 'screen-focus', 'screen-recording', 'arabic-type', 'motion-concept']),
};
