/** Shared visual tokens and colour palettes. Pure data only — no React here. */

export const lightTheme = {
  bg: '#F8F7F4',
  surface: '#FFFFFF',
  surfaceAlt: '#EDEBE6',
  border: '#DDD9D2',
  ink: '#111111',
  inkSoft: '#6E6A63',
  accent: '#6C4EFF',
  danger: '#C2410C',
  dangerSurface: '#FEF3E6',
  /** Text/icon colour on top of `ink` (which is always a filled surface). */
  onInk: '#FFFFFF',
} as const;

export const darkTheme = {
  bg: '#0E0E13',
  surface: '#17171D',
  surfaceAlt: '#1F1F27',
  border: '#2C2C36',
  ink: '#F5F5F4',
  inkSoft: '#A8A29E',
  accent: '#8B7CFF',
  danger: '#F97316',
  dangerSurface: '#3B2418',
  onInk: '#0E0E13',
} as const;

export type Theme = typeof lightTheme | typeof darkTheme;

/** Colour swatches offered when saving a garment. */
export const COLOR_SWATCHES = [
  '#111111', // black
  '#4B5563', // charcoal
  '#9CA3AF', // grey
  '#E5E7EB', // light grey
  '#FFFFFF', // white
  '#F5F5DC', // cream
  '#B45309', // brown
  '#78350F', // dark brown
  '#1E3A8A', // navy
  '#3B82F6', // blue
  '#0F766E', // teal
  '#15803D', // green
  '#65A30D', // olive
  '#CA8A04', // mustard
  '#F59E0B', // orange
  '#DC2626', // red
  '#DB2777', // pink
  '#7C3AED', // purple
] as const;

export const COLOR_NAMES: Record<string, string> = {
  '#111111': 'Black',
  '#4B5563': 'Charcoal',
  '#9CA3AF': 'Grey',
  '#E5E7EB': 'Light grey',
  '#FFFFFF': 'White',
  '#F5F5DC': 'Cream',
  '#B45309': 'Brown',
  '#78350F': 'Dark brown',
  '#1E3A8A': 'Navy',
  '#3B82F6': 'Blue',
  '#0F766E': 'Teal',
  '#15803D': 'Green',
  '#65A30D': 'Olive',
  '#CA8A04': 'Mustard',
  '#F59E0B': 'Orange',
  '#DC2626': 'Red',
  '#DB2777': 'Pink',
  '#7C3AED': 'Purple',
};
