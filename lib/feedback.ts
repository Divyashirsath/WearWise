import { getPreferences, savePreferences, type UserPreferences } from './preferences';
import { applyLearnedSignals, type LearnedOutfitSignal } from './style-dna';

let queue: Promise<unknown> = Promise.resolve();

/**
 * Saves one like or dislike. Merges into the freshly stored preferences, one
 * write at a time, so earlier feedback is never overwritten by stale state.
 */
export function recordFeedback(signal: LearnedOutfitSignal): Promise<UserPreferences> {
  const run = queue.then(async () => {
    const { preferences, error } = await getPreferences();
    if (error) throw error;
    // The latest choice wins: an outfit is never both liked and disliked.
    const cleared = {
      ...preferences,
      likedOutfitKeys: preferences.likedOutfitKeys?.filter((k) => k !== signal.key),
      dislikedOutfitKeys: preferences.dislikedOutfitKeys?.filter((k) => k !== signal.key),
    };
    const next = { ...applyLearnedSignals(cleared, [signal]), updatedAt: new Date().toISOString() };
    await savePreferences(next);
    return next;
  });
  queue = run.catch(() => undefined);
  return run;
}
