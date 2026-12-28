import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { Screen } from '../components/screen';
import { serif } from '../../lib/fonts';
import { showAlert } from '../../lib/dialog';
import { useAuth } from '../../lib/auth';
import { describeGuess, detectGarment, inferGarment } from '../../lib/garment-intel';
import { haptics } from '../../lib/haptics';
import { imageUriToBase64 } from '../../lib/image-base64';
import { colorName } from '../../lib/stylist';
import { COLOR_SWATCHES, type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { CATEGORIES, CATEGORY_EMOJI, CATEGORY_LABELS, OCCASIONS, OCCASION_LABELS } from '../../lib/types';
import type { Category, GarmentDetection, Occasion } from '../../lib/types';
import { addClothing, discardClothingImage, uploadClothingImage } from '../../lib/wardrobe';

export default function AddClothesScreen() {
  const { user } = useAuth();

  const [image, setImage] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('top');
  const [color, setColor] = useState<string>(COLOR_SWATCHES[0]);
  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detection, setDetection] = useState<GarmentDetection | null>(null);

  // Typing "navy hoodie" fills both fields in. Once the user picks either one by
  // hand we stop overriding it, so the guess never fights the user.
  const [categoryPinned, setCategoryPinned] = useState(false);
  const [colorPinned, setColorPinned] = useState(false);

  const guess = useMemo(() => inferGarment(name), [name]);

  useEffect(() => {
    if (!categoryPinned && guess.category) setCategory(guess.category);
  }, [guess.category, categoryPinned]);

  useEffect(() => {
    if (!colorPinned && guess.colorHex) setColor(guess.colorHex);
  }, [guess.colorHex, colorPinned]);

  const guessLabel = describeGuess(guess);
  const showGuess =
    guessLabel !== null && (!categoryPinned || !colorPinned) && guess.confidence > 0;
  const t = useAppTheme();
  const styles = makeStyles(t);

  async function runDetection(uri: string) {
    setDetecting(true);
    setDetection(null);
    try {
      const image = await imageUriToBase64(uri);
      const guess = await detectGarment(image);
      if (!guess) return;

      setDetection(guess);
      setName(guess.name);
      setCategory(guess.category);
      setColor(guess.color);
      // The user can still override any of it by hand below.
      setCategoryPinned(true);
      setColorPinned(true);
    } catch {
      // A failed detection should never cost the user their typed-in answer.
    } finally {
      setDetecting(false);
    }
  }

  async function takePhoto() {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      showAlert('Camera permission', 'Allow camera access in your phone settings to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });
    if (!result.canceled) {
      setImage(result.assets[0].uri);
      void runDetection(result.assets[0].uri);
    }
  }

  async function chooseImage() {
    const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!granted) {
      showAlert('Photo permission', 'Allow photo access in your phone settings to pick an image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });
    if (!result.canceled) {
      setImage(result.assets[0].uri);
      void runDetection(result.assets[0].uri);
    }
  }

  function pickCategory(value: Category) {
    setCategory(value);
    setCategoryPinned(true);
    haptics.select();
  }

  function pickColor(value: string) {
    setColor(value);
    setColorPinned(true);
    haptics.select();
  }

  function toggleOccasion(value: Occasion) {
    setOccasions((prev) =>
      prev.includes(value) ? prev.filter((o) => o !== value) : [...prev, value],
    );
    haptics.select();
  }

  async function save() {
    if (saving) return;
    if (!user) return;

    const trimmed = name.trim();
    if (!trimmed) {
      haptics.warn();
      showAlert('Name your item', 'Give this garment a name so the stylist can pick it.');
      return;
    }

    setSaving(true);
    let imagePath: string | null = null;
    let photoProblem: string | null = null;

    try {
      // Upload first: a row pointing at a missing object would render a broken
      // image forever, whereas a stray object is removable.
      if (image) {
        try {
          imagePath = await uploadClothingImage(image, user.id);
        } catch (e) {
          // Storage being unconfigured should not cost the user the garment they
          // just described. Save it without a photo and say so, rather than
          // throwing away their work over a missing bucket.
          imagePath = null;
          photoProblem = e instanceof Error ? e.message : 'The photo could not be saved.';
        }
      }

      await addClothing({
        name: trimmed,
        category,
        color,
        occasions,
        image_path: imagePath,
      });

      haptics.success();

      if (photoProblem) {
        showAlert('Saved without the photo', `${photoProblem}\n\nThe item is in your wardrobe.`, [
          { text: 'OK', onPress: () => router.back() },
        ]);
        return;
      }

      router.back();
    } catch (e) {
      // The row never landed, so the photo it would have pointed at is dead
      // weight in the bucket. Clear it before reporting the failure.
      if (imagePath) await discardClothingImage(imagePath).catch(() => {});

      haptics.warn();
      showAlert('Could not save', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Add Clothes 👕</Text>
        <Text style={styles.subtitle}>Snap one item — we'll handle the rest.</Text>

        <View style={styles.preview}>
          {image ? (
            <Image source={{ uri: image }} style={styles.image} />
          ) : (
            <>
              <Text style={styles.previewIcon}>{CATEGORY_EMOJI[category]}</Text>
              <Text style={styles.placeholder}>Your clothing photo will appear here</Text>
            </>
          )}
        </View>

        <View style={styles.pair}>
          <Button label="📷 Take Photo" onPress={() => void takePhoto()} style={{ flex: 1 }} />
        </View>
        <Button
          label="🖼️ Choose from Gallery"
          variant="outline"
          onPress={() => void chooseImage()}
          style={{ marginTop: 10 }}
        />

        {detecting ? (
          <View style={styles.guess} accessibilityRole="summary">
            <Text style={styles.guessText}>Reading your photo with the AI stylist…</Text>
          </View>
        ) : null}

        {detection ? (
          <View style={styles.guess} accessibilityRole="summary">
            <Text style={styles.guessText}>
              AI detected: {CATEGORY_LABELS[detection.category]} · {colorName(detection.color)} · pattern {detection.pattern} · {detection.type}
            </Text>
            <Text style={styles.guessText}>Name: {detection.name}</Text>
          </View>
        ) : null}

        <View style={{ marginTop: 26 }}>
          <Field
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder="Navy hoodie"
            autoCapitalize="sentences"
            autoComplete="off"
          />

          {showGuess ? (
            <View style={styles.guess} accessibilityRole="summary">
              <Text style={styles.guessText}>
                Looks like a {guessLabel?.toLowerCase()} — change it below if that's wrong.
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.label}>Category</Text>
        <View style={styles.chips}>
          {CATEGORIES.map((value) => {
            const selected = category === value;
            return (
              <Pressable
                key={value}
                onPress={() => pickCategory(value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={styles.chipEmoji}>{CATEGORY_EMOJI[value]}</Text>
                <Text style={[styles.chipText, selected && styles.chipTextOnDark]}>
                  {CATEGORY_LABELS[value]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Colour · {colorName(color)}</Text>
        <View style={styles.swatches}>
          {COLOR_SWATCHES.map((value) => {
            const selected = color === value;
   return (
              <Pressable
                key={value}
                onPress={() => pickColor(value)}
                accessibilityRole="radio"
                accessibilityLabel={colorName(value)}
                accessibilityState={{ selected }}
                style={[styles.swatch, { backgroundColor: value }, selected && styles.swatchSelected]}
              />
            );
          })}
        </View>

        <Text style={styles.label}>Suitable for (optional)</Text>
        <Text style={styles.hint}>
          Leave empty and this item counts as versatile. Tag it to keep it out of the wrong outfits.
        </Text>
        <View style={styles.chips}>
          {OCCASIONS.map((value) => {
            const selected = occasions.includes(value);
            return (
              <Pressable
                key={value}
                onPress={() => toggleOccasion(value)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextOnDark]}>
                  {OCCASION_LABELS[value]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Button
          label={saving ? 'Saving…' : '✨ Save to Wardrobe'}
          variant="accent"
          onPress={() => void save()}
          disabled={saving}
          loading={saving}
          style={{ marginTop: 26 }}
        />

        <Button label="← Back" variant="ghost" onPress={() => router.back()} style={{ marginTop: 8 }} />
      </ScrollView>
    </Screen>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    title: { fontSize: 32, fontFamily: serif, fontWeight: '400', color: t.ink, marginTop: 12 },
    subtitle: { fontSize: 16, color: t.inkSoft, marginTop: 8, marginBottom: 22 },
    preview: {
      height: 280,
      borderRadius: 24,
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      marginBottom: 16,
    },
    image: { width: '100%', height: '100%' },
    previewIcon: { fontSize: 58 },
    placeholder: { color: t.inkSoft, marginTop: 12, textAlign: 'center', paddingHorizontal: 30 },
    pair: { flexDirection: 'row' },
    guess: {
      backgroundColor: t.surfaceAlt,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 11,
      marginTop: -8,
    },
    guessText: { color: t.ink, fontSize: 13, lineHeight: 18 },
    label: { fontSize: 13, fontWeight: '700', color: t.inkSoft, marginTop: 24, marginBottom: 10 },
    hint: { fontSize: 13, color: t.inkSoft, lineHeight: 19, marginTop: -6, marginBottom: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
    },
    chipSelected: { backgroundColor: t.ink, borderColor: t.ink },
    chipEmoji: { fontSize: 15 },
    chipText: { fontSize: 14, fontWeight: '600', color: t.ink },
    chipTextOnDark: { color: t.onInk },
    swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: t.border },
    swatchSelected: { borderWidth: 3, borderColor: t.accent },
  });
}
