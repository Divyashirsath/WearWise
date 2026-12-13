/**
 * Order-independent identity for a set of garment ids, used to recognise an
 * outfit the user has already worn regardless of the order it was logged in.
 *
 * Kept in its own module so the recommendation logic stays free of any React
 * Native or Supabase import and can be exercised in isolation.
 */
export function outfitKey(ids: string[]): string {
  return [...ids].sort().join('|');
}
