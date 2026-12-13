/**
 * Native only — Metro picks this file on iOS/Android and the `.web.ts` sibling
 * on web.
 *
 * This swaps the global `localStorage` for a SQLite-backed KV store so the
 * Supabase session survives without hitting iOS SecureStore's ~2 KB value
 * limit. It must be imported before `createClient`, which reads localStorage at
 * construction time.
 */
import 'expo-sqlite/localStorage/install';

export const sessionBacking = 'expo-sqlite';
