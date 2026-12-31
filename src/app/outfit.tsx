import { goBack } from '../../lib/go-back';
import { Field } from '../components/field';
import { fetchWeather, type Weather } from '../../lib/weather';
import { whatsappLink } from '../../lib/share';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View , Linking } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { showAlert } from '../../lib/dialog';
import { colorName, generateOutfits } from '../../lib/stylist';
import { haptics } from '../../lib/haptics';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { CATEGORY_EMOJI, CATEGORY_LABELS, OCCASIONS, OCCASION_LABELS } from '../../lib/types';
import type { Category, Occasion, Outfit } from '../../lib/types';
import type { ClothingView } from '../../lib/wardrobe';
import { loadWardrobe, logOutfit, recentOutfitKeys } from '../../lib/wardrobe';
import { recordFeedback } from '../../lib/feedback';
import { getPreferences, type UserPreferences } from '../../lib/preferences';

/** Remembered while the app is open. */
let lastCity = '';

export default function OutfitScreen() {
  const params = useLocalSearchParams<{ occasion?: string }>();
  const t = useAppTheme();

  // The param arrives as a string from the URL and cannot be trusted.
  const occasion: Occasion | null = useMemo(
    () => (OCCASIONS as readonly string[]).includes(params.occasion ?? '')
      ? (params.occasion as Occasion)
      : null,
    [params.occasion],
  );

  const [items, setItems] = useState<ClothingView[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [result, setResult] = useState<ReturnType<typeof generateOutfits> | null>(null);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [city, setCity] = useState(lastCity);
  const [weather, setWeather] = useState<Weather | null>(null);

  async function useWeather() {
    if (!city.trim()) return showAlert('Which city?', 'Type your city first.');
    try {
      setWeather(await fetchWeather(city));
      lastCity = city;
    } catch (e) {
      showAlert('No weather', e instanceof Error ? e.message : 'Please try again.');
    }
  }

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const [wardrobe, keys, prefs] = await Promise.all([loadWardrobe(), recentOutfitKeys(), getPreferences()]);
        if (!active) return;
        setItems(wardrobe);
        setRecent(keys);
        setPreferences(prefs.preferences);
      } catch (e) {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Something went wrong.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!occasion) {
      setResult(null);
      return;
    }
    let active = true;
    void (async () => {
      // All ranked options, so "Try Another" has something to show.
      // Only live weather counts here; a temperature typed in Settings days ago would be stale.
      setResult(generateOutfits(items, occasion, recent, { ...preferences, weather: weather ?? undefined }));
    })();
    return () => {
      active = false;
    };
  }, [occasion, items, recent, preferences, weather]);

  const current: Outfit | undefined = result?.outfits[index];
  const total = result?.outfits.length ?? 0;

  // Logging an outfit adds it to `recent`, which changes the ranking and can
  // shrink the list. Clamp so the screen can never point past the end.
  useEffect(() => {
    setIndex((i) => (i >= total ? 0 : i));
  }, [total]);

  const styles = makeStyles(t);

  const next = useCallback(() => {
    if (!result || result.outfits.length === 0) return;
    setSaved(false);
    setIndex((i) => (i + 1) % result.outfits.length);
    haptics.select();
  }, [result]);

  async function wearIt() {
    if (!current || !occasion) return;
    try {
      await logOutfit(occasion, current.items.map((i) => i.id));
      // Mark this combination as worn so the next visit ranks it lower.
      setRecent((prev) => [current.key, ...prev]);
      setSaved(true);
      haptics.success();
      next();
      // Wearing an outfit counts as liking it.
      try {
        setPreferences(await recordFeedback({ key: current.key, liked: true, colours: current.items.map((i) => i.color) }));
      } catch (e) {
        showAlert('Outfit logged, but your like was not saved', e instanceof Error ? e.message : 'Please try again.');
      }
    } catch (e) {
      showAlert('Could not save', e instanceof Error ? e.message : 'Please try again.');
    }
  }

  /** Records a rejection so the AI stylist never suggests this combination again. */
  async function rejectIt() {
    if (!current) return;
    try {
      // Updating state removes the rejected outfit from the screen straight away.
      setPreferences(await recordFeedback({ key: current.key, liked: false, colours: [] }));
    } catch (e) {
      showAlert('Could not save your feedback', e instanceof Error ? e.message : 'Please try again.');
      next();
    }
  }

  if (!occasion) {
    return (
      <ScreenScroll>
        <Text style={styles.title}>Today's Outfit</Text>
        <Text style={styles.sub}>Pick a plan first and we'll style you for it.</Text>
        <Button label="Choose a plan" onPress={() => router.replace('/')} style={{ marginTop: 20 }} />
      </ScreenScroll>
    );
  }

  if (loading) {
    return (
      <View style={[{ backgroundColor: t.bg }, styles.center]}>
        <ActivityIndicator size="large" color={t.ink} />
      </View>
    );
  }

  return (
    <ScreenScroll>
      <Text style={styles.kicker}>AI STYLIST ✨</Text>
      <Text style={styles.title}>Today's Outfit</Text>
      <Field label={weather ? `${weather.place}: ${weather.tempC}°C, ${weather.condition}` : 'Your city'} value={city} onChangeText={setCity} placeholder="e.g. Pune" />
      <Button label="Use today’s weather" variant="ghost" onPress={() => void useWeather()} />
      <Text style={styles.sub}>{OCCASION_LABELS[occasion]} · from {items.length} item{items.length === 1 ? '' : 's'}</Text>

      {error ? (
        <View style={[{ backgroundColor: t.surface }, styles.panel, { backgroundColor: t.dangerSurface }]}>
          <Text style={{ color: t.danger, fontWeight: '700' }}>Couldn't load your wardrobe</Text>
          <Text style={{ color: t.danger, marginTop: 6 }}>{error}</Text>
        </View>
      ) : result && result.missing.length > 0 ? (
        <View style={[{ backgroundColor: t.surface }, styles.panel]}>
          <Text style={styles.emptyIcon}>🧺</Text>
          <Text style={styles.emptyTitle}>Almost there</Text>
          <Text style={styles.emptyText}>{missingPhrase(result.missing)} to complete an outfit.</Text>
          <Button label="Add Clothes" onPress={() => router.push('/add-clothes')} style={{ marginTop: 22 }} />
        </View>
      ) : current ? (
        <>
          <View style={[{ backgroundColor: t.surface }, styles.panel]}>
            {current.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={styles.itemThumb}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.itemImage} />
                  ) : (
                    <Text style={styles.itemEmoji}>{CATEGORY_EMOJI[item.category]}</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemMeta}>
                    {CATEGORY_LABELS[item.category]} · {colorName(item.color)}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <Text style={styles.reason}>{current.reason}</Text>

          <Button
            label={saved ? '❤️ Logged — here is another' : '❤️ I’ll Wear This'}
            onPress={() => void wearIt()}
            style={{ marginTop: 22 }}
          />
          {/* With a single possible outfit there is nothing to switch to, so the
              button is removed rather than left in place doing nothing. */}
          {total > 1 ? (
            <Button
              label="🔄 Try Another"
              variant="outline"
              onPress={next}
              style={{ marginTop: 10 }}
            />
          ) : null}

          <Button
            label="Share on WhatsApp"
            variant="outline"
            onPress={() => void Linking.openURL(whatsappLink(current.items.map((i) => i.name)))}
            style={{ marginTop: 10 }}
          />

          <Button
            label="Not quite"
            variant="outline"
            onPress={() => void rejectIt()}
            style={{ marginTop: 10 }}
          />

          {total > 1 ? (
            <Text style={styles.counter}>
              Look {index + 1} of {total}
            </Text>
          ) : null}
        </>
      ) : (
        <View style={[{ backgroundColor: t.surface }, styles.panel]}>
          <Text style={styles.emptyIcon}>🤔</Text>
          <Text style={styles.emptyTitle}>No outfit found</Text>
          <Text style={styles.emptyText}>
            Nothing in your wardrobe suits {OCCASION_LABELS[occasion].toLowerCase()} yet.
          </Text>
          <Button label="Add Clothes" onPress={() => router.push('/add-clothes')} style={{ marginTop: 22 }} />
        </View>
      )}

      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 8 }} />
    </ScreenScroll>
  );
}

/**
 * "Add some shoes", "Add a top and a bottom". Building the sentence from the
 * label rather than concatenating avoids the "an shoes" that a fixed prefix
 * produces for plural categories.
 */
function missingPhrase(missing: Category[]): string {
  const phrases = missing.map((slot) => {
    const label = CATEGORY_LABELS[slot].toLowerCase();
    return label.endsWith('s') ? `some ${label}` : `a ${label}`;
  });

  if (phrases.length === 0) return 'Add some clothes';
  if (phrases.length === 1) return `Add ${phrases[0]}`;
  return `Add ${phrases.slice(0, -1).join(', ')} and ${phrases[phrases.length - 1]}`;
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg },
    kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 2.5, color: t.accent, marginTop: 12 },
    title: { fontSize: 40, fontFamily: serif, fontWeight: '400', lineHeight: 49, letterSpacing: -0.6, color: t.ink, marginTop: 8 },
    sub: { fontSize: 15, color: t.inkSoft, marginTop: 10, marginBottom: 24 },
    // `gap` rather than a margin on every row, which would also add dead space
    // below the last item.
    panel: { backgroundColor: t.surface, borderRadius: 24, borderWidth: 1, borderColor: t.border, padding: 20, gap: 16 },
    itemRow: { flexDirection: 'row', alignItems: 'center' },
    itemThumb: {
      width: 58,
      height: 58,
      borderRadius: 14,
      backgroundColor: t.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      marginRight: 14,
    },
    itemImage: { width: '100%', height: '100%' },
    itemEmoji: { fontSize: 26 },
    itemName: { fontSize: 17, fontWeight: '700', color: t.ink },
    itemMeta: { fontSize: 13, color: t.inkSoft, marginTop: 3 },
    reason: { color: t.inkSoft, lineHeight: 22, marginTop: 18 },
    counter: { textAlign: 'center', color: t.inkSoft, fontSize: 13, marginTop: 16 },
    emptyIcon: { fontSize: 52, marginBottom: 14 },
    emptyTitle: { fontSize: 21, fontFamily: serif, fontWeight: '400', color: t.ink },
    emptyText: { textAlign: 'center', color: t.inkSoft, marginTop: 10, lineHeight: 21 },
  });
}
