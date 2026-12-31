import { goBack } from '../../lib/go-back';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { showAlert } from '../../lib/dialog';
import { serif } from '../../lib/fonts';
import { generateOutfits } from '../../lib/stylist';
import { OCCASIONS, OCCASION_LABELS, type Occasion } from '../../lib/types';
import { useAppTheme } from '../../lib/use-app-theme';
import { loadWardrobe, type ClothingView } from '../../lib/wardrobe';

export default function PackingScreen() {
  const t = useAppTheme();
  const [items, setItems] = useState<ClothingView[]>([]);
  const [days, setDays] = useState(3);
  const [occasion, setOccasion] = useState<Occasion>('casual');
  const [packed, setPacked] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadWardrobe()
        .then(setItems)
        .catch(() => showAlert('Could not load your wardrobe', 'Check your internet and try again.'));
    }, []),
  );

  const outfits = generateOutfits(items, occasion).outfits.slice(0, days);
  const list = [...new Map(outfits.flatMap((o) => o.items).map((i) => [i.id, i])).values()];
  const chip = (on: boolean) => ({ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: t.ink, backgroundColor: on ? t.ink : 'transparent' });
  const row = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8, marginTop: 12 };

  return (
    <ScreenScroll>
      <Text style={{ fontFamily: serif, fontSize: 30, color: t.ink, marginTop: 16 }}>Packing List</Text>
      <View style={row}>
        {[2, 3, 5, 7].map((n) => (
          <Pressable key={n} accessibilityRole="button" onPress={() => setDays(n)} style={chip(n === days)}>
            <Text style={{ color: n === days ? t.bg : t.ink }}>{n} days</Text>
          </Pressable>
        ))}
      </View>
      <View style={row}>
        {OCCASIONS.map((o) => (
          <Pressable key={o} accessibilityRole="button" onPress={() => setOccasion(o)} style={chip(o === occasion)}>
            <Text style={{ color: o === occasion ? t.bg : t.ink }}>{OCCASION_LABELS[o]}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ color: t.inkSoft, marginVertical: 16 }}>
        {list.length
          ? `${list.filter((i) => packed.includes(i.id)).length} of ${list.length} packed, for ${outfits.length} different outfits.`
          : 'Add a top, a bottom and shoes for this occasion to get a list.'}
      </Text>
      {list.map((i) => {
        const done = packed.includes(i.id);
        return (
          <Pressable key={i.id} accessibilityRole="checkbox" accessibilityState={{ checked: done }} aria-checked={done}
            onPress={() => setPacked((p) => (done ? p.filter((id) => id !== i.id) : [...p, i.id]))} style={{ paddingVertical: 10 }}>
            <Text style={{ fontSize: 16, color: t.ink }}>{done ? '✅' : '⬜'} {i.name}</Text>
          </Pressable>
        );
      })}
      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 16 }} />
    </ScreenScroll>
  );
}
