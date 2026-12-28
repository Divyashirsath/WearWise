import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Text } from 'react-native';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { showAlert } from '../../lib/dialog';
import { readRecoveryLink } from '../../lib/reset-link';
import { supabase } from '../../lib/supabase';
import { useAppTheme } from '../../lib/use-app-theme';

/** On web, read the recovery link before the address changes. */
const webLink = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : null;

export default function ResetPasswordScreen() {
  const t = useAppTheme();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const appLink = Linking.useLinkingURL(); // the link that opened the phone app

  async function save() {
    if (password.length < 8) return showAlert('Password too short', 'Use at least 8 characters.');
    setBusy(true);
    const tokens = readRecoveryLink(webLink ?? appLink);
    let error = new Error('This link has expired. Request a new one from the sign-in screen.') as Error | null;
    if (tokens) {
      ({ error } = await supabase.auth.setSession(tokens));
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
