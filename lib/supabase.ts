import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import './persist-session';

// Installs the SQLite-backed session store on native; a no-op on web. See
// ./persist-session.ts for why this is a platform split rather than an
// unconditional import.

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

/**
 * Fails loudly here rather than letting `createClient` throw something opaque,
 * or worse, building a client with `undefined` that 401s on every later query.
 */
function assertConfigured(): void {
  const missing: string[] = [];
  if (!url) missing.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!publishableKey) missing.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.join(' and ')}. Copy .env.example to .env and fill in the ` +
        'values from Supabase -> Project Settings -> API.',
    );
  }

  // Swapping the two is the single easiest mistake to make, and supabase-js
  // only reports it as "Invalid supabaseUrl", which sends you to the wrong file.
  if (!/^https?:\/\//.test(url!) && /^https?:\/\//.test(publishableKey!)) {
    throw new Error(
      'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY look ' +
        'swapped: the URL slot holds the publishable key and vice versa.',
    );
  }

  // Supabase's dashboard shows several URLs next to each other and it is easy to
  // copy the REST endpoint by mistake. It is accepted here but silently breaks
  // auth, because supabase-js appends /auth/v1 and ends up requesting
  // .../rest/v1/auth/v1/... which does not exist.
  if (/\/rest\/|\/auth\/|\/storage\//i.test(url!)) {
    throw new Error(
      `EXPO_PUBLIC_SUPABASE_URL should be the bare project URL such as ` +
        `https://<project-ref>.supabase.co — not an API endpoint. ` +
        `Copy it from Project Settings -> API -> Project URL.`,
    );
  }
}

assertConfigured();

export const supabase = createClient(url!, publishableKey!, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export const BUCKET = 'wardrobe';

/**
 * Keeps the access token fresh while the app is foregrounded. Without this the
 * token silently expires after an hour and every query starts failing with a
 * 401 until the user signs in again.
 */
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    void supabase.auth.startAutoRefresh();
  } else {
    void supabase.auth.stopAutoRefresh();
  }
});
