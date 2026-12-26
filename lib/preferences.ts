import { supabase } from './supabase';
import type { StyleDNA } from './style-dna';

/**
 * Preferences a user declares about themselves and their taste. Stored on the
 * Supabase auth user metadata as a `preferences` object rather than in a bespoke
 * table, which keeps the relational schema small while letting every
 * recommendation read them.
 */
export type UserPreferences = {
  displayName?: string;
  age?: number;
  gender?: string;
  /** How bold the user likes their wardrobe to be. */
  styleVibe?: 'minimal' | 'balanced' | 'bold';
  /** The personal style DNA: colours, boldness, formality, pace. */
  styleDNA?: StyleDNA;
  /** The weather the user is currently dressing for, if known. */
  weather?: { condition: string; tempC: number };
  /** User-chosen app theme. */
  themePreference?: 'light' | 'dark';
  /** Outfit keys the user liked. Future recommendations learn from these. */
  likedOutfitKeys?: string[];
  /** Outfit keys the user rejected. Never suggest these again. */
  dislikedOutfitKeys?: string[];
  updatedAt?: string;
};

export type PreferencesResult = {
  preferences: UserPreferences;
  /** True when the user has filled in any preference beyond the defaults. */
  isEmpty: boolean;
  /** Set when the stored preferences could not be read; do not overwrite them then. */
  error: Error | null;
};

/** Reads the style DNA sub-object out of the raw user metadata safely. */
function parseStyleDNA(raw: Record<string, unknown>): StyleDNA {
  const colours = Array.isArray(raw.favouriteColours) ? raw.favouriteColours.filter((c): c is string => typeof c === 'string') : [];
  const boldness =
    raw.boldness === 'minimal' || raw.boldness === 'balanced' || raw.boldness === 'bold'
      ? (raw.boldness as 'minimal' | 'balanced' | 'bold')
      : 'balanced';
  const formality =
    raw.formality === 'casual' || raw.formality === 'smart-casual' || raw.formality === 'formal'
      ? (raw.formality as 'casual' | 'smart-casual' | 'formal')
      : 'casual';
  const pace = raw.pace === 'low' || raw.pace === 'normal' || raw.pace === 'high' ? (raw.pace as 'low' | 'normal' | 'high') : 'normal';

  return { favouriteColours: colours, boldness, formality, pace };
}

/**
 * Reads the signed-in user's preferences. Returns defaults when none exist.
 */
export async function getPreferences(): Promise<PreferencesResult> {
  const { data, error } = await supabase.auth.getUser();
  const user = data.user;
  const metadata = (user?.user_metadata ?? {}) as Record<string, unknown>;

  const raw = (metadata.preferences ?? {}) as Record<string, unknown>;
  const preferences: UserPreferences = {
    displayName: typeof raw.displayName === 'string' ? raw.displayName : undefined,
    age: typeof raw.age === 'number' ? raw.age : undefined,
    gender: typeof raw.gender === 'string' ? raw.gender : undefined,
    styleVibe:
      raw.styleVibe === 'minimal' || raw.styleVibe === 'balanced' || raw.styleVibe === 'bold'
        ? raw.styleVibe
        : undefined,
    styleDNA: raw.styleDNA && typeof raw.styleDNA === 'object' && !Array.isArray(raw.styleDNA) ? parseStyleDNA(raw.styleDNA as Record<string, unknown>) : undefined,
    weather:
      raw.weather && typeof raw.weather === 'object' && !Array.isArray(raw.weather)
        ? {
            condition: typeof (raw.weather as { condition?: unknown }).condition === 'string' ? (raw.weather as { condition: string }).condition : 'unknown',
            tempC: typeof (raw.weather as { tempC?: unknown }).tempC === 'number' ? (raw.weather as { tempC: number }).tempC : 18,
          }
        : undefined,
    themePreference: raw.themePreference === 'light' || raw.themePreference === 'dark' ? raw.themePreference : undefined,
    likedOutfitKeys: Array.isArray(raw.likedOutfitKeys) ? raw.likedOutfitKeys.filter((k): k is string => typeof k === 'string') : undefined,
    dislikedOutfitKeys: Array.isArray(raw.dislikedOutfitKeys) ? raw.dislikedOutfitKeys.filter((k): k is string => typeof k === 'string') : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };

  const isEmpty = !preferences.displayName && preferences.age === undefined && !preferences.styleVibe && (!preferences.styleDNA || preferences.styleDNA.favouriteColours.length === 0);
  return { preferences, isEmpty, error };
}

/**
 * Persists preferences for the signed-in user. Writes go through the auth
 * metadata endpoint rather than a table, so no migration is required.
 */
export async function savePreferences(preferences: UserPreferences): Promise<void> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error('Not signed in');

  const { error } = await supabase.auth.updateUser({ data: { preferences } });
  if (error) throw new Error(error.message);
}
