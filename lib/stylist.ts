import { COLOR_NAMES } from './theme';
import { OCCASION_LABELS, OCCASIONS } from './types';
import type { Category, Clothing, ClothingView, Occasion, Outfit } from './types';
import type { UserPreferences } from './preferences';
import { outfitKey } from './outfit-key';
import { isLlmConfigured, askLlm, parseJsonObject } from './llm';
import { describeStyleDNA } from './style-dna';

/** An outfit is either a top+bottom or a dress, plus shoes either way. */
const SEPARATES: Category[] = ['top', 'bottom'];

/** Occasions where an extra layer or accessory meaningfully improves the look. */
const WANTS_OUTERWEAR: Occasion[] = ['office', 'party', 'college', 'date'];
const WANTS_ACCESSORY: Occasion[] = ['office', 'party', 'date'];

const PER_SLOT_CANDIDATES = 6;

type Hsl = { h: number; s: number; l: number };

export type StylistResult = {
  /** Ranked best-first. Empty when the wardrobe cannot complete an outfit. */
  outfits: Outfit[];
  /** Slots that still need something before any outfit is possible. */
  missing: Category[];
  wardrobeSize: number;
};

export function generateOutfits(
  wardrobe: ClothingView[],
  occasion: Occasion,
  recentKeys: string[] = [],
  preferences: UserPreferences = {},
): StylistResult {
  const tempC = preferences?.weather?.tempC;
  // Hot days leave the layers at home.
  wardrobe = wardrobe.filter((c) => !c.in_wash && !(tempC !== undefined && tempC >= 26 && c.category === 'outerwear'));
  const has = (slot: Category) => wardrobe.some((c) => c.category === slot);
  const hasShoes = has('shoes');
  const hasSeparates = SEPARATES.every(has);
  const hasDress = has('dress');

  // A wardrobe full of dresses and no separates is a perfectly valid wardrobe,
  // so neither archetype is treated as the required one.
  const canSeparates = hasShoes && hasSeparates;
  const canDress = hasShoes && hasDress;

  if (!canSeparates && !canDress) {
    const missing: Category[] = [];
    if (!hasDress && !hasSeparates) missing.push(...SEPARATES);
    if (!hasShoes) missing.push('shoes');
    return { outfits: [], missing, wardrobeSize: wardrobe.length };
  }

  const recent = new Set(recentKeys);

  // Outerwear and accessories are genuine options, so each base combination is
  // expanded into its variants and the whole set is scored together. That means
  // a clashing layer simply scores badly and loses, instead of being forced.
  const layer = rankCandidates(wardrobe, 'outerwear', occasion)[0];
  const extra = rankCandidates(wardrobe, 'accessory', occasion)[0];
  // Cool weather offers a layer for any occasion.
  const cool = (preferences?.weather?.tempC ?? 99) <= 18;
  const useLayer = Boolean(layer) && (cool || WANTS_OUTERWEAR.includes(occasion));
  const useExtra = Boolean(extra) && WANTS_ACCESSORY.includes(occasion);

  const combos: ClothingView[][] = [];
  const expand = (base: ClothingView[]) => {
    combos.push(base);
    if (useLayer) combos.push([...base, layer!]);
    if (useExtra) combos.push([...base, extra!]);
    if (useLayer && useExtra) combos.push([...base, layer!, extra!]);
  };

  const shoesPool = rankCandidates(wardrobe, 'shoes', occasion);

  if (canSeparates) {
    const tops = rankCandidates(wardrobe, 'top', occasion);
    const bottoms = rankCandidates(wardrobe, 'bottom', occasion);
    for (const [top, bottom, shoes] of combine(tops, bottoms, shoesPool)) {
      expand([top, bottom, shoes]);
    }
  }

  if (canDress) {
    const dresses = rankCandidates(wardrobe, 'dress', occasion);
    for (const [dress, shoes] of combine(dresses, shoesPool)) {
      expand([dress, shoes]);
    }
  }

  const scored = combos
    .map((items) => ({ items, score: score(items, occasion, recent, preferences) + bonus(items, preferences?.weather?.tempC) }))
    .sort((a, b) => b.score - a.score);

  const seen = new Set<string>();
  const disliked = new Set(preferences.dislikedOutfitKeys ?? []);
  const outfits: Outfit[] = [];
  for (const { items } of scored) {
    const key = outfitKey(items.map((i) => i.id));
    if (seen.has(key)) continue;
    if (disliked.has(key)) continue;
    seen.add(key);
    outfits.push({ key, occasion, items, reason: explain(items, occasion) });
  }

  return { outfits, missing: [], wardrobeSize: wardrobe.length };
}

// ---------------------------------------------------------------------------
// AI generation
// ---------------------------------------------------------------------------

const LLM_SYSTEM =
  'You are the AI stylist inside WearWise, a personal wardrobe app. ' +
  'You recommend outfits from a user wardrobe. Always reply with a single JSON object.';

/** The single, AI-facing view of who the user is and what they like. */
export type UserStyleProfile = {
  styleDNA?: UserPreferences['styleDNA'];
  styleVibe?: UserPreferences['styleVibe'];
  favouriteColours: string[];
  topColour: string | null;
  versatile: number;
  wardrobeSize: number;
};

/** Aggregates the user's taste signals into one profile for AI context. */
export function buildUserProfile(wardrobe: ClothingView[], preferences: UserPreferences = {}): UserStyleProfile {
  const counts = new Map<string, number>();
  for (const c of wardrobe) counts.set(c.color, (counts.get(c.color) ?? 0) + 1);
  let topColour: string | null = null;
  let topCount = -1;
  for (const [hex, count] of counts) {
    if (count > topCount) {
      topColour = hex;
      topCount = count;
    }
  }

  return {
    styleDNA: preferences.styleDNA,
    styleVibe: preferences.styleVibe,
    favouriteColours: preferences.styleDNA?.favouriteColours ?? [],
    topColour,
    versatile: wardrobe.filter((c) => c.occasions.length === 0).length,
    wardrobeSize: wardrobe.length,
  };
}

function wardrobeContext(wardrobe: ClothingView[], occasion: Occasion, preferences: UserPreferences): string {
  const profile = buildUserProfile(wardrobe, preferences);
  const lines = wardrobe.map((c) => {
    const wears = c.occasions.length ? `wears: ${c.occasions.join(', ')}` : 'wears: anything';
    return `- ${c.name} (${c.category}) in ${c.color}. ${wears}`;
  });
  const vibe = preferences.styleVibe ? `Style vibe: ${preferences.styleVibe}.` : '';
  const age = preferences.age ? `User age: ${preferences.age}.` : '';
  const gender = preferences.gender ? `User gender: ${preferences.gender}.` : '';
  const dna = profile.styleDNA ? `Personal style DNA: ${describeStyleDNA(profile.styleDNA)}` : '';
  const favouriteColours = profile.favouriteColours.length ? `Favourite colours: ${profile.favouriteColours.join(', ')}.` : '';
  const topColour = profile.topColour ? `Most worn colour: ${profile.topColour}.` : '';
  const likedKeys = preferences.likedOutfitKeys ?? [];
  const dislikedKeys = preferences.dislikedOutfitKeys ?? [];
  const feedbackLines = [
    likedKeys.length ? `The user liked these combinations: ${likedKeys.join(', ')}.` : '',
    dislikedKeys.length ? `The user rejected these combinations: ${dislikedKeys.join(', ')}.` : '',
  ].filter(Boolean);

  return [
    'Wardrobe:',
    ...lines,
    `Occasion: ${OCCASION_LABELS[occasion]}.`,
    vibe,
    age,
    gender,
    dna,
    favouriteColours,
    topColour,
    ...feedbackLines,
    'Pick the best outfit from this wardrobe for the occasion. Reply with JSON only: ' +
      '{"reason": "...", "items": [{"name": "...", "category": "...", "color": "..."}]}',
  ].join('\n');
}

type LlmWantedItem = { name: string; category?: string; color?: string };

function parseLlmJson(raw: string): { reason: string; items: LlmWantedItem[] } | null {
  let text = raw.trim();
  const fence = /```(?:json)?/i.exec(text);
  if (fence?.[0]) text = text.slice((fence.index ?? 0) + fence[0].length).trim();

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  const slice = start >= 0 && end > start ? text.slice(start, end + 1) : text;

  try {
    const parsed = JSON.parse(slice) as { reason?: unknown; items?: unknown };
    const items = Array.isArray(parsed?.items)
      ? (parsed.items as unknown[]).filter((i) => (i as LlmWantedItem)?.name).map((i) => i as LlmWantedItem)
      : [];
    const reason = typeof parsed?.reason === 'string' ? parsed.reason : 'Styled for the occasion.';
    return { reason, items };
  } catch {
    return null;
  }
}

function resolveLlmItems(wardrobe: ClothingView[], wanted: LlmWantedItem[]): ClothingView[] {
  const resolved: ClothingView[] = [];
  const used = new Set<string>();
  for (const w of wanted) {
    const nameKey = (w.name ?? '').trim().toLowerCase();
    const match = wardrobe.find(
      (c) =>
        !used.has(c.id) &&
        (c.name.toLowerCase() === nameKey || c.name.toLowerCase().includes(nameKey) || nameKey.includes(c.name.toLowerCase())),
    );
    if (!match) continue;
    used.add(match.id);
    resolved.push(match);
  }
  return resolved;
}

/** True when the user has rejected this exact combination. */
function isDisliked(key: string, preferences: UserPreferences): boolean {
  return (preferences.dislikedOutfitKeys ?? []).includes(key);
}

/** Asks the configured LLM for one outfit. Returns null when nothing usable came back. */
export async function generateOutfitWithLlm(
  wardrobe: ClothingView[],
  occasion: Occasion,
  preferences: UserPreferences = {},
): Promise<Outfit | null> {
  const raw = await askLlm(wardrobeContext(wardrobe, occasion, preferences));
  const parsed = parseLlmJson(raw);
  if (!parsed) return null;

  const items = resolveLlmItems(wardrobe, parsed.items);
  if (items.length === 0) return null;

  const key = outfitKey(items.map((i) => i.id));
  if (isDisliked(key, preferences)) return null;

  return { key, occasion, items, reason: parsed.reason };
}

/**
 * The single entry point the UI should use: LLM first, deterministic local
 * engine as a graceful fallback when no key is configured or the call fails.
 */
export async function generateOutfitForUser(
  wardrobe: ClothingView[],
  occasion: Occasion,
  recentKeys: string[] = [],
  preferences: UserPreferences = {},
): Promise<Outfit | null> {
  if (wardrobe.length === 0) return null;

  if (isLlmConfigured()) {
    try {
      const llmOutfit = await generateOutfitWithLlm(wardrobe, occasion, preferences);
      if (llmOutfit) return llmOutfit;
    } catch {
      // Missing key, network failure, bad JSON — fall through to the local engine.
    }
  }

  const local = generateOutfits(wardrobe, occasion, recentKeys, preferences);
  return local.outfits[0] ?? null;
}

/**
 * Builds an outfit that contains a specific anchor garment, so the user can
 * ask "what should I wear with my navy dress?" without re-picking everything.
 */
export function generateOutfitWithAnchor(
  wardrobe: ClothingView[],
  anchor: ClothingView,
  occasion: Occasion,
  preferences: UserPreferences = {},
): Outfit | null {
  const { outfits } = generateOutfits(wardrobe, occasion, [], preferences);
  const found = outfits.find((o) => o.items.some((i) => i.id === anchor.id));
  return found ?? null;
}

/** Remixes one outfit: swap a piece, shift the colour story, add an accessory. */
export async function generateOutfitRemix(
  wardrobe: ClothingView[],
  outfit: Outfit,
  occasion: Occasion,
  preferences: UserPreferences = {},
): Promise<Outfit[]> {
  const remixes = await askLlm(
    [
      'You are the AI stylist inside WearWise, a personal wardrobe app.',
      `The user already has this outfit for ${OCCASION_LABELS[occasion]}: ${outfit.items
        .map((i) => `${i.name} (${i.category}, ${i.color})`)
        .join(', ')}.`,
      outfit.reason,
      preferences.styleVibe ? `Style vibe: ${preferences.styleVibe}.` : '',
      'Create one or two remixes of this outfit — for example a different top, a different colour pairing, or an added accessory.',
      'Reply with JSON only: {"remixes":[{"reason":"...","items":[{"name":"..."}]}]}',
    ].join(' '),
  );

  const parsed = parseJsonObject(remixes);
  const wanted = Array.isArray(parsed?.remixes) ? (parsed.remixes as Array<Record<string, unknown>>) : [];
  const results: Outfit[] = [];
  const seen = new Set<string>();
  const disliked = new Set(preferences.dislikedOutfitKeys ?? []);

  for (const entry of wanted) {
    if (results.length >= 2) break;
    const items = resolveLlmItems(wardrobe, ((entry?.items ?? []) as LlmWantedItem[]).filter((i) => i?.name));
    if (items.length === 0) continue;
    const key = outfitKey(items.map((i) => i.id));
    if (seen.has(key)) continue;
    if (disliked.has(key)) continue;
    seen.add(key);
    results.push({ key, occasion, items, reason: typeof entry?.reason === 'string' ? entry.reason : 'A fresh take on your vibe.' });
  }

  return results;
}

/** The weather context the user is dressing for. */
export type WeatherContext = { condition: string; tempC: number };

/**
 * Weather-led outfit: asks the AI stylist for an outfit suited to the current
 * condition and temperature, falling back to the local engine.
 */
export async function generateOutfitForWeather(
  wardrobe: ClothingView[],
  weather: WeatherContext,
  preferences: UserPreferences = {},
): Promise<Outfit | null> {
  if (wardrobe.length === 0) return null;

  const prompt = [
    'You are the AI stylist inside WearWise, a personal wardrobe app.',
    `The user is getting dressed for the weather: ${weather.condition}, ${weather.tempC}°C.`,
    ...wardrobe.map((c) => {
      const wears = c.occasions.length ? `wears: ${c.occasions.join(', ')}` : 'wears: anything';
      return `- ${c.name} (${c.category}) in ${c.color}. ${wears}`;
    }),
    preferences.styleDNA ? `Personal style DNA: ${describeStyleDNA(preferences.styleDNA)}` : '',
    'Recommend the best outfit from this wardrobe for the weather. Reply with JSON only: ' +
      '{"reason": "...", "items": [{"name": "...", "category": "...", "color": "..."}]}',
  ].join(' ');

  if (isLlmConfigured()) {
    const raw = await askLlm(prompt);
    const parsed = parseJsonObject(raw);
    const items = parsed ? resolveLlmItems(wardrobe, ((parsed.items ?? []) as LlmWantedItem[]).filter((i) => i?.name)) : [];
    if (items.length > 0) {
      const occasion: Occasion = 'casual';
      const reason = parsed?.reason && typeof parsed.reason === 'string' ? parsed.reason : 'Styled for the weather.';
      const key = outfitKey(items.map((i) => i.id));
      if (isDisliked(key, preferences)) return null;
      return { key, occasion, items, reason };
    }
  }

  const local = generateOutfits(wardrobe, 'casual', [], preferences);
  return local.outfits[0] ?? null;
}

/** Context for a trip the user is packing for. */
export type TripContext = { days: number; destination?: string; season?: string };

/**
 * Builds a packing plan: an outfit per day of the trip, drawn from the user's
 * wardrobe and shaped by the AI for the destination / season.
 */
export async function generateTripPlan(
  wardrobe: ClothingView[],
  trip: TripContext,
  preferences: UserPreferences = {},
): Promise<Outfit[]> {
  if (wardrobe.length === 0) return [];

  const destination = trip.destination ? `going to ${trip.destination}` : 'going on a trip';
  const season = trip.season ?? 'the current season';

  const prompt = [
    'You are the AI stylist inside WearWise, a personal wardrobe app.',
    `The user is packing for a trip: ${trip.days} days, ${destination}, ${season}.`,
    ...wardrobe.map((c) => {
      const wears = c.occasions.length ? `wears: ${c.occasions.join(', ')}` : 'wears: anything';
      return `- ${c.name} (${c.category}) in ${c.color}. ${wears}`;
    }),
    preferences.styleDNA ? `Personal style DNA: ${describeStyleDNA(preferences.styleDNA)}` : '',
    `Plan ${trip.days} outfits for this trip. Reply with JSON only: {"outfits":[{"reason":"...","items":[{"name":"..."}]}]}`,
  ].join(' ');

  if (isLlmConfigured()) {
    const raw = await askLlm(prompt);
    const parsed = parseJsonObject(raw);
    const wanted = Array.isArray(parsed?.outfits) ? (parsed.outfits as Array<Record<string, unknown>>) : [];
    const results: Outfit[] = [];
    const seen = new Set<string>();
    const disliked = new Set(preferences.dislikedOutfitKeys ?? []);
    for (const entry of wanted) {
      if (results.length >= trip.days) break;
      const items = resolveLlmItems(wardrobe, ((entry?.items ?? []) as LlmWantedItem[]).filter((i) => i?.name));
      if (items.length === 0) continue;
      const key = outfitKey(items.map((i) => i.id));
      if (seen.has(key)) continue;
      if (disliked.has(key)) continue;
      seen.add(key);
      results.push({
        key,
        occasion: 'casual',
        items,
        reason: typeof entry?.reason === 'string' ? entry.reason : 'Packed for the trip.',
      });
    }
    return results;
  }

  const local = generateOutfits(wardrobe, 'casual', [], preferences);
  const first = local.outfits[0];
  if (first && !isDisliked(first.key, preferences)) return [first];
  return [];
}

/**
 * Accessories matcher: suggests (and returns) an accessory that elevates the
 * given outfit, pairing it with the existing pieces rather than replacing them.
 */
export async function matchAccessory(
  wardrobe: ClothingView[],
  outfit: Outfit,
  occasion: Occasion,
  preferences: UserPreferences = {},
): Promise<Outfit | null> {
  if (!isLlmConfigured()) return null;

  const prompt = [
    'You are the AI stylist inside WearWise, a personal wardrobe app.',
    `The user has this outfit for ${OCCASION_LABELS[occasion]}: ${outfit.items
      .map((i) => `${i.name} (${i.category}, ${i.color})`)
      .join(', ')}.`,
    outfit.reason,
    preferences.styleDNA ? `Personal style DNA: ${describeStyleDNA(preferences.styleDNA)}` : '',
    'Suggest one accessory that would elevate this outfit. Reply with JSON only: {"reason": "...", "items": [{"name": "..."}]}',
  ].join(' ');

  const raw = await askLlm(prompt);
  const parsed = parseJsonObject(raw);
  const items = parsed ? resolveLlmItems(wardrobe, ((parsed.items ?? []) as LlmWantedItem[]).filter((i) => i?.name)) : [];
  if (items.length === 0) return null;

  const merged = [...outfit.items, ...items];
  const seen = new Set<string>();
  const unique = merged.filter((i) => {
    if (seen.has(i.id)) return false;
    seen.add(i.id);
    return true;
  });

  const reason = typeof parsed?.reason === 'string' ? parsed.reason : `Accessory pick: ${items.map((i) => i.name).join(', ')} — ${outfit.reason}`;
  return { key: outfitKey(unique.map((i) => i.id)), occasion, items: unique, reason };
}

/** How well the AI thinks the outfit will actually wear. */
export type OutfitRating = { rating: number; comment: string };

/**
 * Rates a generated outfit for the user: how good it is, whether it will work
 * for the occasion, and what to tweak. Returns null when the AI is not configured.
 */
export async function rateOutfit(
  wardrobe: ClothingView[],
  outfit: Outfit,
  occasion: Occasion,
  preferences: UserPreferences = {},
): Promise<OutfitRating | null> {
  if (!isLlmConfigured()) return null;

  const prompt = [
    'You are the AI stylist inside WearWise, a personal wardrobe app.',
    `The user has this outfit for ${OCCASION_LABELS[occasion]}: ${outfit.items
      .map((i) => `${i.name} (${i.category}, ${i.color})`)
      .join(', ')}.`,
    outfit.reason,
    preferences.styleDNA ? `Personal style DNA: ${describeStyleDNA(preferences.styleDNA)}` : '',
    'Rate this outfit from 1 to 10 for wearability and confidence, and say what it does well or what to change. Reply with JSON only: {"rating": 8, "comment": "..."}',
  ].join(' ');

  const raw = await askLlm(prompt);
  const parsed = parseJsonObject(raw);
  const rating = typeof parsed?.rating === 'number' ? Math.round(parsed.rating) : 0;
  const comment = typeof parsed?.comment === 'string' ? parsed.comment : '';
  if (rating < 1 || rating > 10) return null;
  return { rating, comment };
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** Order one slot's garments by how well they suit the occasion. */
function rankCandidates(wardrobe: ClothingView[], slot: Category, occasion: Occasion): ClothingView[] {
  const inSlot = wardrobe.filter((c) => c.category === slot);
  // An untagged garment is versatile. A garment tagged for *other* occasions is
  // only considered when the slot holds nothing suitable.
  const suitable = inSlot.filter((c) => c.occasions.length === 0 || c.occasions.includes(occasion));
  const pool = suitable.length > 0 ? suitable : inSlot;

  return pool
    .slice()
    .sort((a, b) => occasionFit(b, occasion) - occasionFit(a, occasion) || a.name.localeCompare(b.name))
    .slice(0, PER_SLOT_CANDIDATES);
}

function occasionFit(item: Clothing, occasion: Occasion): number {
  if (item.occasions.length === 0) return 0.6;
  return item.occasions.includes(occasion) ? 1 : 0;
}

function score(items: Clothing[], occasion: Occasion, recent: Set<string>, preferences?: UserPreferences): number {
  const fit = items.reduce((sum, item) => sum + occasionFit(item, occasion), 0) / items.length;
  const harmony = colorHarmony(items.map((i) => i.color));
  const freshness = recent.has(outfitKey(items.map((i) => i.id))) ? 0 : 1;

  let bonus = 0;
  if (items.some((i) => i.category === 'outerwear')) bonus += 0.08;
  if (items.some((i) => i.category === 'accessory')) bonus += 0.05;

  const key = outfitKey(items.map((i) => i.id));
  const liked = (preferences?.likedOutfitKeys ?? []).includes(key);
  const disliked = (preferences?.dislikedOutfitKeys ?? []).includes(key);

  const boldness = preferences?.styleDNA?.boldness ?? preferences?.styleVibe ?? 'balanced';
  const vibeWeight = boldness === 'minimal' ? 0.45 : boldness === 'bold' ? 0.4 : 0.35;
  const personalisation = boldness === 'bold' ? 0.05 : boldness === 'minimal' ? -0.05 : 0;

  let total = fit * 0.5 + harmony * vibeWeight + freshness * 0.15 + bonus + personalisation;
  // Learned signals: a combination the user loved is more likely next time, a
  // rejected one should not surface again (it is filtered upstream as well).
  if (liked) total += 0.08;
  if (disliked) total -= 1;

  return total;
}

/**
 * Mean pairwise colour agreement across the outfit, 0..1. Neutrals are treated
 * as compatible with everything, which is how people actually dress.
 */
export function colorHarmony(colors: string[]): number {
  const hsl = colors.map(toHsl).filter((c): c is Hsl => c !== null);
  if (hsl.length < 2) return 1;

  let total = 0;
  let pairs = 0;
  for (let i = 0; i < hsl.length; i += 1) {
    for (let j = i + 1; j < hsl.length; j += 1) {
      total += pairScore(hsl[i], hsl[j]);
      pairs += 1;
    }
  }
  return pairs === 0 ? 1 : total / pairs;
}

function pairScore(a: Hsl, b: Hsl): number {
  if (isNeutral(a) || isNeutral(b)) return 1;

  const diff = Math.abs(a.h - b.h);
  const gap = Math.min(diff, 360 - diff); // 0..180

  if (gap < 20) return 1; // monochrome
  if (gap <= 40) return 0.85; // analogous
  if (Math.abs(gap - 180) <= 20) return 0.9; // complementary
  if (Math.abs(gap - 150) <= 15) return 0.6;
  return 0.35; // clashing
}

function isNeutral(c: Hsl): boolean {
  return c.s < 0.15 || c.l < 0.12 || c.l > 0.93;
}

function toHsl(hex: string): Hsl | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return null;

  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) return { h: 0, s: 0, l };

  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;

  return { h: (h * 60 + 360) % 360, s, l };
}

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

function explain(items: Clothing[], occasion: Occasion): string {
  const find = (slot: Category) => items.find((i) => i.category === slot);

  const dress = find('dress');
  const top = find('top');
  const bottom = find('bottom');
  const shoes = find('shoes');
  const layer = find('outerwear');
  const extra = find('accessory');

  const named = [top, bottom, shoes].filter(Boolean).map((i) => i!.name);
  const occasionWord = OCCASION_LABELS[occasion].toLowerCase();

  // A dress is the outfit, so the sentence leads with it rather than listing it
  // alongside shoes the way a top+bottom read does.
  const parts: string[] = dress
    ? [`${dress.name} does all the work${named.length ? `, with ${named.join(' and ')}` : ''} — ready for ${occasionWord}.`]
    : [`${named.join(', ')} — a solid base for ${occasionWord}.`];

  const harmony = colorHarmony(items.map((i) => i.color));
  if (harmony >= 0.95) {
    parts.push('The colours sit in the same family, so nothing fights for attention.');
  } else if (harmony >= 0.75) {
    parts.push('The colours balance against each other without clashing.');
  } else {
    parts.push('It is a bolder mix — one statement piece, everything else supporting.');
  }

  if (layer) parts.push(`${layer.name} adds the finishing layer.`);
  if (extra) parts.push(`${extra.name} ties it together.`);

  return parts.join(' ');
}

export function colorName(hex: string): string {
  return COLOR_NAMES[hex.toLowerCase()] ?? hex.toUpperCase();
}

export type WardrobeSummary = {
  total: number;
  /** Most common colour, if the wardrobe is big enough for it to mean anything. */
  topColour: { hex: string; count: number } | null;
  /** Items left untagged, i.e. treated as suitable for anything. */
  versatile: number;
  /** Occasions the wardrobe can already dress for end to end. */
  readyFor: Occasion[];
};

export function summarizeWardrobe(wardrobe: ClothingView[]): WardrobeSummary {
  const counts = new Map<string, number>();
  for (const item of wardrobe) {
    counts.set(item.color, (counts.get(item.color) ?? 0) + 1);
  }

  let topColour: WardrobeSummary['topColour'] = null;
  for (const [hex, count] of counts) {
    if (!topColour || count > topColour.count) topColour = { hex, count };
  }

  return {
    total: wardrobe.length,
    topColour,
    versatile: wardrobe.filter((c) => c.occasions.length === 0).length,
    readyFor: OCCASIONS.filter((o) => generateOutfits(wardrobe, o).outfits.length > 0),
  };
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Ripped because a naive triple loop would be a combinatorial explosion. */
function* combine<T>(...pools: T[][]): Generator<T[]> {
  // With no pools left there is exactly one way to fill nothing: the empty
  // choice. Returning early instead would make the innermost level yield
  // nothing at all, silently producing zero combinations.
  if (pools.length === 0) {
    yield [];
    return;
  }

  const [head, ...rest] = pools;
  for (const pick of head) {
    for (const tail of combine(...rest)) {
      yield [pick, ...tail];
    }
  }
}

/** Favourites rank higher, and cool days favour a layer. */
function bonus(items: Clothing[], tempC?: number): number {
  const favourites = items.filter((i) => i.favourite).length * 0.15;
  const layered = tempC !== undefined && tempC <= 18 && items.some((i) => i.category === 'outerwear');
  return favourites + (layered ? 1 : 0);
}
