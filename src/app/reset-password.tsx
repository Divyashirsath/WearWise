import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Text } from 'react-native';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { showAlert } from '../../lib/dialog';
import { supabase } from '../../lib/supabase';
import { useAppTheme } from '../../lib/use-app-theme';

/** Tokens from the emailed recovery link, read before the address changes. */
const link = new URLSearchParams(Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hash.slice(1) : '');

export default function ResetPasswordScreen() {
  const t = useAppTheme();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (password.length < 8) return showAlert('Password too short', 'Use at least 8 characters.');
    setBusy(true);
    const access_token = link.get('access_token');
    const refresh_token = link.get('refresh_token');
    let error = new Error('This link has expired. Request a new one from the sign-in screen.') as Error | null;
    if (link.get('type') === 'recovery' && access_token && refresh_token) {
      ({ error } = await supabase.auth.setSession({ access_token, refresh_token }));
      if (!error) ({ error } = await supabase.auth.updateUser({ password }));
    }
    setBusy(false);
    if (error) return showAlert('Could not change password', error.message);
    showAlert('Password changed', 'You are signed in.', [{ text: 'OK', onPress: () => router.replace('/') }]);
  }

  return (
    <ScreenScroll>
      <Text style={{ fontSize: 30, color: t.ink, marginVertical: 24 }}>New password</Text>
      <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry />
      <Button label="Save password" onPress={() => void save()} loading={busy} disabled={busy} />
    </ScreenScroll>
  );
}
