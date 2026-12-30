import { BUCKET, supabase } from './supabase';
import { cacheWardrobe, cachedWardrobe } from './offline';
import { readPhoto } from './read-photo';
import { outfitKey } from './outfit-key';
import type { Clothing, ClothingDraft, ClothingView, Occasion } from './types';

export type { ClothingView } from './types';
export { outfitKey } from './outfit-key';

const SIGNED_URL_TTL = 60 * 60;

/** Surfaces a Supabase/Postgres error message to the UI without leaking raw SQL. */
function fail(message: string, error: { message: string } | null): never {
  throw new Error(error ? `${message}: ${error.message}` : message);
}

function randomId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Uploads a picked photo to the private `wardrobe` bucket and returns its
 * storage path (not a URL). Paths are permanent; signed URLs are minted on
 * demand by {@link loadWardrobe} so they never outlive the bucket policy.
 */
export async function uploadClothingImage(uri: string, userId: string): Promise<string> {
  const path = `${userId}/${randomId()}.jpg`;

  const buffer = await readPhoto(uri);
  if (!buffer.byteLength) fail('The selected photo is empty', null);

  const { error } = await supabase.storage.from(BUCKET).upload(path, buffer, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) fail('Could not upload your photo. Check your internet and try again', null);

  return path;
}

/** Loads the signed-in user's wardrobe, newest first, with displayable URLs. */
export async function loadWardrobe(): Promise<ClothingView[]> {
  const { data, error } = await supabase
    .from('clothes')
    .select('*')
    .order('created_at', { ascending: false });

  let rows = (data ?? []) as Clothing[];
  if (error) {
    // Offline: show the copy saved on this device, without photos.
    const saved = await cachedWardrobe();
    if (!saved) fail('Could not load your wardrobe', error);
    return saved!.map((row) => ({ ...row, imageUrl: null }));
  }
  await cacheWardrobe(rows);

  const paths = rows.map((r) => r.image_path).filter((p): p is string => Boolean(p));
  if (paths.length === 0) return rows.map((row) => ({ ...row, imageUrl: null }));

  const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_TTL);
  const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  return rows.map((row) => ({
    ...row,
    imageUrl: row.image_path ? (byPath.get(row.image_path) ?? null) : null,
  }));
}

/** Inserts a garment. `user_id` is filled in by RLS, not by the client. */
export async function addClothing(draft: ClothingDraft): Promise<void> {
  const { error } = await supabase.from('clothes').insert({
    name: draft.name,
    category: draft.category,
    color: draft.color,
    occasions: draft.occasions,
    image_path: draft.image_path,
  });
  if (error) fail('Could not save the garment', error);
}

/** Loads a single garment by id, with a displayable signed URL. */
export async function getClothing(id: string): Promise<ClothingView> {
  const { data, error } = await supabase
    .from('clothes')
    .select('*')
    .eq('id', id)
    .single();

  if (error) fail('Could not load that garment', error);

  const row = data as Clothing;
  let imageUrl: string | null = null;
  if (row.image_path) {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls([row.image_path], SIGNED_URL_TTL);
    const entry = (signed ?? []).find((s) => s.path === row.image_path);
    imageUrl = entry?.signedUrl ?? null;
  }

  return { ...row, imageUrl };
}

/** Updates a garment's attributes. */
export async function updateClothing(item: ClothingView): Promise<void> {
  const { error } = await supabase
    .from('clothes')
    .update({
      name: item.name,
      category: item.category,
      color: item.color,
      occasions: item.occasions,
    })
    .eq('id', item.id);
  if (error) fail('Could not save the changes', error);
}

/** Deletes a garment and the photo behind it. */
export async function removeClothing(item: ClothingView): Promise<void> {
  const { error } = await supabase.from('clothes').delete().eq('id', item.id);
  if (error) fail('Could not delete the garment', error);

  if (item.image_path) {
    // Already gone from the bucket, or never uploaded — not worth surfacing.
    await supabase.storage.from(BUCKET).remove([item.image_path]);
  }
}

/**
 * Removes an orphaned upload. Used to roll back when the row insert fails after
 * the photo has already landed in the bucket, so a retry does not accumulate
 * dead objects in storage.
 */
export async function discardClothingImage(path: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([path]);
}

/** Records that the user wore an outfit, so the stylist can avoid repeats. */
export async function logOutfit(occasion: Occasion, itemIds: Array<string | number>): Promise<void> {
  // `Clothing.id` is typed as a string because uuid columns arrive as strings,
  // but a bigint column would arrive as a number. Coercing here keeps a change
  // of key type from failing as an opaque cast error inside PostgREST.
  const { error } = await supabase
    .from('outfits')
    .insert({ occasion, item_ids: itemIds.map(String) });
  if (error) fail('Could not log the outfit', error);
}

/** Keys of recently worn combinations, newest first. */
export async function recentOutfitKeys(limit = 12): Promise<string[]> {
  const { data, error } = await supabase
    .from('outfits')
    .select('item_ids')
    .order('worn_at', { ascending: false })
    .limit(limit);

  if (error) fail('Could not read your outfit history', error);

  return ((data ?? []) as { item_ids: string[] }[]).map((row) => outfitKey(row.item_ids));
}

/** A worn outfit, as stored in the `outfits` table. */
export type OutfitRecord = {
  id: string;
  occasion: Occasion;
  item_ids: string[];
  worn_at: string;
};

/** Loads the user's worn outfits, newest first. */
export async function loadOutfitHistory(limit = 50): Promise<OutfitRecord[]> {
  const { data, error } = await supabase
    .from('outfits')
    .select('id,occasion,item_ids,worn_at')
    .order('worn_at', { ascending: false })
    .limit(limit);

  if (error) fail('Could not read your outfit history', error);
  return (data ?? []) as OutfitRecord[];
}

/** Gives a saved garment a new photo, then removes the old file. */
export async function replacePhoto(item: ClothingView, uri: string): Promise<string> {
  const path = await uploadClothingImage(uri, item.user_id);
  const { error } = await supabase.from('clothes').update({ image_path: path }).eq('id', item.id);
  if (error) {
    await discardClothingImage(path);
    fail('Could not save the new photo', null);
  }
  if (item.image_path) await discardClothingImage(item.image_path);
  return path;
}

export async function setInWash(id: string, inWash: boolean): Promise<void> {
  const { error } = await supabase.from('clothes').update({ in_wash: inWash }).eq('id', id);
  if (error) fail('Could not update the laundry status', null);
}

export async function setFavourite(id: string, favourite: boolean): Promise<void> {
  const { error } = await supabase.from('clothes').update({ favourite }).eq('id', id);
  if (error) fail('Could not save the favourite', null);
}
