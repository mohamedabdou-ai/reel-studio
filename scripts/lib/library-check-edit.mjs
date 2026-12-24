import {addSceneFromTemplate} from '../../engine/src/review-editor/ops/index.ts';
import {validateManifest} from '../../engine/src/review-editor/validate.ts';
import {clauseCaptionsDefault, defaultCaptionsFor, defaultFontFor} from '../../engine/src/styles/registry.ts';

const SAID = 'رتّب يومك قبل أن يبدأ ثم راجع قائمتك في المساء وابدأ بأصعب مهمة عندك كل صباح'.split(' ');

/** The neutral creator: what a card may show in his name beside the typed words. */
export const CREATOR = {name: 'اسم صانع المحتوى', handle: '@example.creator', word: 'دليل'};

/**
 * The edit the check works on: the recording of the project, with two neutral scenes in the style asked for, a caption on every frame and a
 * neutral creator. Seven seconds are enough for every shape. Everything else the project chose (its colours, look, camera, cuts between scenes) is left out, and the font and the caption are the
 * style's own, as the studio writes them in a new project, so a card is judged as the style draws it.
 */
export function checkEdit(manifest, style, {ending = 'comment', seconds = 7, captions = true, look = null, font = defaultFontFor(style), handle = CREATOR.handle} = {}) {
  const {fps} = manifest.source, frames = Math.round(seconds * fps), total = manifest.segments.reduce((sum, part) => sum + part.toFrame - part.fromFrame, 0);
  if (manifest.contentMode === 'graphics') throw new Error('The check needs a project with a recording: half of the cards are drawn over the creator.');
  if (total < 2 * frames) throw new Error(`The check needs a recording of ${2 * seconds} seconds or more.`);
  const start = manifest.segments[0].fromFrame / fps, end = manifest.segments.at(-1).toFrame / fps, every = 0.4;
  const words = Array.from({length: Math.floor((end - start - 0.3) / every)}, (_, i) => {
    const startMs = Math.round((start + i * every) * 1000);
    return {text: SAID[i % SAID.length], startMs, endMs: startMs + 300, confidence: 1};
  });
  const base = {...manifest, style, fontFamily: font, scenes: [], sounds: [], camera: [], captions: {...manifest.captions, words, grouping: clauseCaptionsDefault(style) ? 'clauses' : 'compact', presentation: defaultCaptionsFor(style)},
    creator: {displayName: CREATOR.name, handle, ending: {cta: ending === 'comment' ? CREATOR.word : null, followCard: ending === 'follow', signOff: null}}};
  for (const key of ['styleAlias', 'brand', 'digits', 'look', 'footage', 'transitions', 'layoutTransitions', 'signoffFromFrame']) delete base[key];
  for (const key of ['emphasis', 'skin', 'visible']) delete base.captions[key];
  if (!captions) base.captions.visible = false;
  if (look) base.look = {kind: look};
  let edit = base;
  for (const at of [0, frames]) {
    const added = addSceneFromTemplate(edit, 'process', {atFrame: at, durationInFrames: frames});
    if (!added.ok) throw new Error(`${style}: ${added.reason}`);
    edit = added.manifest;
  }
  const {ok, issues} = validateManifest(edit);
  if (!ok) throw new Error(`${style}: the check edit is not valid: ${issues.filter((issue) => issue.severity === 'error').map((issue) => issue.detail ?? issue.message).join('; ')}`);
  return edit;
}
