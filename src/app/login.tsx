import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { supabase } from '../../lib/supabase';
import { showAlert } from '../../lib/dialog';
import { useAuth } from '../../lib/auth';
import { getPreferences } from '../../lib/preferences';
import { useAppTheme } from '../../lib/use-app-theme';
import { type Theme } from '../../lib/theme';

type Mode = 'signin' | 'signup';

const serif = Platform.select({ web: 'Georgia, "Times New Roman", serif', ios: 'Georgia', default: 'serif' });
/** Fabric swatches fanned like a stylist's mood board. */
const SWATCHES = [
  { color: '#A99B8B', name: 'Taupe', tilt: '-7deg' },
  { color: '#E9E1D6', name: 'Beige', tilt: '2deg' },
  { color: '#6F7568', name: 'Sage', tilt: '8deg' },
];

export default function LoginScreen() {
  const t = useAppTheme();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = makeStyles(t);
  const wide = useWindowDimensions().width >= 800;

  const isSignUp = mode === 'signup';

  async function submit() {
    if (busy) return;
    if (!email.includes('@')) {
      showAlert('Check your email', 'That does not look like an email address.');
      return;
    }
    if (password.length < 8) {
      showAlert('Password too short', 'Use at least 8 characters.');
      return;
    }

    setBusy(true);
    try {
      if (isSignUp) {
        const { needsConfirmation } = await signUp(email.trim(), password);
        if (needsConfirmation) {
          showAlert('Check your inbox', 'Confirm your email address to finish signing up.', [
            { text: 'OK', onPress: () => setMode('signin') },
          ]);
        }
      } else {
        await signIn(email.trim(), password);
        // First run: send the user into the AI style-profile onboarding.
        const { isEmpty } = await getPreferences();
        if (isEmpty) router.replace('/onboarding');
      }
    } catch (error) {
      showAlert('Something went wrong', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScreenScroll>
      <View style={[styles.page, wide && styles.pageWide]}>
        <View style={wide ? [styles.cover, styles.coverWide] : styles.compact}>
          <Text style={styles.masthead}>WEARWISE</Text>
          {wide ? <View style={styles.board} aria-hidden>
            {SWATCHES.map((w) => (
              <View key={w.name} style={[styles.swatch, { transform: [{ rotate: w.tilt }] }]}>
                <View style={[styles.cloth, { backgroundColor: w.color }]} />
                <Text style={styles.swatchName}>{w.name}</Text>
              </View>
            ))}
          </View> : null}
          <Text style={[styles.headline, !wide && styles.headlineSmall]}>Dress smarter.{wide ? '\n' : ' '}<Text style={styles.italic}>Style better.</Text></Text>
          {wide ? <Text style={styles.sub}>Your own wardrobe, styled into outfits for the day ahead.</Text> : null}
        </View>

        <View style={[styles.form, wide && styles.formWide]}>
          <Text style={styles.formTitle}>{isSignUp ? 'Start your wardrobe' : 'Welcome back'}</Text>
          <View style={styles.tabs}>
            {(['signin', 'signup'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === m }}
                style={[styles.tab, mode === m && styles.tabOn]}
              >
                <Text style={[styles.tabText, mode === m && styles.tabTextOn]}>{m === 'signin' ? 'Sign In' : 'Create Account'}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete={isSignUp ? 'new-password' : 'current-password'} textContentType="password" />
          <Button label={isSignUp ? 'Create Account' : 'Sign In'} onPress={() => void submit()} disabled={busy} loading={busy} style={{ alignSelf: 'stretch' }} />
          <Button
            label="Forgot password?"
            variant="ghost"
            onPress={() => {
              if (!email.includes('@')) return showAlert('Enter your email', 'Type your email above, then tap this again.');
              // The phone app gets wearwise://reset-password, which reopens the app.
              const redirectTo = Platform.OS === 'web' ? `${window.location.origin}/reset-password` : Linking.createURL('reset-password');
              void supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo }).then(({ error }) =>
                showAlert(error ? 'Could not send' : 'Check your email', error?.message ?? 'If that account exists, a reset link is on its way.')
              );
            }}
          />
          <Button label="Privacy" variant="ghost" onPress={() => router.push('/privacy' as never)} />
          <Text style={styles.privacy}>Your wardrobe is private to your account.</Text>
          <Button label="← Back" variant="ghost" onPress={() => router.back()} style={{ alignSelf: 'center', marginTop: 8 }} />
        </View>
      </View>
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    page: { paddingVertical: 8, gap: 16 },
    compact: { alignItems: 'center', backgroundColor: t.surfaceAlt, borderTopLeftRadius: 60, borderTopRightRadius: 60, borderRadius: 8, padding: 14 },
    headlineSmall: { fontSize: 18, lineHeight: 24, marginTop: 6 },
    pageWide: { flexDirection: 'row', alignItems: 'center', gap: 48 },
    cover: { backgroundColor: t.surfaceAlt, borderTopLeftRadius: 160, borderTopRightRadius: 160, borderRadius: 8, padding: 24, paddingTop: 48, alignItems: 'center' },
    coverWide: { flex: 1 },
    masthead: { fontFamily: serif, fontSize: 18, letterSpacing: 8, color: t.ink },
    board: { flexDirection: 'row', marginVertical: 32 },
    swatch: { backgroundColor: t.surface, padding: 6, marginHorizontal: -4, borderWidth: 1, borderColor: t.border },
    cloth: { width: 72, height: 104 },
    swatchName: { fontFamily: serif, fontStyle: 'italic', fontSize: 12, color: t.inkSoft, paddingTop: 6 },
    headline: { fontFamily: serif, fontSize: 36, lineHeight: 44, color: t.ink, textAlign: 'center' },
    italic: { fontStyle: 'italic', color: t.accent },
    sub: { color: t.inkSoft, textAlign: 'center', marginTop: 12, fontSize: 15, lineHeight: 22 },
    form: {},
    formWide: { flex: 1 },
    formTitle: { fontFamily: serif, fontSize: 28, color: t.ink, marginBottom: 6 },
    tabs: { flexDirection: 'row', gap: 24, borderBottomWidth: 1, borderColor: t.border, marginBottom: 12 },
    tab: { paddingVertical: 10, borderBottomWidth: 2, borderColor: 'transparent' },
    tabOn: { borderColor: t.ink },
    tabText: { fontSize: 14, color: t.inkSoft },
    tabTextOn: { color: t.ink, fontWeight: '700' },
    privacy: { color: t.inkSoft, fontSize: 13, textAlign: 'center', marginTop: 16 },
  });
}
