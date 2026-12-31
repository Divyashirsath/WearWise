import { goBack } from '../../lib/go-back';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { showAlert } from '../../lib/dialog';
import { useAuth } from '../../lib/auth';
import { getPreferences, savePreferences, type UserPreferences } from '../../lib/preferences';
import { COLOR_SWATCHES, type Theme } from '../../lib/theme';
import { colorName } from '../../lib/stylist';
import { useAppTheme } from '../../lib/use-app-theme';
import type { StyleDNA } from '../../lib/style-dna';

const STYLE_VIBES = ['minimal', 'balanced', 'bold'] as const;
type ChipOption = { value: string; label: string };

export default function OnboardingScreen() {
  const loadFailed = useRef(false);
  const t = useAppTheme();
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [styleDNA, setStyleDNA] = useState<StyleDNA>({ favouriteColours: [], boldness: 'balanced', formality: 'casual', pace: 'normal' });
  const [busy, setBusy] = useState(false);
  const styles = makeStyles(t);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { preferences: loaded, error } = await getPreferences();
      if (error) loadFailed.current = true;
      if (!active) return;
      setPreferences(loaded);
      setStyleDNA(loaded.styleDNA ?? { favouriteColours: [], boldness: 'balanced', formality: 'casual', pace: 'normal' });
    })();
    return () => {
      active = false;
    };
  }, []);

  const set = <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    setPreferences((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDNAColour = (value: string) => {
    setStyleDNA((prev) => ({
      ...prev,
      favouriteColours: prev.favouriteColours.includes(value) ? prev.favouriteColours.filter((c) => c !== value) : [...prev.favouriteColours, value],
    }));
  };

  const save = async () => {
    setBusy(true);
    if (loadFailed.current) return showAlert('Not saved', 'Your saved preferences did not load. Reopen this screen and try again.');
    try {
      await savePreferences({
        ...preferences,
        styleDNA,
        updatedAt: new Date().toISOString(),
      });
      router.replace('/');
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
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.8 }]}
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

  const formalityOptions: ChipOption[] = [
    { value: 'casual', label: 'Casual' },
    { value: 'smart-casual', label: 'Smart Casual' },
    { value: 'formal', label: 'Formal' },
  ];

  const paceOptions: ChipOption[] = [
    { value: 'low', label: 'Low' },
    { value: 'normal', label: 'Normal' },
    { value: 'high', label: 'High' },
  ];

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>Style profile 🧬</Text>
        <Text style={styles.subtitle}>Tell the AI stylist who you are so outfits feel like yours.</Text>
      </View>

      <View style={styles.card}>
        <Field label="Display name" value={preferences.displayName ?? ''} onChangeText={(value) => set('displayName', value)} placeholder="Alex" />
        <Field label="Age" value={preferences.age ? String(preferences.age) : ''} onChangeText={(value) => set('age', value ? Number(value) : undefined)} placeholder="30" keyboardType="number-pad" />

        <Text style={styles.label}>Gender</Text>
        <View style={styles.chips}>
          {genderOptions.map((option) => renderChip(preferences.gender === option.value, () => set('gender', option.value), option.label))}
        </View>

        <Text style={styles.label}>Style vibe</Text>
        <View style={styles.chips}>
          {vibeOptions.map((option) => renderChip(preferences.styleVibe === option.value, () => set('styleVibe', option.value as UserPreferences['styleVibe']), option.label))}
        </View>

        <Text style={styles.label}>Favourite colours</Text>
        <View style={styles.swatches}>
          {COLOR_SWATCHES.map((value) => {
            const selected = styleDNA.favouriteColours.includes(value);
            return (
              <Pressable
                key={value}
                onPress={() => toggleDNAColour(value)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                style={({ pressed }) => [styles.swatch, selected && styles.swatchSelected, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.swatchText}>{selected ? '✓' : ''}</Text>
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
              <Text style={[styles.chipText, styleDNA.boldness === value && styles.chipTextSelected]}>{value.charAt(0).toUpperCase() + value.slice(1)}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Formality</Text>
        <View style={styles.chips}>
          {formalityOptions.map((option) => (
            <Pressable
              key={option.value}
              onPress={() => setStyleDNA((prev) => ({ ...prev, formality: option.value as StyleDNA['formality'] }))}
              accessibilityRole="radio"
              accessibilityState={{ selected: styleDNA.formality === option.value }}
              style={({ pressed }) => [styles.chip, styleDNA.formality === option.value && styles.chipSelected, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.chipText, styleDNA.formality === option.value && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Pace</Text>
        <View style={styles.chips}>
          {paceOptions.map((option) => (
            <Pressable
              key={option.value}
              onPress={() => setStyleDNA((prev) => ({ ...prev, pace: option.value as StyleDNA['pace'] }))}
              accessibilityRole="radio"
              accessibilityState={{ selected: styleDNA.pace === option.value }}
              style={({ pressed }) => [styles.chip, styleDNA.pace === option.value && styles.chipSelected, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.chipText, styleDNA.pace === option.value && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <Button label="Start styling" onPress={() => void save()} disabled={busy} loading={busy} style={{ marginTop: 22 }} />
      </View>

      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 16 }} />
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    header: { paddingTop: 24, paddingBottom: 18 },
    title: { fontSize: 30, fontFamily: serif, fontWeight: '400', color: t.ink },
    subtitle: { color: t.inkSoft, marginTop: 8, fontSize: 15 },
    card: { backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 20, marginTop: 18 },
    label: { fontSize: 13, fontWeight: '700', color: t.inkSoft, marginTop: 16, marginBottom: 8 },
    hint: { fontSize: 13, color: t.inkSoft, lineHeight: 19, marginTop: -6, marginBottom: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
    },
    chipSelected: { backgroundColor: t.ink, borderColor: t.ink },
    chipText: { fontSize: 14, fontWeight: '600', color: t.ink },
    chipTextSelected: { color: t.onInk },
    swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: t.border },
    swatchSelected: { borderWidth: 3, borderColor: t.accent },
    swatchText: { display: 'none' },
  });
}
