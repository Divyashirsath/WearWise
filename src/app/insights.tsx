import { goBack } from '../../lib/go-back';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { colorName, summarizeWardrobe } from '../../lib/stylist';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { loadOutfitHistory, loadWardrobe } from '../../lib/wardrobe';
import { CATEGORY_LABELS, OCCASION_EMOJI, OCCASION_LABELS } from '../../lib/types';
import type { ClothingView, Occasion } from '../../lib/types';

type WardrobeSummary = ReturnType<typeof summarizeWardrobe>;
type OutfitRecord = Awaited<ReturnType<typeof loadOutfitHistory>>[number];

export default function InsightsScreen() {
  const [wardrobe, setWardrobe] = useState<ClothingView[]>([]);
  const [history, setHistory] = useState<OutfitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const t = useAppTheme();
  const styles = makeStyles(t);

  const refresh = useCallback(async () => {
    try {
      const [items, outfits] = await Promise.all([loadWardrobe(), loadOutfitHistory()]);
      setWardrobe(items);
      setHistory(outfits);
    } catch {
      // Surfaced by the empty state below.
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={t.ink} />
      </View>
    );
  }

  const summary = summarizeWardrobe(wardrobe);

  const byCategory = new Map<string, number>();
  for (const item of wardrobe) {
    byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1);
  }
  const categories = Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1]);

  const topColourLabel = summary.topColour ? `${colorName(summary.topColour.hex)} · ${summary.topColour.count} worn` : '—';

  const worn = new Map<string, number>();
  for (const outfit of history) for (const id of outfit.item_ids) worn.set(id, (worn.get(id) ?? 0) + 1);
  const count = (id: string) => worn.get(id) ?? 0;
  const mostWorn = wardrobe.filter((i) => count(i.id) > 0).sort((a, b) => count(b.id) - count(a.id)).slice(0, 3);
  const neverWorn = wardrobe.filter((i) => count(i.id) === 0);
  const used = wardrobe.length ? Math.round(((wardrobe.length - neverWorn.length) / wardrobe.length) * 100) : 0;
  const line = { color: t.ink, marginTop: 8, fontSize: 15 };
  const heading = { fontFamily: serif, fontSize: 20, color: t.ink, marginTop: 24 };

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>Style Insights 📊</Text>
        <Text style={styles.subtitle}>A quick read on your wardrobe and how you wear it.</Text>
      </View>

      <View style={styles.grid}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{summary.total}</Text>
          <Text style={styles.statLabel}>Items saved</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{topColourLabel}</Text>
          <Text style={styles.statLabel}>Top colour</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{summary.versatile}</Text>
          <Text style={styles.statLabel}>Untagged · flexible</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{history.length}</Text>
          <Text style={styles.statLabel}>Outfits worn</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Ready for</Text>
      <View style={styles.card}>
        {summary.readyFor.length === 0 ? (
          <Text style={styles.emptyText}>Add a few clothes and you'll be ready for outfits here.</Text>
        ) : (
          summary.readyFor.map((occasion) => (
            <View key={occasion} style={styles.readyRow}>
              <Text style={styles.readyEmoji}>{OCCASION_EMOJI[occasion]}</Text>
              <Text style={styles.readyLabel}>{OCCASION_LABELS[occasion]}</Text>
            </View>
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>By category</Text>
      <View style={styles.card}>
        {categories.length === 0 ? (
          <Text style={styles.emptyText}>Nothing here yet.</Text>
        ) : (
          categories.map(([category, count]) => (
            <View key={category} style={styles.categoryRow}>
              <Text style={styles.categoryLabel}>{CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS] ?? category}</Text>
              <View style={styles.categoryTrack}>
                <View
                  style={[styles.categoryFill, { width: `${Math.min(100, (count / Math.max(1, wardrobe.length)) * 100)}%` }]}
                />
              </View>
              <Text style={styles.categoryCount}>{count}</Text>
            </View>
          ))
        )}
      </View>

      <Text style={heading}>You wear {used}% of your wardrobe</Text>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: t.border, marginTop: 8 }}>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: t.ink, width: `${used}%` }} />
      </View>

      <Text style={heading}>Most worn</Text>
      {mostWorn.length === 0 ? <Text style={line}>Tap “I’ll Wear This” on an outfit to start tracking.</Text> : null}
      {mostWorn.map((i) => (
        <Text key={i.id} style={line}>{i.name}: worn {count(i.id)} {count(i.id) === 1 ? 'time' : 'times'}</Text>
      ))}

      <Text style={heading}>Waiting to be worn ({neverWorn.length})</Text>
      {neverWorn.slice(0, 5).map((i) => (
        <Text key={i.id} style={line}>{i.name}</Text>
      ))}

      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 16 }} />
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg },
    header: { paddingTop: 24, paddingBottom: 22 },
    title: { fontSize: 30, fontFamily: serif, fontWeight: '400', color: t.ink },
    subtitle: { color: t.inkSoft, marginTop: 8, fontSize: 15 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
    stat: { width: '50%', paddingHorizontal: 6, marginBottom: 12 },
    statValue: { fontSize: 26, fontFamily: serif, fontWeight: '400', color: t.ink },
    statLabel: { fontSize: 13, color: t.inkSoft, marginTop: 4 },
    sectionTitle: { fontSize: 22, fontFamily: serif, fontWeight: '400', letterSpacing: -0.2, marginTop: 26, marginBottom: 14, color: t.ink },
    card: { backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 20 },
    emptyText: { color: t.inkSoft, lineHeight: 21 },
    readyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    readyEmoji: { fontSize: 22, marginRight: 12 },
    readyLabel: { fontSize: 16, fontWeight: '600', color: t.ink },
    categoryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    categoryLabel: { width: 110, fontSize: 14, fontWeight: '600', color: t.ink },
    categoryTrack: { flex: 1, height: 10, borderRadius: 8, backgroundColor: t.surfaceAlt, overflow: 'hidden' },
    categoryFill: { height: 10, borderRadius: 8, backgroundColor: t.accent },
    categoryCount: { width: 30, textAlign: 'right', fontSize: 14, fontWeight: '700', color: t.ink },
  });
}
