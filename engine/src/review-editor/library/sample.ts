import type { EditManifest, EditScene } from "../../prepared-edit/schema.ts";
import { limitFrame } from "../ops/util.ts";
import { parseContent, type Content } from "./content.ts";
import { blank, placeCard } from "./place.ts";
import type { Base, Entry } from "./wall.ts";

/** The words behind a box nobody has written in yet. */
export const FIRST_WORDS = "أنجزت 7 من 10 مهام\nاكتب المهام\nابدأ بالأهم\nراجع مساءً";
/** Words that show a shape before the creator writes what it asks for, the shortest last for a shape that holds little in a wide font. They are drawn on dimmed cards only and never reach an edit. */
const EXAMPLES: readonly Content[] = [FIRST_WORDS, "قارن بين الطريقتين\nقبل: 3 من 10\nبعد: 8 من 10", "7 كتب", "فرق كبير\nقبل: 3\nبعد: 8"].map((text) => parseContent(text));

/** The picture of a card that waits, for a list the creator opened: his own words when it only lacks time, neutral ones otherwise. Null when the shape is made of his account or of what he said. */
export function sampleOf({ edit }: Base, entry: Entry, content: Content): { edit: EditManifest; scene: EditScene } | null {
  if (entry.placed.ok || entry.card.ending || entry.card.family === "kinetic-text") return null;
  const alone = blank(edit, 12), target = { kind: "gap", from: 0, to: limitFrame(alone) } as const;
  for (const words of [...(entry.placed.why.kind === "length" ? [content] : []), ...EXAMPLES]) {
    const placed = placeCard(alone, target, entry.card, words);
    if (placed.ok) return { edit: placed.edit, scene: placed.scene };
  }
  return null;
}
