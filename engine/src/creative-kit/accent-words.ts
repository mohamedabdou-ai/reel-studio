import { contrastRatio, mixToHex } from "../core/chapters.ts";

type Inks = { accent: string; accentInk?: string; text: string; background: string };

/** A ground that lets the page through, as it is seen. */
const seen = (ground: string, page: string): string => {
  const [, r, g, b, share] = /^rgba\((\d+), ?(\d+), ?(\d+), ?([\d.]+)\)$/.exec(ground) ?? [];
  return share === undefined ? ground : mixToHex(page, `rgb(${r},${g},${b})`, Number(share));
};
/** How far a colour stands off from its ground. A ground that is no plain colour (a gradient, a clear card) says nothing against it. */
const apart = (colour: string, ground: string): number => { try { return contrastRatio(colour, ground); } catch { return Infinity; } };
/** The colour of words set in the accent: the accent itself wherever it can be told from the ground they stand on, else the style's own dark form of it, else the ink. */
export const accentWords = ({ accent, accentInk, text, background }: Inks, ground: string = background): string =>
  [accent, accentInk].find((colour) => colour !== undefined && apart(colour, seen(ground, background)) >= 2.5) ?? text;
