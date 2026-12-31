import { goBack } from '../../lib/go-back';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { OCCASION_EMOJI, OCCASION_LABELS } from '../../lib/types';
import type { ClothingView, OutfitRecord } from '../../lib/wardrobe';
import { loadOutfitHistory, loadWardrobe } from '../../lib/wardrobe';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';

export default function OutfitHistoryScreen() {
  const [outfits, setOutfits] = useState<OutfitRecord[]>([]);
  const [clothes, setClothes] = useState<ClothingView[]>([]);
  const [loading, setLoading] = useState(true);
  const t = useAppTheme();
  const styles = makeStyles(t);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function load() {
        try {
          const [history, wardrobe] = await Promise.all([loadOutfitHistory(), loadWardrobe()]);
          if (!active) return;
          setOutfits(history);
          setClothes(wardrobe);
        } finally {
          if (active) setLoading(false);
        }
      }

      void load();
      return () => {
        active = false;
      };
    }, []),
  );

  const itemsById = new Map<string, ClothingView>();
  for (const item of clothes) itemsById.set(item.id, item);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={t.ink} />
      </View>
    );
  }

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>Worn Outfits 👗</Text>
        <Text style={styles.subtitle}>Every outfit you've logged, newest first.</Text>
      </View>

      {outfits.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🧺</Text>
          <Text style={styles.emptyTitle}>Nothing logged yet</Text>
          <Text style={styles.emptyText}>
            Wear something, tap "I'll Wear This", and it'll show up here.
          </Text>
          <Button label="Back to home" onPress={() => router.replace('/')} style={{ marginTop: 22 }} />
        </View>
      ) : (
        outfits.map((outfit) => {
          const items = outfit.item_ids
            .map((id) => itemsById.get(id))
            .filter((i): i is ClothingView => Boolean(i));

          return (
            <View key={outfit.id} style={styles.card}>
              <Text style={styles.cardEmoji}>{OCCASION_EMOJI[outfit.occasion]}</Text>
              <Text style={styles.cardTitle}>{OCCASION_LABELS[outfit.occasion]}</Text>
              <Text style={styles.cardMeta}>
                {new Date(outfit.worn_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </Text>

              {items.map((item) => (
                <View key={item.id} style={styles.itemRow}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemMeta}>
                    {item.category} · {item.color}
                  </Text>
                </View>
              ))}

              {items.length === 0 ? <Text style={styles.itemMeta}>Items no longer in wardrobe.</Text> : null}
            </View>
          );
        })
      )}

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
    empty: { backgroundColor: t.surface, borderRadius: 24, padding: 30, alignItems: 'center' },
    emptyIcon: { fontSize: 52, marginBottom: 14 },
    emptyTitle: { fontSize: 21, fontFamily: serif, fontWeight: '400', color: t.ink },
    emptyText: { textAlign: 'center', color: t.inkSoft, marginTop: 10, lineHeight: 21 },
    card: { backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 20, marginTop: 14 },
    cardEmoji: { fontSize: 30, marginBottom: 6 },
    cardTitle: { fontSize: 18, fontWeight: '700', color: t.ink },
    cardMeta: { fontSize: 13, color: t.inkSoft, marginTop: 4 },
    itemRow: { marginTop: 10 },
    itemName: { fontSize: 15, fontWeight: '600', color: t.ink },
    itemMeta: { fontSize: 13, color: t.inkSoft, marginTop: 2 },
  });
}
