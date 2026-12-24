import { headBoxForScene, type HeadGuide } from "../../prepared-edit/head-guide.ts";
import type { EditManifest, EditScene } from "../../prepared-edit/schema.ts";
import type { compileEdit } from "../../prepared-edit/timeline.ts";
import { tryCompile } from "../time.ts";
import type { ProjectResponse } from "../types.ts";

type Plate = { src: string; width: number; height: number };
/** What every card of a wall shares: the parts of the edit a scene is drawn with, and nothing else, so an unrelated change redraws no card. */
export type Look = Pick<EditManifest, "style" | "styleAlias" | "brand" | "fontFamily" | "digits" | "look" | "camera" | "footage"> & {
  fps: number; plate: Plate };
/** One scene with what its place in the video gives it: its section number, the head it must clear, whether the creator's small window is over it, and the recorded words when it shows them. */
export type Shot = { scene: EditScene; section?: number; head: ReturnType<typeof headBoxForScene>; window: boolean; words: ReturnType<typeof compileEdit>["words"] };

export function lookOf(edit: EditManifest, project: Pick<ProjectResponse, "plate">): Look {
  const { style, styleAlias, brand, fontFamily, digits, look, camera, footage } = edit;
  return {
    style, styleAlias, brand, fontFamily, digits, look, camera, footage, fps: edit.source.fps,
    plate: project.plate ? { src: project.plate.src, width: project.plate.width, height: project.plate.height } : { src: "", width: 1080, height: 1920 },
  };
}

function spokenIn(edit: EditManifest, scene: EditScene): Shot["words"] {
  if (scene.family !== "kinetic-text") return [];
  const compiled = tryCompile(edit), { sourceIndices } = scene.data as { sourceIndices: number[] };
  return compiled.ok ? compiled.compiled.words.filter((word) => sourceIndices.includes(word.sourceIndex)) : [];
}

export const shotOf = (edit: EditManifest, scene: EditScene, guide?: HeadGuide): Shot => ({
  scene,
  section: scene.layout === "takeover" ? edit.scenes.filter((other) => other.layout === "takeover" && other.fromFrame < scene.fromFrame).length + 1 : undefined,
  head: headBoxForScene(guide, scene.id),
  window: edit.footage?.pip?.sceneIds.includes(scene.id) ?? false,
  words: spokenIn(edit, scene),
});

/** The settled frame a card rests on: every entrance is over and no exit has begun. A long page of the magazine brings its last line in just before its last second. */
export const restFrame = ({ durationInFrames: length }: Pick<EditScene, "durationInFrames">, fps: number): number =>
  Math.max(0, Math.min(length - 1, Math.max(Math.floor(length * 0.8), length - Math.ceil(fps))));

/** How far below the top of the frame a card's 3:4 window starts, as a share of the card's width: the title and the creator's face both stay in it. */
export const cropTop = (style: string, scene: Pick<EditScene, "family" | "layout">): number =>
  scene.layout === "split" ? (style === "magazine-interview" ? 0.3 : 0.2) : scene.family === "arabic-type" ? 0.2 : 0.085;
