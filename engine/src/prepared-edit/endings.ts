import {compileEdit} from './timeline.ts';
import {CARTOON_FAMILIES} from '../styles/cartoon/scenes/math.ts';
import type {EditManifest} from './schema.ts';

type Scene = EditManifest['scenes'][number];

/** Grid Glide draws its own ending scenes; each counts as the shared scene it replaces. The cartoon style draws one scene that holds either part or both. */
export const COMMENT_FAMILIES: readonly string[] = ['comment', 'glide-comment'];
export const FOLLOW_FAMILIES: readonly string[] = ['follow', 'glide-follow'];
export const CARTOON_ENDING: string = CARTOON_FAMILIES[1];
const ENDING_FAMILIES: readonly string[] = [...COMMENT_FAMILIES, ...FOLLOW_FAMILIES, 'creator-cta', CARTOON_ENDING];

const isCartoon = (scene: Scene): boolean => (CARTOON_FAMILIES as readonly string[]).includes(scene.family);
/** The rules read the few fields each ending family has; the schema has already checked their types. */
const dataOf = (scene: Scene): Record<string, any> => scene.data as Record<string, any>;

/** The ending scene the creator's profile asks for at place `index` of `count` scenes: the follow card last, the comment keyword right before it. */
export function endingSlot(manifest: Pick<EditManifest, 'creator' | 'scenes'>, index: number, count = manifest.scenes.length): 'comment' | 'follow' | null {
  const ending = manifest.creator?.ending;
  if (!ending) return null;
  const parts = [...(ending.cta === null ? [] : ['comment' as const]), ...(ending.followCard ? ['follow' as const] : [])];
  return parts[index - (count - parts.length)] ?? null;
}

/** The edit frame where a cartoon scene's quiet tail starts, or null when it has none or its word is cut away. */
export function tailFrameOf(scene: Scene | undefined, manifest: EditManifest): number | null {
  const tail = scene && isCartoon(scene) ? dataOf(scene)?.tail : null;
  if (!tail) return null;
  const word = compileEdit(manifest).words.find((w) => w.sourceIndex === tail.at.word);
  return word ? word.fromFrame + Math.round((tail.at.dt ?? 0) * manifest.source.fps) : null;
}

/**
 * Every scene finishes before the recorded sign-off, except the last scene when it is a cartoon scene whose quiet tail
 * (no band, no headline, no card, no sound) starts at or before the sign-off and that runs to the edit end.
 */
export function signoffCoverageIssues(manifest: EditManifest): string[] {
  const signoff = manifest.signoffFromFrame;
  if (signoff === undefined || !Number.isInteger(signoff)) return [];
  const scenes = manifest.scenes, last = scenes.at(-1);
  let total: number | null = null;
  const editEnd = () => (total ??= compileEdit(manifest).durationInFrames);
  const issues = scenes.flatMap((scene) => {
    if (scene.fromFrame + scene.durationInFrames <= signoff) return [];
    if (scene !== last || !isCartoon(scene)) return ['Every scene must finish before the recorded sign-off.'];
    const tail = tailFrameOf(scene, manifest);
    if (tail === null) return [`Scene ${scene.id} covers the recorded sign-off; only a cartoon tail may do that: set tail.at on the sign-off's first word.`];
    if (tail > signoff) return [`Scene ${scene.id}: the tail must start at or before the sign-off (frame ${signoff}).`];
    if (scene.fromFrame + scene.durationInFrames !== editEnd()) return [`Scene ${scene.id}: a cartoon tail runs to the edit end (frame ${editEnd()}).`];
    return [];
  });
  return [...new Set(issues)];
}

/** Why this edit cannot be delivered with the ending the creator chose; empty when it can. */
export function endingIssues(manifest: EditManifest): string[] {
  if (!manifest.creator) return ['Delivery needs the creator profile.'];
  const {handle, ending} = manifest.creator;
  const scenes = manifest.scenes;
  const last = scenes.at(-1), prior = scenes.at(-2);
  const cta = ending.cta !== null, follow = ending.followCard, signOff = ending.signOff !== null;
  const issues: string[] = [];
  const keyword = (scene: Scene, data = dataOf(scene)) => { if (data.keyword !== ending.cta) issues.push(`The comment CTA keyword must be «${ending.cta}».`); };
  const followHandle = (scene: Scene, data = dataOf(scene)) => { if (data.handle !== handle) issues.push(`The follow card must show the complete profile handle ${handle}.`); };
  const present = (families: readonly string[]) => scenes.some((scene) => families.includes(scene.family));
  // The creator CTA draws its keyword only where the prompt says {keyword} (the scene fills it in) or spells the keyword out.
  const promptKeyword = (scene: Scene) => {
    const data = dataOf(scene), prompt = typeof data.prompt === 'string' ? data.prompt : '', word = data.keyword;
    if (prompt.includes('{keyword}') || (typeof word === 'string' && word !== '' && prompt.includes(word))) return;
    issues.push(`The creator CTA scene «${scene.id}» never shows the comment keyword «${ending.cta}»: write {keyword} in its prompt, or the keyword itself.`);
  };
  const cartoon = last?.family === CARTOON_ENDING ? last : null;
  if (cartoon) {
    const data = dataOf(cartoon);
    // One scene carries the parts that are on for this video, and nothing else.
    if (cta) { if (!data.comment) issues.push('The cartoon ending needs the comment part.'); else keyword(cartoon, data.comment); }
    else if (data.comment) issues.push('No CTA keyword was chosen for this video; remove the comment part.');
    if (follow) { if (!data.follow) issues.push('The cartoon ending needs the follow part.'); else followHandle(cartoon, data.follow); }
    else if (data.follow) issues.push('The follow card is off in the profile; remove the follow part.');
    if (!cta && !follow) issues.push('The CTA and the follow card are both off for this video; remove the ending scene.');
    if (scenes.slice(0, -1).some((scene) => ENDING_FAMILIES.includes(scene.family))) issues.push('The cartoon ending is the only ending scene; remove the other ending scenes.');
  } else if (cta && follow) {
    if (last?.family === 'creator-cta') {
      const data = dataOf(last);
      keyword(last);
      followHandle(last);
      if (!(data.followFrame > 0 && data.clickedFrame > data.followFrame && data.clickedFrame < last.durationInFrames)) {
        issues.push('Creator CTA needs comment, follow and click in order.');
      }
    } else if (prior && last && COMMENT_FAMILIES.includes(prior.family) && FOLLOW_FAMILIES.includes(last.family)) { keyword(prior); followHandle(last); }
    else issues.push('The ending needs the comment CTA scene and then the follow card as the last two scenes.');
  } else if (cta) {
    if (last && COMMENT_FAMILIES.includes(last.family)) keyword(last);
    else issues.push('The ending needs the comment CTA scene as the last scene.');
    if (present(FOLLOW_FAMILIES) || present(['creator-cta'])) issues.push('The follow card is off in the profile; remove the follow scene.');
  } else if (follow) {
    if (last && FOLLOW_FAMILIES.includes(last.family)) followHandle(last);
    else issues.push('The ending needs the follow card as the last scene.');
    if (present(COMMENT_FAMILIES) || present(['creator-cta'])) issues.push('No CTA keyword was chosen for this video; remove the comment CTA scene.');
  } else if (scenes.some((scene) => ENDING_FAMILIES.includes(scene.family))) {
    issues.push('The CTA and the follow card are both off for this video; remove the ending scenes.');
  }
  if (cta) scenes.filter((scene) => scene.family === 'creator-cta').forEach(promptKeyword);
  if (signOff) {
    if (!Number.isInteger(manifest.signoffFromFrame)) issues.push('The recorded sign-off is on, so the manifest needs signoffFromFrame.');
    else issues.push(...signoffCoverageIssues(manifest));
  } else if (manifest.signoffFromFrame !== undefined) {
    issues.push('The sign-off is off for this video, so the manifest must not keep signoffFromFrame.');
  }
  return issues;
}
