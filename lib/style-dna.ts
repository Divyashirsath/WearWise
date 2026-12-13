import type { ClothingView } from './types';
import type { UserPreferences } from './preferences';

/**
 * The personal style DNA: the stable facts of *who* the user dresses.
 *
 * It is derived from what the user told us (preferences) and what they own
 * (wardrobe), then fed back into every recommendation so the AI stylist stops
 * guessing and starts personalising.
 */
export type StyleDNA = {
  /** Colours the user consistently gravitates towards. */
  favouriteColours: string[];
  /** How bold the user likes their wardrobe to be. */
  boldness: 'minimal' | 'balanced' | 'bold';
  /** The formality the user typically dresses to. */
  formality: 'casual' | 'smart-casual' | 'formal';
  /** How many outfits the user wants per week. */
  pace: 'low' | 'normal' | 'high';
};

export const DEFAULT_STYLE_DNA: StyleDNA = {
  favouriteColours: [],
  boldness: 'balanced',
  formality: 'casual',
  pace: 'normal',
};

/**
 * Builds the style DNA for a user. Favourite colours fall back to the most
 * common colours in their wardrobe when they have not picked any yet.
 */
export function buildStyleDNA(preferences: UserPreferences, wardrobe: ClothingView[]): StyleDNA {
  const favourite = preferences.styleDNA?.favouriteColours ?? [];

  const counts = new Map<string, number>();
  for (const item of wardrobe) {
    counts.set(item.color, (counts.get(item.color) ?? 0) + 1);
  }
  const topColours = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([hex]) => hex);

  return {
    favouriteColours: favourite.length > 0 ? favourite : topColours,
    boldness: preferences.styleDNA?.boldness ?? preferences.styleVibe ?? DEFAULT_STYLE_DNA.boldness,
    formality: preferences.styleDNA?.formality ?? DEFAULT_STYLE_DNA.formality,
    pace: preferences.styleDNA?.pace ?? DEFAULT_STYLE_DNA.pace,
  };
}

/** A single user fashion signal: an outfit they loved, or rejected. */
export type LearnedOutfitSignal = {
  key: string;
  liked: boolean;
  /** Colours worn in the liked outfit; used to grow the style DNA. */
  colours: string[];
};

/**
 * Applies learned signals (likes / dislikes) onto a preference set so future
 * recommendations are personalised from real behaviour, not just stated taste.
 */
export function applyLearnedSignals(preferences: UserPreferences, signals: LearnedOutfitSignal[]): UserPreferences {
  const likedKeys = new Set(preferences.likedOutfitKeys ?? []);
  const dislikedKeys = new Set(preferences.dislikedOutfitKeys ?? []);
  const favouriteColours = new Set(preferences.styleDNA?.favouriteColours ?? []);

  for (const signal of signals) {
    if (signal.liked) {
      likedKeys.add(signal.key);
      for (const colour of signal.colours) favouriteColours.add(colour);
    } else {
      dislikedKeys.add(signal.key);
    }
  }

  const next: UserPreferences = { ...preferences };
  next.likedOutfitKeys = [...likedKeys];
  next.dislikedOutfitKeys = [...dislikedKeys];
  if (preferences.styleDNA) {
    next.styleDNA = { ...preferences.styleDNA, favouriteColours: [...favouriteColours] };
  }
  return next;
}

/** Human-readable summary used in prompts and on-screen copy. */
export function describeStyleDNA(dna: StyleDNA): string {
  const colours = dna.favouriteColours.length > 0 ? dna.favouriteColours.join(', ') : 'not yet set';
  const boldness = dna.boldness.charAt(0).toUpperCase() + dna.boldness.slice(1);
  const formality = dna.formality.replace(/-/g, ' ');
  const pace = dna.pace.charAt(0).toUpperCase() + dna.pace.slice(1);

  return [
    `Style DNA — favourite colours: ${colours}.`,
    `Boldness: ${boldness}. Formality: ${formality}. Pace: ${pace} outfits a week.`,
  ].join(' ');
}
