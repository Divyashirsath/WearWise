/** Shape of the rows returned by the queries in `lib/wardrobe.ts`. */

export const CATEGORIES = [
  'top',
  'bottom',
  'dress',
  'shoes',
  'outerwear',
  'accessory',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const OCCASIONS = [
  'office',
  'college',
  'casual',
  'party',
  'sport',
  'date',
] as const;

export type Occasion = (typeof OCCASIONS)[number];

export type Clothing = {
  id: string;
  user_id: string;
  name: string;
  category: Category;
  color: string;
  occasions: Occasion[];
  image_path: string | null;
  in_wash?: boolean;
  favourite?: boolean;
  created_at: string;
};

export type ClothingDraft = {
  name: string;
  category: Category;
  color: string;
  occasions: Occasion[];
  image_path: string | null;
};

/** A garment plus a short-lived URL that an `<Image>` can actually load. */
export type ClothingView = Clothing & { imageUrl: string | null };

export type Outfit = {
  /** Stable key for this combination, used to avoid repeats. */
  key: string;
  occasion: Occasion;
  items: ClothingView[];
  /** Short human-readable justification shown on the outfit screen. */
  reason: string;
};

/** Everything the AI stylist detected about one garment, straight from a photo. */
export type GarmentDetection = {
  name: string;
  category: Category;
  color: string;
  /** Descriptive weave/fibre hint such as "striped" or "plaid". */
  pattern: string;
  /** The specific garment type, such as "hoodie" or "blazer". */
  type: string;
  /** Best-guess confidence, 0..1. Presented tentatively when low. */
  confidence: number;
};

export const CATEGORY_LABELS: Record<Category, string> = {
  top: 'Top',
  bottom: 'Bottom',
  dress: 'Dress',
  shoes: 'Shoes',
  outerwear: 'Outerwear',
  accessory: 'Accessory',
};

export const CATEGORY_EMOJI: Record<Category, string> = {
  top: '👕',
  bottom: '👖',
  dress: '👗',
  shoes: '👟',
  outerwear: '🧥',
  accessory: '🧢',
};

export const OCCASION_LABELS: Record<Occasion, string> = {
  office: 'Office',
  college: 'College',
  casual: 'Casual',
  party: 'Party',
  sport: 'Sport',
  date: 'Date',
};

export const OCCASION_EMOJI: Record<Occasion, string> = {
  office: '🏢',
  college: '🎓',
  casual: '☕',
  party: '🎉',
  sport: '🏃',
  date: '💘',
};
