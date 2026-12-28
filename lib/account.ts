import { supabase } from './supabase';

/** Permanently removes the signed-in user's photos, rows and login. */
export async function deleteAccount(): Promise<void> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Please sign in again.');
  const bucket = supabase.storage.from('wardrobe');
  for (;;) {
    const { data: files, error } = await bucket.list(data.user.id, { limit: 100 });
    if (error) throw error;
    if (!files?.length) break;
    const { data: removed, error: removeError } = await bucket.remove(files.map((f) => `${data.user.id}/${f.name}`));
    if (removeError || !removed?.length) throw removeError ?? new Error('Could not delete your photos.');
  }
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' });
}
