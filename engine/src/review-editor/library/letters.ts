import type { EditManifest } from "../../prepared-edit/schema.ts";
import { defaultFontFor } from "../../styles/registry.ts";
import { aliasFontOverride } from "../../styles/style-compat.ts";
import type { PreferredFont } from "../../styles/types.ts";

/** How wide an average Arabic letter runs in each font, in hundredths of the type size and the heaviest weight a design asks for. Measured in the browser with the font files in `public/fonts`: a new file, or a new font, is measured again. */
export const LETTER: Record<PreferredFont, number> = {
  "Alexandria": 61, "Noto Kufi Arabic": 59, "Readex Pro": 54, "Cairo": 53, "Tajawal": 53, "El Messiri": 49, "Marhey": 48, "Plex Display": 47, "Grid Sans": 46,
  "Noto Naskh Arabic": 45, "Reem Kufi": 42, "Amiri": 41, "Lalezar": 39, "Aref Ruqaa": 38, "Aref Ruqaa Ink": 38,
};

/** How many of the letters a card was measured to hold it still holds in the font this video is written in: limits are measured with the style's own font. */
export function letterShare({ style, styleAlias, fontFamily }: Pick<EditManifest, "style" | "styleAlias" | "fontFamily">): number {
  const font = (fontFamily ?? aliasFontOverride(style, styleAlias)) as PreferredFont | undefined;
  return Math.min(1, LETTER[defaultFontFor(style)] / ((font && LETTER[font]) || LETTER[defaultFontFor(style)]));
}
