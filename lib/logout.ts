import { showAlert } from './dialog';
import { supabase } from './supabase';

/** Asks first, so nobody is logged out by a stray tap. */
export function confirmLogout(scope: 'local' | 'global'): void {
  const all = scope === 'global';
  showAlert(all ? 'Log out of all devices?' : 'Log out?', all ? 'Every phone and computer will need to sign in again.' : 'You will need your password to sign in again.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Log out',
      style: 'destructive',
      onPress: () =>
        void supabase.auth.signOut({ scope }).then(({ error }) => {
          if (error) showAlert('Could not log out', error.message);
        }),
    },
  ]);
}
