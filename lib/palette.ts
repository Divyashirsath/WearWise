import { colorHarmony } from './stylist';
import type { ClothingView } from './types';

/**
 * The colour palette of a wardrobe: the distinct colours present, the harmony
 * score between them, and the dominant colour. Purely derived from the garments
 * the AI stylist already helped the user tag, so analysis and tagging stay in
 * sync.
 */
export type ColourPalette = {
  palette: string[];
  harmony: number;
  dominant: string | null;
};

export function analysePalette(wardrobe: ClothingView[]): ColourPalette {
  const counts = new Map<string, number>();
  for (const item of wardrobe) {
    counts.set(item.color, (counts.get(item.color) ?? 0) + 1);
  }

  const palette = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([hex]) => hex);

  let dominant: string | null = null;
  for (const [hex, count] of counts) {
    if (!dominant || count > (counts.get(dominant) ?? 0)) dominant = hex;
  }

  return {
    palette,
    harmony: colorHarmony(wardrobe.map((w) => w.color)),
    dominant,
  };
}

/** Colours worth adding, based on the current palette and how often they repeat. */
export function missingColours(wardrobe: ClothingView[], limit = 4): string[] {
  const owned = new Set(analysePalette(wardrobe).palette);
  const suggested = ['#1E3A8A', '#DC2626', '#15803D', '#7C3AED', '#CA8A04', '#DB2777', '#0F766E', '#78350F'];
  const missing: string[] = [];
  for (const hex of suggested) {
    if (missing.length >= limit) break;
    if (!owned.has(hex)) missing.push(hex);
  }
  return missing;
}
