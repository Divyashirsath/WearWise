import { goBack } from '../../lib/go-back';
import { Field } from '../components/field';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { showAlert } from '../../lib/dialog';
import { colorName } from '../../lib/stylist';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { CATEGORY_EMOJI, CATEGORY_LABELS } from '../../lib/types';
import type { ClothingView } from '../../lib/wardrobe';
import { setFavourite, loadWardrobe, removeClothing } from '../../lib/wardrobe';

export default function WardrobeScreen() {
  const t = useAppTheme();
  const [items, setItems] = useState<ClothingView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string | null>(null);
  const styles = makeStyles(t);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setItems(await loadWardrobe());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your wardrobe.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Reloading on focus is what makes a garment added on the next screen show up
  // when the user navigates back.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function confirmDelete(item: ClothingView) {
    showAlert('Remove item?', `${item.name} will be deleted from your wardrobe.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeClothing(item);
            setItems((prev) => prev.filter((i) => i.id !== item.id));
          } catch (e) {
            showAlert('Could not delete', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={t.ink} />
      </View>
    );
  }

  const shown = items.filter(
    (i) => (!filter || i.category === filter) && i.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <ScreenScroll
      refreshControl={
        <RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={t.ink} />
      }
    >
      <View style={styles.header}>
        <Text style={styles.title}>My Wardrobe 👕</Text>
        <Text style={styles.subtitle}>
          {items.length === 0
            ? 'Everything you own, in one place.'
            : `${items.length} item${items.length === 1 ? '' : 's'} saved`}
        </Text>
      </View>

      {error ? (
        <View style={[styles.panel, { backgroundColor: t.dangerSurface }]}>
          <Text style={{ color: t.danger, fontWeight: '700' }}>Couldn't load</Text>
          <Text style={{ color: t.danger, marginTop: 6 }}>{error}</Text>
          <Button label="Try again" variant="outline" onPress={() => void refresh()} style={{ marginTop: 14 }} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.panel}>
          <Text style={styles.emptyIcon}>👗</Text>
          <Text style={styles.emptyTitle}>Your wardrobe is empty</Text>
          <Text style={styles.emptyText}>
            Add your clothes and we'll create outfits for you.
          </Text>
          <Button
            label="+ Add Clothes"
            onPress={() => router.push('/add-clothes')}
            style={{ marginTop: 22 }}
          />
        </View>
      ) : (
        <View style={styles.grid}>
          <View style={{ width: '100%' }}>
            <Field label="Search" value={query} onChangeText={setQuery} placeholder="Name of an item" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <Pressable
                  key={value}
                  onPress={() => setFilter(filter === value ? null : value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: filter === value }}
                  style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: t.ink, backgroundColor: filter === value ? t.ink : 'transparent' }}
                >
                  <Text style={{ color: filter === value ? t.bg : t.ink }}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          {shown.length === 0 ? <Text style={styles.emptyText}>No items match.</Text> : null}
          {shown.map((item) => (
            <Pressable
              key={item.id}
              onLongPress={() => void confirmDelete(item)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${CATEGORY_LABELS[item.category]}`}
              accessibilityHint="Long press to delete"
              style={styles.slot}
            >
              {({ pressed }) => (
                <View style={[styles.card, pressed && { opacity: 0.8 }]}>
                  <View style={styles.thumb}>
                    {item.imageUrl ? (
                      <Image source={{ uri: item.imageUrl }} style={styles.thumbImage} />
                    ) : (
                      <Text style={styles.thumbEmoji}>{CATEGORY_EMOJI[item.category]}</Text>
                    )}
                    <View style={[styles.swatch, { backgroundColor: item.color }]} />
                    <Pressable
                      onPress={() => router.push({ pathname: '/edit-clothes', params: { id: item.id } })}
                      style={styles.editHit}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${item.name}`}
                      accessibilityHint="Opens the editor"
                    >
                      <Text style={styles.editText}>✏️</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void setFavourite(item.id, !item.favourite)
                          .then(() => setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, favourite: !i.favourite } : i))))
                          .catch((e) => showAlert('Not saved', e.message))
                      }
                      style={{ position: 'absolute', left: '50%', marginLeft: -17, bottom: 8, padding: 8, borderRadius: 18, backgroundColor: t.surface }}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.favourite ? 'Unfavourite' : 'Favourite'} ${item.name}`}
                    >
                      <Text style={styles.editText}>{item.favourite ? '❤️' : '🤍'}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void confirmDelete(item)}
                      style={{ position: 'absolute', left: 8, bottom: 8, padding: 8, borderRadius: 18, backgroundColor: t.surface }}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${item.name}`}
                    >
                      <Text style={styles.editText}>🗑️</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push({ pathname: '/chat', params: { item: item.id } })}
                      style={styles.editHitAlt}
                      accessibilityRole="button"
                      accessibilityLabel={`Style ${item.name} with the AI stylist`}
                      accessibilityHint="Opens the AI stylist with this item"
                    >
                      <Text style={styles.editText}>🤖</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.itemName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.itemMeta} numberOfLines={1}>
                    {item.in_wash ? '🧺 In the wash' : colorName(item.color)}
                  </Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>
      )}

      {items.length > 0 ? (
        <Button
          label="+ Add Clothes"
          onPress={() => router.push('/add-clothes')}
          style={{ marginTop: 20 }}
        />
      ) : null}

      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 8 }} />
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg },
    header: { paddingTop: 24, paddingBottom: 22 },
    title: { fontSize: 30, fontFamily: serif, fontWeight: '400', color: t.ink },
    subtitle: { color: t.inkSoft, marginTop: 8, fontSize: 15 },
    panel: { backgroundColor: t.surface, borderRadius: 24, padding: 30, alignItems: 'center' },
    emptyIcon: { fontSize: 52, marginBottom: 14 },
    emptyTitle: { fontSize: 21, fontFamily: serif, fontWeight: '400', color: t.ink },
    emptyText: { textAlign: 'center', color: t.inkSoft, marginTop: 10, lineHeight: 21 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
    slot: { width: '50%', paddingHorizontal: 6, marginBottom: 12 },
    card: {
      backgroundColor: t.surface,
      borderRadius: 10,
      borderTopLeftRadius: 70,
      borderTopRightRadius: 70,
      borderWidth: 1,
      borderColor: t.border,
      padding: 10,
    },
    thumb: {
      height: 150,
      borderRadius: 6,
      borderTopLeftRadius: 62,
      borderTopRightRadius: 62,
      backgroundColor: t.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    thumbImage: { width: '100%', height: '100%' },
    thumbEmoji: { fontSize: 44 },
    swatch: {
      position: 'absolute',
      right: 8,
      bottom: 8,
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: '#FFFFFF',
    },
    editHit: {
      position: 'absolute',
      top: 6,
      right: 6,
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    editHitAlt: {
      position: 'absolute',
      top: 6,
      left: 6,
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    editText: { fontSize: 16 },
    itemName: { fontSize: 15, fontWeight: '700', color: t.ink, marginTop: 10 },
    itemMeta: { fontSize: 13, color: t.inkSoft, marginTop: 2 },
  });
}
