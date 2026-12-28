import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { showAlert } from '../../lib/dialog';
import { generateOutfitForUser } from '../../lib/stylist';
import { useAuth } from '../../lib/auth';
import { getPreferences, type UserPreferences } from '../../lib/preferences';
import { imageUriToBase64 } from '../../lib/image-base64';
import { generateOutfitImage, type GarmentImage } from '../../lib/llm';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { OCCASIONS, OCCASION_LABELS, type Occasion, type Outfit } from '../../lib/types';
import { loadWardrobe, recentOutfitKeys, type ClothingView } from '../../lib/wardrobe';

export default function TryOnScreen() {
  const t = useAppTheme();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ occasion?: string }>();
  const occasionParam = (OCCASIONS as readonly string[]).includes(params.occasion ?? '') ? (params.occasion as Occasion) : null;
  const [occasion, setOccasion] = useState<Occasion>(occasionParam ?? OCCASIONS[0]);

  useEffect(() => {
    if (occasionParam) setOccasion(occasionParam);
  }, [occasionParam]);
  const [wardrobe, setWardrobe] = useState<ClothingView[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [outfit, setOutfit] = useState<Outfit | null>(null);
  const [personImage, setPersonImage] = useState<GarmentImage | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [result, setResult] = useState<string | null>(null);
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

  const pickPersonPhoto = async () => {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      showAlert('Camera permission', 'Allow camera access in your phone settings to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [3, 4], quality: 0.8 });
    if (result.canceled) return;
    try {
      const asset = result.assets[0];
      const image = await imageUriToBase64(asset.uri);
      setPersonImage(image);
      setResult(null);
    } catch (e) {
      showAlert('Could not read that photo', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const generateTryOn = async () => {
    if (!personImage) {
      showAlert('Add a photo first', 'Upload a full-body photo of yourself to try on outfits.');
      return;
    }
    setGenerating(true);
    setError(null);
    setResult(null);
    try {
      const generated = await generateOutfitForUser(wardrobe, occasion, recent, preferences);
      const items = generated?.items ?? [];
      const description = items.map((i) => `${i.name} (${i.category}, ${i.color})`).join(', ');
      const prompt = [
        'Create a photorealistic fashion photography image of a person wearing an outfit.',
        `The outfit: ${description || 'a complete outfit from the user wardrobe'}.`,
        'The person should wear the full outfit naturally and look good.',
      ].join(' ');

      setGeneratingImage(true);
      const dataUrl = await generateOutfitImage({ image: personImage, prompt });
      setResult(dataUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate the try-on image.');
    } finally {
      setGenerating(false);
      setGeneratingImage(false);
    }
  };

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>Virtual Try-On 🪞</Text>
        <Text style={styles.subtitle}>Upload a photo and see the AI wear your next look.</Text>
      </View>

      <Text style={styles.label}>Occasion</Text>
      <View style={styles.chips}>
        {OCCASIONS.map((value) => (
          <Pressable
            key={value}
            onPress={() => setOccasion(value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: occasion === value }}
            style={({ pressed }) => [styles.chip, occasion === value && styles.chipSelected, pressed && { opacity: 0.8 }]}
          >
            <Text style={[styles.chipText, occasion === value && styles.chipTextSelected]}>{OCCASION_LABELS[value]}</Text>
          </Pressable>
        ))}
      </View>

      {outfit ? (
        <View style={[styles.panel, { backgroundColor: t.surface }]}>
          <Text style={styles.panelTitle}>Outfit ready</Text>
          <Text style={styles.panelText}>{outfit.reason}</Text>
          {outfit.items.map((item) => (
            <Text key={item.id} style={styles.panelLine}>
              • {item.name} ({item.category}, {item.color})
            </Text>
          ))}
        </View>
      ) : null}

      <Button label="📷 Add my photo" onPress={() => void pickPersonPhoto()} style={{ marginTop: 18 }} />

      <Button label={generatingImage ? 'Generating…' : '✨ Generate Try-On'} onPress={() => void generateTryOn()} disabled={generating || generatingImage || !personImage} loading={generatingImage} style={{ marginTop: 10 }} />

      {generating ? <ActivityIndicator style={{ marginTop: 18 }} /> : null}

      {error ? (
        <View style={[styles.panel, styles.errorPanel]}>
          <Text style={{ color: t.danger, fontWeight: '700' }}>Could not generate</Text>
          <Text style={{ color: t.danger, marginTop: 6 }}>{error}</Text>
        </View>
      ) : null}

      {result ? (
        <View style={[styles.result, { backgroundColor: t.surface }]}>
          <Text style={styles.resultTitle}>Your try-on look</Text>
          <Image source={{ uri: result }} style={styles.resultImage} />
        </View>
      ) : null}

      <Button label="← Back" variant="ghost" onPress={() => router.back()} style={{ marginTop: 8 }} />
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
    panelTitle: { fontSize: 17, fontWeight: '700', color: t.ink },
    panelText: { color: t.inkSoft, fontSize: 14, marginTop: 6, lineHeight: 20 },
    panelLine: { color: t.ink, fontSize: 14, marginTop: 6 },
    errorPanel: { backgroundColor: t.dangerSurface },
    result: { marginTop: 18, borderRadius: 24, borderWidth: 1, borderColor: t.border, overflow: 'hidden', backgroundColor: t.surface },
    resultTitle: { fontSize: 17, fontFamily: serif, fontWeight: '400', color: t.ink, padding: 14 },
    resultImage: { width: '100%', height: 360 },
  });
}
