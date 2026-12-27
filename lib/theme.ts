/** Shared visual tokens and colour palettes. Pure data only — no React here. */

export const lightTheme = {
  bg: '#F8F6F2',
  surface: '#FFFFFF',
  surfaceAlt: '#E9E1D6',
  border: '#DDD3C6',
  ink: '#252525',
  inkSoft: '#6E6A63',
  accent: '#7D6B59',
  danger: '#C2410C',
  dangerSurface: '#FEF3E6',
  /** Text/icon colour on top of `ink` (which is always a filled surface). */
  onInk: '#FFFFFF',
} as const;

export const darkTheme = {
  bg: '#191817',
  surface: '#232120',
  surfaceAlt: '#2E2B28',
  border: '#3D3833',
  ink: '#F5F5F4',
  inkSoft: '#A8A29E',
  accent: '#C4B4A2',
  danger: '#F97316',
  dangerSurface: '#3B2418',
  onInk: '#191817',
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
