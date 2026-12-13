import { COLOR_NAMES } from './theme';
import { CATEGORIES, CATEGORY_LABELS, type Category, type GarmentDetection } from './types';
import { askLlmVision, isLlmConfigured, parseJsonObject, type GarmentImage } from './llm';

/**
 * Guesses what a garment is from the name the user typed.
 *
 * This exists to remove the fiddly part of adding clothes. Picking a category
 * and a colour from six lists for every item adds up; typing "navy hoodie" and
 * having both fields fill themselves in is much faster. Every guess is only a
 * suggestion — the UI always shows it and the user can override it.
 */

type Guess = {
  category: Category | null;
  colorHex: string | null;
  /** Best-guess confidence, 0..1. Low values should be presented tentatively. */
  confidence: number;
};

/**
 * Keywords are matched as substrings, so "raincoat" hits "coat". Longer
 * keywords win, which is why "t-shirt" beats "shirt" and "ankle boots" beats
 * "boots" when both appear.
 */
const CATEGORY_KEYWORDS: Array<[Category, string[]]> = [
  [
    'dress',
    ['dress', 'sundress', 'midi dress', 'maxi dress', 'gown', 'jumpsuit', 'playsuit', 'overalls', 'kaftan', 'romper'],
  ],
  [
    'outerwear',
    ['jacket', 'coat', 'blazer', 'trench', 'parka', 'puffer', 'bomber', 'anorak', 'windbreaker', 'overcoat', 'mac'],
  ],
  [
    'bottom',
    ['jeans', 'trousers', 'pants', 'skirt', 'shorts', 'slacks', 'chinos', 'leggings', 'joggers', 'jogger', 'cargo', 'tights'],
  ],
  [
    'shoes',
    ['sneakers', 'trainers', 'boots', 'sandals', 'heels', 'loafers', 'flats', 'brogues', 'derbies', 'pumps', 'oxfords', 'mules', 'espadrilles', 'shoes', 'heels'],
  ],
  [
    'accessory',
    ['scarf', 'beanie', 'cap', 'hat', 'belt', 'bag', 'handbag', 'tote', 'backpack', 'purse', 'watch', 'sunglasses', 'glasses', 'necklace', 'earrings', 'tie', 'pocket square', 'socks', 'wallet'],
  ],
  [
    'top',
    ['t-shirt', 'tshirt', 'shirt', 'blouse', 'tee', 'sweater', 'jumper', 'hoodie', 'cardigan', 'longsleeve', 'long sleeve', 'polo', 'tank', 'camisole', 'waistcoat', 'top', 'turtleneck', 'henley'],
  ],
];

/**
 * Colours map onto the swatches in `COLOR_SWATCHES` so an inferred value is
 * always a colour the picker can actually display and undo.
 */
const COLOR_KEYWORDS: Array<[string, string[]]> = [
  ['#111111', ['black', 'blk']],
  ['#4B5563', ['charcoal', 'dark grey', 'dark gray', 'graphite', 'slate']],
  ['#9CA3AF', ['grey', 'gray', 'heather']],
  ['#E5E7EB', ['light grey', 'light gray', 'silver', 'ash']],
  ['#FFFFFF', ['white', 'off-white', 'off white', 'ivory', 'optic']],
  ['#F5F5DC', ['cream', 'beige', 'ecru', 'oatmeal', 'oat']],
  ['#B45309', ['tan', 'camel', 'khaki', 'sand', 'wheat']],
  ['#78350F', ['brown', 'chocolate', 'espresso', 'mocha', 'coffee', 'chestnut']],
  ['#1E3A8A', ['navy', 'midnight blue', 'indigo blue']],
  ['#3B82F6', ['blue', 'denim', 'cobalt', 'sky blue', 'azure', 'cobalt blue']],
  ['#0F766E', ['teal', 'turquoise', 'aqua']],
  ['#65A30D', ['olive', 'lime', 'army']],
  ['#15803D', ['green', 'forest', 'emerald', 'sage', 'bottle green']],
  ['#CA8A04', ['mustard', 'ochre', 'gold', 'amber']],
  ['#F59E0B', ['orange', 'rust', 'burnt orange', 'apricot', 'terracotta']],
  ['#DC2626', ['red', 'burgundy', 'maroon', 'crimson', 'scarlet', 'wine']],
  ['#DB2777', ['pink', 'rose', 'blush', 'fuchsia', 'magenta', 'coral pink']],
  ['#7C3AED', ['purple', 'violet', 'lilac', 'lavender', 'plum', 'mauve']],
];

const EMPTY: Guess = { category: null, colorHex: null, confidence: 0 };

export function inferGarment(rawName: string): Guess {
  const name = rawName.toLowerCase().trim();
  if (name.length < 2) return EMPTY;

  return {
    category: bestCategory(name),
    colorHex: bestColor(name),
    confidence: confidenceOf(name),
  };
}

function bestCategory(name: string): Category | null {
  let winner: { category: Category; length: number } | null = null;

  for (const [category, keywords] of CATEGORY_KEYWORDS) {
    for (const keyword of keywords) {
      if (name.includes(keyword) && (!winner || keyword.length > winner.length)) {
        winner = { category, length: keyword.length };
      }
    }
  }

  return winner?.category ?? null;
}

function bestColor(name: string): string | null {
  let winner: { hex: string; length: number } | null = null;

  for (const [hex, keywords] of COLOR_KEYWORDS) {
    for (const keyword of keywords) {
      if (name.includes(keyword) && (!winner || keyword.length > winner.length)) {
        winner = { hex, length: keyword.length };
      }
    }
  }

  return winner?.hex ?? null;
}

/**
 * A single decisive keyword is worth a lot; a vague word like "top" less so.
 * Deliberately conservative — a low number makes the UI phrase the guess as a
 * question rather than assert it.
 */
function confidenceOf(name: string): number {
  let hits = 0;
  if (bestCategory(name)) hits += 1;
  if (bestColor(name)) hits += 1;

  if (hits === 2) return 0.9;
  if (hits === 1) return 0.6;
  return 0;
}

/** "Top · Navy", or null when there is nothing worth showing. */
export function describeGuess(guess: Guess): string | null {
  const parts: string[] = [];
  if (guess.category) parts.push(CATEGORY_LABELS[guess.category]);
  if (guess.colorHex) parts.push(COLOR_NAMES[guess.colorHex] ?? guess.colorHex);
  return parts.length > 0 ? parts.join(' · ') : null;
}

// ---------------------------------------------------------------------------
// AI detection from a photo
// ---------------------------------------------------------------------------

const DETECT_SYSTEM =
  'You are the AI wardrobe assistant inside WearWise. ' +
  'You identify garments in photos. Always answer with a single JSON object.';

const DETECT_PROMPT = [
  'Look at this clothing photo and identify the garment.',
  'Reply with JSON only:',
  '{"name":"...","category":"...","color":"...","pattern":"...","type":"...","confidence":0.0}',
].join(' ');

/**
 * Asks the configured LLM to identify a garment from a photo. Returns null when
 * no key is set, the call fails, or the reply cannot be understood — the keyword
 * based guess in {@link inferGarment} remains as the fallback.
 */
export async function detectGarment(image: GarmentImage): Promise<GarmentDetection | null> {
  if (!isLlmConfigured()) return null;

  const raw = await askLlmVision(image, DETECT_PROMPT);
  const parsed = parseJsonObject(raw);
  if (!parsed) return null;

  const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  const category = typeof parsed.category === 'string' ? (parsed.category as Category) : null;
  const color = typeof parsed.color === 'string' ? parsed.color : '';
  const pattern = typeof parsed.pattern === 'string' ? parsed.pattern : 'solid';
  const type = typeof parsed.type === 'string' ? parsed.type : '';

  if (!name || !category || !color) return null;
  if (!CATEGORIES.includes(category)) return null;

  const confidence = typeof parsed.confidence === 'number' ? Math.min(1, Math.max(0, parsed.confidence)) : 0.5;

  return { name, category, color, pattern, type, confidence };
}
