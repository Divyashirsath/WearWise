import { OCCASIONS, type Clothing, type Occasion } from './types';

/** What the question is about, so the free stylist can answer without any AI. */
export function readQuestion(text: string, fallback: Occasion): { occasion: Occasion; wantsGaps: boolean } {
  const q = text.toLowerCase();
  return {
    occasion: OCCASIONS.find((o) => q.includes(o)) ?? fallback,
    wantsGaps: /missing|need|buy/.test(q),
  };
}

export function gapReply(items: Pick<Clothing, 'category'>[]): string {
  const missing = (['top', 'bottom', 'shoes', 'outerwear'] as const).filter((c) => !items.some((i) => i.category === c));
  const names = { top: 'a top', bottom: 'a bottom', shoes: 'shoes', outerwear: 'a jacket or layer' };
  return missing.length
    ? `Your wardrobe has no ${missing.map((c) => names[c]).join(', ')} yet. Adding these would unlock more outfits.`
    : 'You have the basics covered: tops, bottoms, shoes and a layer.';
}
