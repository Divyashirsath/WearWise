import { goBack } from '../../lib/go-back';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, Image, View } from 'react-native';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { showAlert } from '../../lib/dialog';
import { COLOR_SWATCHES, type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { getClothing, replacePhoto, setInWash, updateClothing } from '../../lib/wardrobe';
import type { ClothingView, Category, Occasion } from '../../lib/types';
import { CATEGORIES, CATEGORY_LABELS, OCCASIONS } from '../../lib/types';

const CATEGORY_OPTIONS = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'dress', label: 'Dress' },
  { value: 'shoes', label: 'Shoes' },
  { value: 'outerwear', label: 'Outerwear' },
  { value: 'accessory', label: 'Accessory' },
] as const;

const OCCASION_OPTIONS = [
  { value: 'office', label: 'Office' },
  { value: 'college', label: 'College' },
  { value: 'casual', label: 'Casual' },
  { value: 'party', label: 'Party' },
  { value: 'sport', label: 'Sport' },
  { value: 'date', label: 'Date' },
] as const;

type ChipOption = { value: string; label: string };

export default function EditClothesScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = params.id;
  const id = typeof rawId === 'string' ? rawId : Array.isArray(rawId) ? rawId[0] : '';

  const [item, setItem] = useState<ClothingView | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!id) {
      setLoading(false);
      return;
    }
    void (async () => {
      try {
        const found = await getClothing(id);
        if (active) setItem(found);
      } catch {
        if (active) setItem(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const t = useAppTheme();
  const styles = makeStyles(t);

  const [uploading, setUploading] = useState(false);
  const changePhoto = async () => {
    if (!item) return;
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (picked.canceled) return;
    setUploading(true);
    try {
      const uri = picked.assets[0].uri;
      const image_path = await replacePhoto(item, uri);
      setItem((prev) => (prev ? { ...prev, image_path, imageUrl: uri } : prev));
    } catch (e) {
      showAlert('Photo not saved', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!item) return;
    try {
      await updateClothing(item);
      showAlert('Saved', `${item.name} was updated.`);
      goBack();
    } catch (e) {
      showAlert('Could not save', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={t.ink} />
      </View>
    );
  }

  if (!item) {
    return (
      <ScreenScroll>
        <View style={styles.header}>
          <Text style={styles.title}>Edit Clothes ✏️</Text>
          <Text style={styles.subtitle}>That item could not be found.</Text>
        </View>
        <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 16 }} />
      </ScreenScroll>
    );
  }

  const toggleCategory = (value: string) => {
    setItem((prev) => (prev ? { ...prev, category: value as Category } : prev));
  };

  const toggleOccasion = (value: string) => {
    const occasion = value as Occasion;
    setItem((prev) =>
      prev
        ? {
            ...prev,
            occasions: prev.occasions.includes(occasion)
              ? prev.occasions.filter((o) => o !== occasion)
              : [...prev.occasions, occasion],
          }
        : prev,
    );
  };

  const toggleColor = (value: string) => {
    setItem((prev) => (prev ? { ...prev, color: value } : prev));
  };

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>Edit Clothes ✏️</Text>
        <Text style={styles.subtitle}>Tweak the details of this garment.</Text>
      </View>

      <View style={styles.card}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={{ width: '100%', height: 220, borderRadius: 8 }} resizeMode="contain" />
        ) : null}
        <Button
          label={item.imageUrl ? 'Change photo' : 'Add photo'}
          variant="outline"
          onPress={() => void changePhoto()}
          loading={uploading}
          disabled={uploading}
          style={{ marginVertical: 12 }}
        />
        <Button
          label={item.in_wash ? '🧺 In the wash. Tap when clean' : 'Mark as in the wash'}
          variant="outline"
          onPress={() =>
            void setInWash(item.id, !item.in_wash)
              .then(() => setItem((prev) => (prev ? { ...prev, in_wash: !prev.in_wash } : prev)))
              .catch((e) => showAlert('Not saved', e.message))
          }
          style={{ marginBottom: 12 }}
        />
        <Field
          label="Name"
          value={item.name}
          onChangeText={(t) => setItem((prev) => (prev ? { ...prev, name: t } : prev))}
          placeholder="navy hoodie"
        />

        <Text style={styles.label}>Category</Text>
        <View style={styles.chips}>
          {CATEGORY_OPTIONS.map((option) => (
            <View key={option.value} style={styles.chipWrap}>
              <Pressable
                onPress={() => toggleCategory(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: item.category === option.value }}
                style={({ pressed }) => [
                  styles.chip,
                  item.category === option.value && styles.chipSelected,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={[styles.chipText, item.category === option.value && styles.chipTextSelected]}>
                  {option.label}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>

        <Text style={styles.label}>Colour</Text>
        <View style={styles.swatches}>
          {COLOR_SWATCHES.map((value) => (
            <Pressable
              key={value}
              onPress={() => toggleColor(value)}
              accessibilityRole="radio"
              accessibilityLabel={value}
              accessibilityState={{ selected: item.color === value }}
              style={({ pressed }) => [
                styles.swatch,
                { backgroundColor: value },
                item.color === value && styles.swatchSelected,
                pressed && { opacity: 0.8 },
              ]}
            />
          ))}
        </View>

        <Text style={styles.label}>Suitable for (optional)</Text>
        <View style={styles.chips}>
          {OCCASION_OPTIONS.map((option) => (
            <View key={option.value} style={styles.chipWrap}>
              <Pressable
                onPress={() => toggleOccasion(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: item.occasions.includes(option.value as Occasion) }}
                style={({ pressed }) => [
                  styles.chip,
                  item.occasions.includes(option.value as Occasion) && styles.chipSelected,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={[styles.chipText, item.occasions.includes(option.value as Occasion) && styles.chipTextSelected]}>
                  {option.label}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>

        <Button label="Save changes" onPress={() => void save()} style={{ marginTop: 22 }} />
      </View>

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
    card: { backgroundColor: t.surface, borderRadius: 20, padding: 20 },
    label: { fontSize: 13, fontWeight: '700', color: t.inkSoft, marginTop: 16, marginBottom: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap' },
    chipWrap: { marginBottom: 8 },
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
    swatches: { flexDirection: 'row', flexWrap: 'wrap' },
    swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: t.border },
    swatchSelected: { borderWidth: 3, borderColor: t.ink },
  });
}
