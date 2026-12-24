import type { EditManifest, EditScene } from "../../prepared-edit/schema.ts";
import { COMMENT_FAMILIES, FOLLOW_FAMILIES, endingIssues, endingSlot } from "../../prepared-edit/endings.ts";
import { CARTOON_FAMILIES } from "../../styles/cartoon/scenes/math.ts";
import { ONE_SHOT_FAMILIES } from "../../styles/one-shot/scenes/schema.ts";
import { limitFrame, sceneEnd } from "../ops/util.ts";

export type Target = { kind: "scene"; id: string } | { kind: "gap"; from: number; to: number };
export const targetKey = (target: Target): string => (target.kind === "scene" ? `scene:${target.id}` : `gap:${target.from}`);

/** Scenes that are the video itself, or both endings in one: one replacement would break them. */
const FIXED: ReadonlySet<string> = new Set([...ONE_SHOT_FAMILIES, ...CARTOON_FAMILIES, "creator-cta"]);
const isWhole = (edit: EditManifest, scene: EditScene): boolean => scene.fromFrame === 0 && sceneEnd(scene) >= limitFrame(edit);

/** Whether an ordinary scene added at `index` would break an ending that is complete now. */
function closed(edit: EditManifest, index: number): boolean {
  if (!edit.creator || !edit.scenes.length) return false;
  const known = new Set(endingIssues(edit)), scenes = [...edit.scenes];
  scenes.splice(index, 0, { ...edit.scenes[0], id: "library-probe", family: "intro" } as EditScene);
  return endingIssues({ ...edit, scenes }).some((issue) => !known.has(issue));
}

export function targetsOf(edit: EditManifest): Target[] {
  const out: Target[] = [], least = Math.ceil(2 * edit.source.fps), limit = limitFrame(edit);
  let cursor = 0;
  const gap = (to: number, index: number): void => { if (to - cursor >= least && !closed(edit, index)) out.push({ kind: "gap", from: cursor, to }); };
  edit.scenes.forEach((scene, index) => {
    gap(Math.min(scene.fromFrame, limit), index);
    if (!FIXED.has(scene.family) && !isWhole(edit, scene)) out.push({ kind: "scene", id: scene.id });
    cursor = Math.max(cursor, sceneEnd(scene));
  });
  gap(limit, edit.scenes.length);
  return out;
}

const endOf = (edit: EditManifest, target: Target): number => {
  if (target.kind === "gap") return target.to;
  const scene = edit.scenes.find((item) => item.id === target.id);
  return scene ? sceneEnd(scene) : 0;
};

/** The selected scene, else what stands under the frame, else the next target after it. */
export function targetAt(edit: EditManifest, frame: number, selected: string | null = null): Target | null {
  const all = targetsOf(edit);
  return all.find((target) => target.kind === "scene" && target.id === selected) ?? all.find((target) => frame < endOf(edit, target)) ?? all.at(-1) ?? null;
}

export function stepTarget(edit: EditManifest, target: Target | null, step: 1 | -1): Target | null {
  const all = targetsOf(edit), at = target ? all.findIndex((item) => targetKey(item) === targetKey(target)) : -1;
  return at < 0 ? null : all[at + step] ?? null;
}

/** Where a target stands now: its place in the list, its first frame and its room. Null when the edit no longer has it. */
export function spotOf(edit: EditManifest, target: Target): { index: number; from: number; room: number; old: EditScene | null } | null {
  if (target.kind === "scene") {
    const index = edit.scenes.findIndex((scene) => scene.id === target.id), old = edit.scenes[index];
    return old ? { index, from: old.fromFrame, room: old.durationInFrames, old } : null;
  }
  const next = edit.scenes.findIndex((scene) => scene.fromFrame >= target.from), index = next < 0 ? edit.scenes.length : next;
  const to = Math.min(edit.scenes[index]?.fromFrame ?? limitFrame(edit), limitFrame(edit)), before = edit.scenes[index - 1];
  return to > target.from && (!before || sceneEnd(before) <= target.from) ? { index, from: target.from, room: to - target.from, old: null } : null;
}

export function endingAt(edit: EditManifest, target: Target): { slot: "comment" | "follow" | null; held: boolean } {
  const spot = spotOf(edit, target);
  if (!spot) return { slot: null, held: false };
  const slot = endingSlot(edit, spot.index, edit.scenes.length + (spot.old ? 0 : 1));
  return { slot, held: slot !== null && (slot === "comment" ? COMMENT_FAMILIES : FOLLOW_FAMILIES).includes(spot.old?.family ?? "") };
}
