import type { ComponentType } from "react";
import { useSyncExternalStore } from "react";
import type { EditManifest } from "../prepared-edit/schema.ts";
import type { ApplyFn } from "./store.ts";
import type { Issue, ProjectResponse, Selection, SelectionTarget } from "./types.ts";

export type PanelProps = {
  manifest: EditManifest;
  apply: ApplyFn;

  playhead: number;

  seek: (frame: number) => void;
  selection: Selection;
  select: (selection: Selection) => void;

  issues: Issue[];

  project: ProjectResponse;
};


export type DeleteContext = { selection: SelectionTarget; manifest: EditManifest; apply: ApplyFn };

export type PanelDef = {

  id: string;

  title: string;

  order: number;
  Component: ComponentType<PanelProps>;






  onDelete?: (ctx: DeleteContext) => boolean;
  /** "strip": while this tab is open the timeline keeps only its ruler, cuts and scenes, and the tab gets the height. */
  timeline?: "strip";
};

const panels = new Map<string, PanelDef>();
const listeners = new Set<() => void>();
let sorted: PanelDef[] = [];

const changed = () => {
  sorted = [...panels.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  for (const l of [...listeners]) l();
};


export function registerPanel(def: PanelDef): () => void {
  panels.set(def.id, def);
  changed();
  return () => {
    if (panels.get(def.id) === def) {
      panels.delete(def.id);
      changed();
    }
  };
}


export const getPanels = (): readonly PanelDef[] => sorted;

let openId = "";
/** The tab on screen. One place knows it, so a button in one tab can open another. */
export const openPanelId = (): string => openId;
export function openPanel(id: string): void {
  if (id === openId) return;
  openId = id;
  for (const l of [...listeners]) l();
}
export const panelOnScreen = (list: readonly PanelDef[], id: string): PanelDef | undefined => list.find((panel) => panel.id === id) ?? list[0];


export function runPanelDelete(ctx: DeleteContext): boolean {
  for (const panel of sorted) {
    try {
      if (panel.onDelete?.(ctx)) return true;
    } catch (error) {
      console.error(`panel "${panel.id}" onDelete failed`, error);
    }
  }
  return false;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};


export const usePanels = (): readonly PanelDef[] => useSyncExternalStore(subscribe, getPanels, getPanels);
export const useOpenPanel = (): string => useSyncExternalStore(subscribe, openPanelId, openPanelId);
