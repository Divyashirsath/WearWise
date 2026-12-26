# WearWise ✨

Your wardrobe. Your style. Your AI stylist.

An Expo app that keeps your wardrobe on your phone and builds an outfit for
whatever you have on — office, college, a party, or just coffee.

## Stack

| Piece       | Choice                                        |
| ----------- | --------------------------------------------- |
| Framework   | Expo SDK 57, expo-router (file-based routes)  |
| Backend     | Supabase — Postgres, Auth, Storage, RLS       |
| Session     | `expo-sqlite` localStorage shim + auto-refresh |

## Setup

### 1. Install

```bash
npm install
```

### 2. Environment

```bash
copy .env.example .env    # Windows
cp .env.example .env      # macOS / Linux
```

Fill in the two values from **Supabase → Project Settings → API**. `.env` is
gitignored. The `EXPO_PUBLIC_` prefix inlines these into the app bundle, so only
ever put the *publishable* key here — never a `service_role` or secret key. Your
data is protected by row level security, not by the key being hidden.

### 3. Database

In the **Supabase SQL Editor**:

1. On an existing project, run [`supabase/audit.sql`](supabase/audit.sql) (read-only) first and back up your data.
2. Run [`supabase/schema.sql`](supabase/schema.sql). It only creates what is missing and never drops tables.
3. Run each file in [`supabase/migrations/`](supabase/migrations) in name order.

To undo a migration, run its file in [`supabase/rollback/`](supabase/rollback).

### Checks

```bash
npm run typecheck
npm run verify
npm run test:db                      # needs PostgreSQL server binaries
npm run build:e2e && npm run test:e2e   # needs: pip install playwright && playwright install chromium
```

`build:e2e` leaves a mock-configured build in `dist/`. Rebuild before deploying.

### 4. Run

```bash
npx expo start
```

Then press `i` for the iOS simulator, `a` for Android, or `w` for the web.
Camera capture needs a physical device; the gallery flow works everywhere.

## Note on Node

The app itself is fine on Node 20, but Expo's **static** web rendering runs your
code inside Node, where `supabase-js` needs a global `WebSocket` that only landed
in Node 22. This project sets `web.output` to `single` (an SPA) to avoid that
entirely, which is also the right shape for an auth-gated app — there is no
session on the server to render against.

## How the stylist works

`lib/stylist.ts` scores every combination in your wardrobe rather than calling a
remote model, so it works offline and costs nothing.

**Two archetypes.** A dress is the whole outfit, so it is paired with shoes
alone; otherwise a top and bottom are paired with shoes. A wardrobe that is all
dresses is a perfectly valid wardrobe, so neither form is treated as required —
the screen only asks for what is genuinely missing.

**Scoring**, highest weight first:

| Factor | Weight | Meaning |
| ------ | ------ | ------- |
| occasion fit | 50% | items you tagged for the plan, or left untagged (versatile) |
| colour harmony | 35% | pairwise agreement in HSL space |
| freshness | 15% | combinations already logged rank lower |
| finishing pieces | +13% | a bonus for an outerwear or accessory the occasion wants |

Colour agreement is computed pairwise: monochrome scores 1.0, analogous 0.85,
complementary 0.9, and anything else falls away — but **neutrals are treated as
compatible with everything**, because that is how people actually dress.

Outerwear and accessories are generated as *variants* of each base outfit and
scored alongside it, so a clashing layer loses the ranking rather than being
forced onto you.

To swap in an LLM later, `generateOutfits()` is the only seam you need: hand it
the wardrobe and return an `Outfit[]`.

## Smart input

Typing a name fills in the rest. `lib/garment-intel.ts` maps the words you use
onto the fields you would otherwise have to pick from six lists:

| You type | It infers |
| --- | --- |
| `navy hoodie` | Top · Navy |
| `black leather boots` | Shoes · Black |
| `red midi dress` | Dress · Red |
| `navy raincoat` | Outerwear · Navy |

Longer keywords win, so `t-shirt` beats `shirt` and `ankle boots` beats `boots`.
Every guess is a suggestion shown in plain language, and the moment you pick a
category or colour yourself the guess stops interfering with your choice.

## Tests

```bash
npm run verify
```

38 checks over the recommendation engine, colour maths and name inference. This
exists because a broken helper in the combination generator once made the
stylist return **zero outfits for every input** while still typechecking and
bundling perfectly — the kind of failure no compiler catches.

## Project layout

```
app/                    routes (index, wardrobe, add-clothes, outfit, login)
components/             Screen, Button, Field
lib/
  supabase.ts           client, session persistence, token auto-refresh
  persist-session.ts    native session store (+ .web.ts no-op)
  auth.tsx              AuthProvider + useAuth
  wardrobe.ts           queries, photo upload, outfit history
  stylist.ts            the recommendation engine
  garment-intel.ts      name -> category and colour
  outfit-key.ts         order-independent outfit identity
  haptics.ts            fire-and-forget selection feedback
  types.ts              shared row and domain types
  theme.ts              colours and swatches
scripts/
  verify-stylist.ts     engine checks
supabase/schema.sql     tables, RLS and storage policies
```

## Security notes

- Every query is scoped by `auth.uid()` in Postgres, never by a client-supplied
  user id — a forged request cannot reach another user's rows.
- Wardrobe photos live in a **private** bucket under `<user_id>/`. The app mints
  short-lived signed URLs on demand rather than storing a permanent URL.
- If the row insert fails after a photo has uploaded, the photo is deleted
  again, so retries do not accumulate dead objects in storage.
- `EXPO_PUBLIC_SUPABASE_URL` throwing at startup beats a client silently built
  with `undefined` and failing later with an opaque network error. The check
  also calls out the most common mistake explicitly: swapped URL and key.

## Deployment

### Web (static export)

```bash
npx expo export --platform web   # -> dist/
```

`app.json` sets `"web": { "output": "single" }`, so `dist/` is a self-contained
SPA. Host the `dist/` folder on any static host (S3 + CloudFront, Netlify,
Vercel, GitHub Pages, …) and point the domain at it.

### Native (EAS Build)

```bash
eas build --profile preview   # installable preview build
eas build --profile production # store build
```

`eas.json` holds the `preview` and `production` profiles. `eas` must be
installed locally (`npm i -D eas-cli`) and authenticated (`eas whoami`).

### Before store/public builds

- Fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  in `.env` (gitignored).
- Add the AI keys you want (`EXPO_PUBLIC_LLM_PROVIDER`, `EXPO_PUBLIC_OPENAI_API_KEY`,
  `EXPO_PUBLIC_ANTHROPIC_API_KEY`, `EXPO_PUBLIC_OPENAI_IMAGE_MODEL`) if you want the
  live LLM stylist and try-on image generation.
- Run `supabase/schema.sql` against the Supabase project (SQL Editor → run).
