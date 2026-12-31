import { goBack } from '../../lib/go-back';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { generateOutfitForUser } from '../../lib/stylist';
import { useAuth } from '../../lib/auth';
import { getPreferences, type UserPreferences } from '../../lib/preferences';
import { loadWardrobe, logOutfit, recentOutfitKeys, type ClothingView } from '../../lib/wardrobe';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { OCCASIONS, OCCASION_EMOJI, OCCASION_LABELS } from '../../lib/types';
import type { Occasion, Outfit } from '../../lib/types';

export default function PlannerScreen() {
  const t = useAppTheme();
  const { user } = useAuth();
  const [selected, setSelected] = useState<Occasion[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [generating, setGenerating] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [wardrobe, setWardrobe] = useState<ClothingView[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [error, setError] = useState<string | null>(null);
  const styles = makeStyles(t);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [items, keys, prefs] = await Promise.all([loadWardrobe(), recentOutfitKeys(), getPreferences()]);
        if (!active) return;
        setWardrobe(items);
        setRecent(keys);
        setPreferences(prefs.preferences);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load your wardrobe.');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const toggle = (value: Occasion) => {
    setSelected((prev) => (prev.includes(value) ? prev.filter((o) => o !== value) : [...prev, value]));
  };

  const generate = async () => {
    if (selected.length === 0) {
      setError('Pick at least one occasion for the plan.');
      return;
    }
    setGenerating(true);
    setError(null);
    setOutfits([]);
    try {
      const results: Outfit[] = [];
      for (const occasion of selected) {
        const outfit = await generateOutfitForUser(wardrobe, occasion, recent, preferences);
        if (outfit) results.push(outfit);
      }
      setOutfits(results);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the plan.');
    } finally {
      setGenerating(false);
    }
  };

  const save = async (outfit: Outfit) => {
    setSavingKey(outfit.key);
    try {
      await logOutfit(outfit.occasion, outfit.items.map((i) => i.id));
      setOutfits((prev) => prev.map((o) => (o.key === outfit.key ? { ...o, reason: `${o.reason} · saved to your plan` } : o)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the outfit.');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>Outfit Planner 📅</Text>
        <Text style={styles.subtitle}>Plan the week — we will style each day for you.</Text>
      </View>

      <Text style={styles.label}>Pick the occasions you need outfits for</Text>
      <View style={styles.chips}>
        {OCCASIONS.map((value) => {
          const on = selected.includes(value);
          return (
            <Pressable
              key={value}
              onPress={() => toggle(value)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.chip, on && styles.chipSelected, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.chipText, on && styles.chipTextSelected]}>
                {OCCASION_EMOJI[value]} {OCCASION_LABELS[value]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Button label={generating ? 'Building plan…' : '✨ Generate My Plan'} onPress={() => void generate()} disabled={generating} loading={generating} style={{ marginTop: 22 }} />

      {error ? (
        <View style={[styles.panel, styles.errorPanel]}>
          <Text style={{ color: t.danger, fontWeight: '700' }}>Something went wrong</Text>
          <Text style={{ color: t.danger, marginTop: 6 }}>{error}</Text>
        </View>
      ) : null}

      {outfits.length > 0 ? (
        outfits.map((outfit) => (
          <View key={outfit.key} style={[styles.card, { backgroundColor: t.surface }]}>
            <Text style={styles.cardEmoji}>{OCCASION_EMOJI[outfit.occasion]}</Text>
            <Text style={styles.cardTitle}>{OCCASION_LABELS[outfit.occasion]}</Text>
            <Text style={styles.cardMeta}>{outfit.reason}</Text>
            {outfit.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemMeta}>
                  {item.category} · {item.color}
                </Text>
              </View>
            ))}
            <Button
              label={savingKey === outfit.key ? 'Saved ✓' : 'Save outfit'}
              onPress={() => void save(outfit)}
              disabled={savingKey === outfit.key}
              loading={savingKey === outfit.key}
              style={{ marginTop: 14 }}
            />
          </View>
        ))
      ) : null}

      {selected.length === 0 && !generating ? (
        <View style={[styles.panel, styles.empty]}>
          <Text style={styles.emptyIcon}>📅</Text>
          <Text style={styles.emptyTitle}>No plan yet</Text>
          <Text style={styles.emptyText}>Pick the occasions you need outfits for above, then generate your plan.</Text>
        </View>
      ) : null}

      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 8 }} />
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    header: { paddingTop: 24, paddingBottom: 18 },
    title: { fontSize: 30, fontFamily: serif, fontWeight: '400', color: t.ink },
    subtitle: { color: t.inkSoft, marginTop: 8, fontSize: 15 },
    label: { fontSize: 13, fontWeight: '700', color: t.inkSoft, marginTop: 8, marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 999,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
    },
    chipSelected: { backgroundColor: t.ink, borderColor: t.ink },
    chipText: { fontSize: 14, fontWeight: '600', color: t.ink },
    chipTextSelected: { color: t.onInk },
    panel: { backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 18, marginTop: 18 },
    errorPanel: { backgroundColor: t.dangerSurface },
    card: { backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 20, marginTop: 14 },
    cardEmoji: { fontSize: 30, marginBottom: 6 },
    cardTitle: { fontSize: 18, fontWeight: '700', color: t.ink },
    cardMeta: { color: t.inkSoft, fontSize: 13, marginTop: 4 },
    itemRow: { marginTop: 10 },
    itemName: { fontSize: 15, fontWeight: '600', color: t.ink },
    itemMeta: { fontSize: 13, color: t.inkSoft, marginTop: 2 },
    empty: { alignItems: 'center' },
    emptyIcon: { fontSize: 52, marginBottom: 14 },
    emptyTitle: { fontSize: 21, fontFamily: serif, fontWeight: '400', color: t.ink },
    emptyText: { textAlign: 'center', color: t.inkSoft, marginTop: 10, lineHeight: 21 },
  });
}
