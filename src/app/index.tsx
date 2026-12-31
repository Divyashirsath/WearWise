import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { getPreferences, type UserPreferences } from '../../lib/preferences';
import { generateOutfits } from '../../lib/stylist';
import { CATEGORY_EMOJI, OCCASIONS, OCCASION_EMOJI, OCCASION_LABELS } from '../../lib/types';
import { useAppTheme } from '../../lib/use-app-theme';
import { loadWardrobe, type ClothingView } from '../../lib/wardrobe';

export default function HomeScreen() {
  const t = useAppTheme();
  const [items, setItems] = useState<ClothingView[] | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    Promise.all([loadWardrobe(), getPreferences()])
      .then(([wardrobe, result]) => {
        setItems(wardrobe);
        setPreferences(result.preferences);
      })
      .catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);

  // Rotates daily so the suggestion does not repeat through the week.
  const occasion = OCCASIONS[Math.floor(Date.now() / 86400000) % OCCASIONS.length];
  const look = items ? generateOutfits(items, occasion, [], { ...preferences, weather: undefined }).outfits[0] : undefined;
  const hour = new Date().getHours();
  const go = (path: string) => router.push(path as Href);
  const open = (value: string) => router.push({ pathname: '/outfit', params: { occasion: value } });
  const heading = { fontFamily: serif, fontSize: 21, color: t.ink, marginTop: 28, marginBottom: 12 };
  const card = { backgroundColor: t.surface, borderRadius: 18, borderWidth: 1, borderColor: t.border };
  const grid = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'space-between' as const, rowGap: 12 };

  return (
    <ScreenScroll>
      <Text style={{ fontFamily: serif, letterSpacing: 6, color: t.inkSoft, marginTop: 8 }}>WEARWISE</Text>
      <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 40, color: t.ink, marginTop: 8 }}>
        {hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.'}
      </Text>

      <View style={{ marginTop: 18, padding: 20, paddingTop: 28, backgroundColor: t.surfaceAlt, borderRadius: 24, borderTopLeftRadius: 90, borderTopRightRadius: 90, alignItems: 'center' }}>
        <Text style={{ color: t.inkSoft, letterSpacing: 2, fontSize: 11 }}>TODAY’S LOOK · {OCCASION_LABELS[occasion].toUpperCase()}</Text>
        {look ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 18 }}>
            {look.items.slice(0, 4).map((i) => (
              <View key={i.id} style={{ flex: 1, maxWidth: 110, alignItems: 'center' }}>
                <View style={{ ...card, width: '100%', aspectRatio: 0.75, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                  {i.imageUrl ? <Image source={{ uri: i.imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <Text style={{ fontSize: 34 }}>{CATEGORY_EMOJI[i.category]}</Text>}
                </View>
                <Text numberOfLines={1} style={{ color: t.ink, fontSize: 12, marginTop: 6 }}>{i.name}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ fontFamily: serif, fontSize: 18, color: t.ink, textAlign: 'center', marginVertical: 20 }}>
            {failed ? 'We could not load your wardrobe.' : !items ? 'Styling your look…' : items.length ? 'Add a few more pieces to complete a look.' : 'Your wardrobe is waiting for its first piece.'}
          </Text>
        )}
        {failed ? <Button label="Try again" onPress={load} /> : items ? (
          <Button label={look ? 'See this outfit' : 'Add clothes'} onPress={() => (look ? open(occasion) : go('/add-clothes'))} style={{ alignSelf: 'stretch' }} />
        ) : null}
      </View>

      <Text style={heading}>Dress for</Text>
      <View style={grid}>
        {OCCASIONS.map((o) => (
          <Pressable key={o} accessibilityRole="button" onPress={() => open(o)} style={{ ...card, width: '31%', alignItems: 'center', paddingVertical: 16 }}>
            <Text style={{ fontSize: 24 }}>{OCCASION_EMOJI[o]}</Text>
            <Text style={{ color: t.ink, marginTop: 6, fontSize: 13 }}>{OCCASION_LABELS[o]}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={heading}>Your style studio</Text>
      <View style={grid}>
        {[
          ['My closet', items ? `${items.length} pieces` : ' ', '/wardrobe'],
          ['Plan', 'Outfit calendar', '/calendar'],
          ['Week planner', 'Outfits by occasion', '/planner'],
          ['Stylist', 'Ask for advice', '/chat'],
          ['Pack', 'Trip checklist', '/packing'],
          ['Insights', 'What you wear', '/insights'],
          ['History', 'Past outfits', '/outfit-history'],
          ['My style', 'Preferences', '/onboarding'],
        ].map(([title, sub, path]) => (
          <Pressable key={path} accessibilityRole="button" onPress={() => go(path)} style={{ ...card, width: '48%', padding: 16 }}>
            <Text style={{ fontFamily: serif, fontSize: 18, color: t.ink }}>{title}</Text>
            <Text style={{ color: t.inkSoft, fontSize: 12, marginTop: 4 }}>{sub}</Text>
          </Pressable>
        ))}
      </View>
    </ScreenScroll>
  );
}
