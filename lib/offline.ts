import './persist-session';
import { supabase } from './supabase';
import type { Clothing } from './types';

/** A copy of the wardrobe details (not photos) kept on the device for offline use. */
const KEY = 'wearwise-wardrobe';

async function userId(): Promise<string | undefined> {
  return (await supabase.auth.getSession()).data.session?.user.id;
}

export async function cacheWardrobe(rows: Clothing[]): Promise<void> {
  try {
    localStorage.setItem(KEY, JSON.stringify({ user: await userId(), rows }));
  } catch {
    // Storage full or blocked: the app still works online.
  }
}

export async function cachedWardrobe(): Promise<Clothing[] | null> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved && saved.user === (await userId()) ? saved.rows : null;
  } catch {
    return null;
  }
}

supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing to clear.
    }
  }
});
