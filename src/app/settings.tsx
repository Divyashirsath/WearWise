import { goBack } from '../../lib/go-back';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { deleteAccount } from '../../lib/account';
import { confirmLogout } from '../../lib/logout';
import { showAlert } from '../../lib/dialog';
import { useAuth } from '../../lib/auth';
import { getPreferences, savePreferences, type UserPreferences } from '../../lib/preferences';
import type { StyleDNA } from '../../lib/style-dna';
import { COLOR_SWATCHES, type Theme } from '../../lib/theme';
import { colorName } from '../../lib/stylist';
import { setThemeOverride, useAppTheme } from '../../lib/use-app-theme';

const STYLE_VIBES = ['minimal', 'balanced', 'bold'] as const;

type ChipOption = { value: string; label: string };

export default function SettingsScreen() {
  const loadFailed = useRef(false);
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [styleDNA, setStyleDNA] = useState<StyleDNA>({ favouriteColours: [], boldness: 'balanced', formality: 'casual', pace: 'normal' });
  const [weatherCondition, setWeatherCondition] = useState('rainy');
  const [weatherTemp, setWeatherTemp] = useState('12');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { preferences: loaded, error } = await getPreferences();
      if (error) loadFailed.current = true;
      if (!active) return;
      setPreferences(loaded);
    })();
    return () => {
      active = false;
    };
  }, []);

  const t = useAppTheme();
  const styles = makeStyles(t);

  const set = <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    setPreferences((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDNAColour = (value: string) => {
    setStyleDNA((prev) => ({
      ...prev,
      favouriteColours: prev.favouriteColours.includes(value)
        ? prev.favouriteColours.filter((c) => c !== value)
        : [...prev.favouriteColours, value],
    }));
  };

  const save = async () => {
    setBusy(true);
    if (loadFailed.current) return showAlert('Not saved', 'Your saved preferences did not load. Reopen this screen and try again.');
    try {
      await savePreferences({
        displayName: preferences.displayName?.trim() || undefined,
        age: preferences.age,
        gender: preferences.gender || undefined,
        styleVibe: preferences.styleVibe,
        styleDNA: preferences.styleDNA ?? styleDNA,
        weather: { condition: weatherCondition.trim() || 'unknown', tempC: Number(weatherTemp) || 18 },
        themePreference: preferences.themePreference,
        // Learned feedback must survive a preference edit, or the AI stylist
        // would start suggesting outfits the user already rejected.
        likedOutfitKeys: preferences.likedOutfitKeys ?? [],
        dislikedOutfitKeys: preferences.dislikedOutfitKeys ?? [],
        updatedAt: new Date().toISOString(),
      });
      showAlert('Saved', 'Your style preferences are updated.');
    } catch (e) {
      showAlert('Could not save', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const renderChip = (selected: boolean, onPress: () => void, label: string) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );

  const genderOptions: ChipOption[] = [
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' },
    { value: 'non-binary', label: 'Non-binary' },
    { value: 'prefer-not-to-say', label: 'Prefer not to say' },
  ];

  const vibeOptions: ChipOption[] = [
    { value: 'minimal', label: 'Minimal' },
    { value: 'balanced', label: 'Balanced' },
    { value: 'bold', label: 'Bold' },
  ];

  const themeOptions: ChipOption[] = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>Style Preferences ⚙️</Text>
        <Text style={styles.subtitle}>Tell us about you so recommendations fit better.</Text>
      </View>

      <View style={styles.card}>
        <Field
          label="Display name"
          value={preferences.displayName ?? ''}
          onChangeText={(t) => set('displayName', t)}
          placeholder="Alex"
        />

        <Field
          label="Age"
          value={preferences.age ? String(preferences.age) : ''}
          onChangeText={(t) => set('age', t ? Number(t) : undefined)}
          placeholder="30"
          keyboardType="number-pad"
        />

        <Text style={styles.label}>Gender</Text>
        <View style={styles.chips}>
          {genderOptions.map((option) =>
            renderChip(preferences.gender === option.value, () => set('gender', option.value), option.label),
          )}
        </View>

        <Text style={styles.label}>Style vibe</Text>
        <View style={styles.chips}>
          {vibeOptions.map((option) =>
            renderChip(preferences.styleVibe === option.value, () => set('styleVibe', option.value as UserPreferences['styleVibe']), option.label),
          )}
        </View>

        <Text style={styles.label}>Style DNA</Text>
        <Text style={styles.hint}>Tell the AI stylist how you like to dress.</Text>

        <Text style={styles.label}>Favourite colours</Text>
        <View style={styles.chips}>
          {COLOR_SWATCHES.map((value) => {
            const selected = styleDNA.favouriteColours.includes(value);
            return (
              <Pressable
                key={value}
                onPress={() => toggleDNAColour(value)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.8 }]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{colorName(value)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Boldness</Text>
        <View style={styles.chips}>
          {(['minimal', 'balanced', 'bold'] as const).map((value) => (
            <Pressable
              key={value}
              onPress={() => setStyleDNA((prev) => ({ ...prev, boldness: value }))}
              accessibilityRole="radio"
              accessibilityState={{ selected: styleDNA.boldness === value }}
              style={({ pressed }) => [styles.chip, styleDNA.boldness === value && styles.chipSelected, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.chipText, styleDNA.boldness === value && styles.chipTextSelected]}>
                {value.charAt(0).toUpperCase() + value.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Formality</Text>
        <View style={styles.chips}>
          {(['casual', 'smart-casual', 'formal'] as const).map((value) => (
            <Pressable
              key={value}
              onPress={() => setStyleDNA((prev) => ({ ...prev, formality: value }))}
              accessibilityRole="radio"
              accessibilityState={{ selected: styleDNA.formality === value }}
              style={({ pressed }) => [styles.chip, styleDNA.formality === value && styles.chipSelected, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.chipText, styleDNA.formality === value && styles.chipTextSelected]}>
                {value === 'smart-casual' ? 'Smart Casual' : value.charAt(0).toUpperCase() + value.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Pace</Text>
        <View style={styles.chips}>
          {(['low', 'normal', 'high'] as const).map((value) => (
            <Pressable
              key={value}
              onPress={() => setStyleDNA((prev) => ({ ...prev, pace: value }))}
              accessibilityRole="radio"
              accessibilityState={{ selected: styleDNA.pace === value }}
              style={({ pressed }) => [styles.chip, styleDNA.pace === value && styles.chipSelected, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.chipText, styleDNA.pace === value && styles.chipTextSelected]}>
                {value.charAt(0).toUpperCase() + value.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Weather look</Text>
        <Text style={styles.hint}>Tell the AI stylist the weather you are dressing for.</Text>

        <Field
          label="Condition"
          value={weatherCondition}
          onChangeText={setWeatherCondition}
          placeholder="rainy, clear, snow…"
        />

        <Field
          label="Temperature (°C)"
          value={weatherTemp}
          onChangeText={(t) => setWeatherTemp(t.replace(/[^0-9]/g, ''))}
          placeholder="12"
          keyboardType="number-pad"
        />

        <Text style={styles.label}>Theme</Text>
        <View style={styles.chips}>
          {themeOptions.map((option) =>
            renderChip(
              preferences.themePreference === option.value,
              () => {
                set('themePreference', option.value as UserPreferences['themePreference']);
                setThemeOverride(option.value as 'light' | 'dark');
              },
              option.label,
            ),
          )}
        </View>

        <Button label="Save preferences" onPress={() => void save()} disabled={busy} loading={busy} style={{ marginTop: 22 }} />
      </View>

      <Button label="Log out" variant="outline" onPress={() => confirmLogout('local')} />
      <Button label="Log out of all devices" variant="ghost" onPress={() => confirmLogout('global')} />
      <Button label="Privacy" variant="ghost" onPress={() => router.push('/privacy' as never)} />
      <Button
        label="Delete my account"
        variant="outline"
        onPress={() =>
          showAlert('Delete account?', 'Your clothes, photos and outfits are removed for good.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete forever', style: 'destructive', onPress: () => void deleteAccount().catch((e) => showAlert('Could not delete', e.message)) },
          ])
        }
      />
      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 16 }} />
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    header: { paddingTop: 24, paddingBottom: 22 },
    title: { fontSize: 30, fontFamily: serif, fontWeight: '400', color: t.ink },
    subtitle: { color: t.inkSoft, marginTop: 8, fontSize: 15 },
    card: { backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 20 },
    label: { fontSize: 13, fontWeight: '700', color: t.inkSoft, marginTop: 16, marginBottom: 8 },
    hint: { fontSize: 13, color: t.inkSoft, lineHeight: 19, marginTop: -6, marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap' },
    chip: {
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface,
    },
    chipSelected: { backgroundColor: t.ink, borderColor: t.ink },
    chipText: { fontSize: 14, fontWeight: '600', color: t.ink },
    chipTextSelected: { color: t.onInk },
  });
}
