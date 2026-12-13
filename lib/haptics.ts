import * as Haptics from 'expo-haptics';

/**
 * Haptics are a nicety, never a requirement: unsupported on web, on some
 * Android devices, and on the iOS Simulator. Every call is fire-and-forget and
 * swallows failures so a missing capability can never break a user action.
 */
function fire(fn: () => Promise<unknown>): void {
  try {
    void fn().catch(() => {});
  } catch {
    // Capability genuinely absent — ignore.
  }
}

export const haptics = {
  /** For picking an option from a set. */
  select: () => fire(() => Haptics.selectionAsync()),
  /** For a completed action, such as saving. */
  success: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** For a rejected action. */
  warn: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
