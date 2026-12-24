import {RECEIPTS_COPY_KEYS, RECEIPTS_FAMILIES} from '../../styles/calligraphic-receipts/scenes/schema.ts';
import {receiptsTemplateData} from '../../styles/calligraphic-receipts/scenes/templates.ts';
import {MAGAZINE_FAMILIES} from '../../styles/magazine-interview/scenes/schema.ts';
import {MAGAZINE_COPY_KEYS, magazineTemplateData} from '../../styles/magazine-interview/scenes/templates.ts';
import { creativeGalleryDefaults } from "../../creative-kit/schema.ts";
import {semanticTemplateData} from '../../creative-kit/semantic/schema.ts';
import {GRID_GLIDE_FAMILIES} from '../../styles/grid-glide/scenes/schema.ts';
import {gridGlideTemplateData} from '../../styles/grid-glide/scenes/templates.ts';
import {ONE_SHOT_FAMILIES} from '../../styles/one-shot/scenes/schema.ts';
import {oneShotTemplateData} from '../../styles/one-shot/scenes/templates.ts';
import {CARTOON_FAMILIES} from '../../styles/cartoon/scenes/math.ts';
import {DOCUMENTARY_FAMILIES} from '../../styles/documentary/scenes/schema.ts';
import {DOCUMENTARY_COPY_KEYS, documentaryTemplateData} from '../../styles/documentary/scenes/templates.ts';
import {CARTOON_COPY_KEYS, cartoonTemplateData} from '../../styles/cartoon/scenes/templates.ts';
import {LAYERED_FAMILIES} from '../../styles/layered-speaker/scenes/math.ts';
import {LAYERED_COPY_KEYS, layeredTemplateData} from '../../styles/layered-speaker/scenes/templates.ts';
import {CATALOG,catalogDemo} from '../../motion-concepts/catalog.ts';
import {kitTemplateData} from './templates.ts';
import {placeholderFields} from '../library/placeholders.ts';


export const TEMPLATE_DATA: Record<string, unknown> = {
  ...semanticTemplateData,
  ...gridGlideTemplateData,
  ...oneShotTemplateData,
  ...cartoonTemplateData,
  ...documentaryTemplateData,
  ...layeredTemplateData,
  ...receiptsTemplateData,
  ...magazineTemplateData,
  ...kitTemplateData,
  intro: creativeGalleryDefaults.intro,
  proof: creativeGalleryDefaults.proof,
  process: creativeGalleryDefaults.process,
  comparison: creativeGalleryDefaults.comparison,
  comment: creativeGalleryDefaults.comment,
  follow: creativeGalleryDefaults.follow,
};





const REAL_VALUES: ReadonlySet<string> = new Set(["follow.handle", "glide-follow.pill.label", "one-shot.closing.platforms.0", "one-shot.closing.platforms.1", "one-shot.closing.platforms.2", "cartoon-ending.follow.handle", "chapter-quote.chapter", "kinetic-text.lang", "kinetic-text.enter"]);

/** Whether the table is still the example of the template: the same rows, whatever their cue frames, their order or a space after a label, or the same numbers under new names. A shorter table is one the creator worked on: «السهولة: 8 من 10» and «السعر: 6 من 10» are what people write. */
const sampleRows = (family: string, data: unknown): boolean => {
  const rows = (value: unknown) => ((value as { rows?: { label?: unknown; value?: unknown; outOf?: unknown }[] } | null)?.rows ?? []).map((row) => ({ name: String(row.label).trim(), number: `${row.value}/${row.outOf}` }));
  const mine = rows(data), sample = rows(TEMPLATE_DATA[family]);
  return mine.length === sample.length && (mine.every((row) => sample.some((item) => item.name === row.name && item.number === row.number)) || mine.every((row, i) => row.number === sample[i].number));
};
/** Everyday words a creator writes too («قبل», «السعر», «الفرق»): when only these match and the numbers are not the template's, the scene is the creator's own. */
const BY_CHANCE: Readonly<Record<string, (left: ReadonlySet<string>, data: unknown) => boolean>> = {
  "claim-proof": (left, data) => !left.has("note") && !["claim.0", "claim.1", "claim.2"].every((path) => left.has(path)) && !sampleRows("claim-proof", data),
  verdict: (left, data) => !left.has("question") && !left.has("verdict") && !sampleRows("verdict", data),
  "layered-speaker": (left) => left.size === 1 && left.has("words.0.text"),
};


const GLIDE_CHOICES: ReadonlySet<string> = new Set(["kind", "role", "from", "dir", "sha256"]);


// Structural choices of the kit templates: the creator keeps them on purpose, so they never count as sample text.
const KIT_CHOICES: ReadonlySet<string> = new Set(["arabic-type.move", "arabic-type.font", "arabic-type.accent", "arabic-type.backdrop", "figures.variant", "chat-thread.variant", "checklist.variant", "count.suffix", "data-story.display", "data-story.suffix"]);


function templateFields(scene: { family: string; data: unknown }): string[] {
  const concept = scene.family === 'motion-concept' ? CATALOG.find(entry => entry.id === (scene.data as {concept?: unknown} | null)?.concept)?.id : undefined;
  const demo = concept ? {concept, config: catalogDemo(concept)} : TEMPLATE_DATA[scene.family];
  if (!demo) return [];
  if (scene.family === 'figures' || scene.family === 'chat-thread') {
    // Array edits can move or duplicate placeholder copy. Match it at every actual path, independently of template indices.
    const visit = (value: unknown, path: string[], fn: (text: string, path: string[]) => void): void => {
      if (typeof value === 'string') fn(value, path);
      else if (value && typeof value === 'object') Object.entries(value).forEach(([key, child]) => visit(child, [...path, key], fn));
    };
    const sample = new Set<string>(), found: string[] = [];
    visit(demo, [], (text,path) => {if(text && !['variant','from'].includes(path[path.length-1])) sample.add(text);});
    visit(scene.data, [], (text,path) => {if(sample.has(text) && !['variant','from'].includes(path[path.length-1])) found.push(path.join('.'));});
    return found.sort();
  }
  if(scene.family==='proof-screen'){
    // Copy remains a placeholder after blocks are reordered, duplicated or changed to another block kind.
    const samples=new Set<string>(),hits:string[]=[];
    const visit=(value:unknown,path:(string|number)[],fn:(text:string,path:(string|number)[])=>void)=>{
      if(typeof value==='string' && ['title','url','text'].includes(String(path.at(-1))))fn(value,path);
      else if(Array.isArray(value))value.forEach((item,index)=>visit(item,[...path,index],fn));
      else if(value && typeof value==='object')Object.entries(value).forEach(([key,item])=>visit(item,[...path,key],fn));
    };
    visit(demo,[],text=>samples.add(text));
    visit(scene.data,[],(text,path)=>{if(samples.has(text))hits.push(path.join('.'));});
    return hits;
  }
  const out: string[] = [];
  const glide = (GRID_GLIDE_FAMILIES as readonly string[]).includes(scene.family) || (ONE_SHOT_FAMILIES as readonly string[]).includes(scene.family);
  // In a cartoon scene only creator copy counts as sample text; themes, kinds, colours, icons, shapes and ids are structural choices.
  const cartoon = (CARTOON_FAMILIES as readonly string[]).includes(scene.family);
  // In a layered-speaker scene only the words are copy; the place and the kind of a mark are structural choices.
  const layered = (LAYERED_FAMILIES as readonly string[]).includes(scene.family);
  const lastKey = (path: (string | number)[]) => String([...path].reverse().find((part) => typeof part === 'string') ?? '');
  const walk = (d: unknown, a: unknown, path: (string | number)[]) => {
    if (typeof d === "string") {
      if(scene.family==='proof-screen' && ['page','path','kind'].includes(lastKey(path)))return;
      const choice = (RECEIPTS_FAMILIES as readonly string[]).includes(scene.family) && !RECEIPTS_COPY_KEYS.has(lastKey(path)) || (MAGAZINE_FAMILIES as readonly string[]).includes(scene.family) && !MAGAZINE_COPY_KEYS.has(lastKey(path)) || (scene.family === "chat-thread" && lastKey(path) === "from") || (DOCUMENTARY_FAMILIES as readonly string[]).includes(scene.family) && !DOCUMENTARY_COPY_KEYS.has(lastKey(path)) || cartoon && !CARTOON_COPY_KEYS.has(lastKey(path)) || layered && !LAYERED_COPY_KEYS.has(lastKey(path)) || glide && GLIDE_CHOICES.has(String(path[path.length - 1])) || Boolean(concept) && ['concept', 'kind', 'op', 'field'].includes(String(path[path.length - 1])) || KIT_CHOICES.has(`${scene.family}.${path.join(".")}`);
      if (d !== "" && a === d && !choice && !REAL_VALUES.has(`${scene.family}.${path.join(".")}`)) out.push(path.join("."));
    } else if (Array.isArray(d)) {
      if (Array.isArray(a)) d.forEach((x, i) => walk(x, a[i], [...path, i]));
    } else if (d && typeof d === "object" && a && typeof a === "object") {
      for (const k of Object.keys(d)) walk((d as Record<string, unknown>)[k], (a as Record<string, unknown>)[k], [...path, k]);
    }
  };
  walk(demo, scene.data, []);
  return BY_CHANCE[scene.family]?.(new Set(out), scene.data) ? [] : out;
}

/** Every field of a scene that still shows a template word or a line the library left for the creator to write. */
export function sceneDemoFields(scene: { family: string; data: unknown }): string[] {
  return [...new Set([...templateFields(scene), ...placeholderFields(scene.data)])];
}

/** Families whose template copy never leaves the studio in a final video. The older gallery scenes carry real sentences as samples, so only the library's own lines count there. */
const GUARDED: ReadonlySet<string> = new Set([...Object.keys(kitTemplateData), ...CARTOON_FAMILIES, ...DOCUMENTARY_FAMILIES, ...RECEIPTS_FAMILIES, ...MAGAZINE_FAMILIES, ...LAYERED_FAMILIES]);

/** What stops a final export, asked by the editor (validate.ts) and by the command line (scripts/lib/editor-director.mjs). */
export const deliverySampleFields = (scene: { family: string; data: unknown }): string[] => (GUARDED.has(scene.family) ? sceneDemoFields(scene) : placeholderFields(scene.data));

export type DemoScene = { index: number; id: string; family: string; fields: string[] };


export function demoScenes(m: { scenes: readonly { id: string; family: string; data: unknown }[] }): DemoScene[] {
  const out: DemoScene[] = [];
  m.scenes.forEach((scene, index) => {
    const fields = sceneDemoFields(scene);
    if (fields.length) out.push({ index, id: scene.id, family: scene.family, fields });
  });
  return out;
}
