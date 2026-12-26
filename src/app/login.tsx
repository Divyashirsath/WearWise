import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { showAlert } from '../../lib/dialog';
import { useAuth } from '../../lib/auth';
import { getPreferences } from '../../lib/preferences';
import { useAppTheme } from '../../lib/use-app-theme';
import { type Theme } from '../../lib/theme';

type Mode = 'signin' | 'signup';

const FEATURES = [
  { emoji: '🤖', title: 'AI Stylist', sub: 'Outfits from your wardrobe' },
  { emoji: '🧠', title: 'Smart Closet', sub: 'AI reads your clothes' },
  { emoji: '🪞', title: 'Virtual Try-On', sub: 'See it on you' },
];

export default function LoginScreen() {
  const t = useAppTheme();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = makeStyles(t);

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
      <View style={styles.hero}>
        <View style={styles.brandBadge}>
          <Text style={styles.brandEmoji}>✨</Text>
        </View>
        <Text style={styles.brandName}>WearWise</Text>
        <Text style={styles.headline}>Wear wise.</Text>
        <Text style={styles.sub}>Your wardrobe. Your style. Your AI stylist.</Text>
      </View>

      <View style={styles.features}>
        {FEATURES.map((f) => (
          <View key={f.title} style={styles.featureCard}>
            <Text style={styles.featureEmoji}>{f.emoji}</Text>
            <Text style={styles.featureTitle}>{f.title}</Text>
            <Text style={styles.featureSub}>{f.sub}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: t.surface }]}>
        <Text style={styles.cardTitle}>{isSignUp ? 'Create your account' : 'Welcome back'}</Text>

        <View style={styles.segment}>
          {(['signin', 'signup'] as const).map((m) => {
            const on = mode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.segmentBtn, on && styles.segmentBtnOn, pressed && { opacity: 0.8 }]}
              >
                <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{m === 'signin' ? 'Sign In' : 'Create Account'}</Text>
              </Pressable>
            );
          })}
        </View>

        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
        />

        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          secureTextEntry
          autoComplete={isSignUp ? 'new-password' : 'current-password'}
          textContentType="password"
        />

        <Button label={isSignUp ? 'Create Account' : 'Sign In'} onPress={() => void submit()} disabled={busy} loading={busy} style={{ alignSelf: 'stretch' }} />

        <Button
          label={isSignUp ? 'I already have an account' : 'Create a new account'}
          variant="ghost"
          onPress={() => setMode(isSignUp ? 'signin' : 'signup')}
          style={{ alignSelf: 'center', marginTop: 8 }}
        />

        <Text style={styles.privacy}>Your wardrobe is private to your account and never shown to anyone else.</Text>
      </View>

      <Button label="← Back" variant="ghost" onPress={() => router.back()} style={{ marginTop: 18 }} />
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    hero: { alignItems: 'center', paddingTop: 44, paddingBottom: 8 },
    brandBadge: { width: 84, height: 84, borderRadius: 26, backgroundColor: t.ink, alignItems: 'center', justifyContent: 'center' },
    brandEmoji: { fontSize: 40, color: t.onInk },
    brandName: { fontSize: 15, fontWeight: '800', letterSpacing: 4, textTransform: 'uppercase', color: t.ink, marginTop: 18 },
    headline: { fontSize: 42, fontWeight: '800', lineHeight: 52, letterSpacing: -0.8, color: t.ink, textAlign: 'center', marginTop: 16 },
    sub: { color: t.inkSoft, textAlign: 'center', marginTop: 12, fontSize: 15, lineHeight: 22 },

    features: { flexDirection: 'row', marginTop: 30, gap: 10 },
    featureCard: { flex: 1, backgroundColor: t.surface, borderRadius: 18, borderWidth: 1, borderColor: t.border, padding: 14, alignItems: 'center' },
    featureEmoji: { fontSize: 22, color: t.ink },
    featureTitle: { fontSize: 12, fontWeight: '700', color: t.ink, marginTop: 8 },
    featureSub: { fontSize: 10, color: t.inkSoft, marginTop: 2, textAlign: 'center' },

    card: { backgroundColor: t.surface, borderRadius: 24, borderWidth: 1, borderColor: t.border, padding: 22, marginTop: 28 },
    cardTitle: { fontSize: 22, fontWeight: '800', color: t.ink, marginBottom: 18 },
    segment: { flexDirection: 'row', backgroundColor: t.surfaceAlt, borderRadius: 14, padding: 4, marginBottom: 18 },
    segmentBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
    segmentBtnOn: { backgroundColor: t.ink },
    segmentText: { fontSize: 14, fontWeight: '700', color: t.ink },
    segmentTextOn: { color: t.onInk },
    privacy: { color: t.inkSoft, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 16 },
  });
}
