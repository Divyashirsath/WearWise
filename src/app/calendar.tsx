import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { ScreenScroll } from '../components/screen';
import { showAlert } from '../../lib/dialog';
import { serif } from '../../lib/fonts';
import { dayKey, deletePlan, loadPlans, savePlan, type Plan } from '../../lib/plans';
import { generateOutfits } from '../../lib/stylist';
import { CATEGORY_EMOJI, OCCASIONS, OCCASION_LABELS, type Occasion } from '../../lib/types';
import { useAppTheme } from '../../lib/use-app-theme';
import { loadWardrobe, type ClothingView } from '../../lib/wardrobe';

export default function CalendarScreen() {
  const t = useAppTheme();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [plans, setPlans] = useState<Plan[]>([]);
  const [items, setItems] = useState<ClothingView[]>([]);
  const [event, setEvent] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [occasion, setOccasion] = useState<Occasion>(OCCASIONS[0]);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([loadPlans(), loadWardrobe()])
      .then(([p, w]) => {
        setPlans(p);
        setItems(w);
      })
      .catch(() => showAlert('Could not load your calendar', 'Check your internet and open it again.'));
  }, []);

  useEffect(() => {
    const plan = plans.find((p) => p.planned_on === day);
    setEvent(plan?.event ?? '');
    setPicked(plan?.item_ids ?? []);
  }, [day, plans]);

  function suggest() {
    const options = generateOutfits(items, occasion).outfits;
    if (!options.length) return showAlert('Not enough clothes', 'Add a top, a bottom and shoes first.');
    setPicked(options[turn % options.length].items.map((i) => i.id));
    setTurn(turn + 1);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      setPlans(await loadPlans());
    } catch {
      showAlert('Not saved', 'Check your internet and try again.');
    } finally {
      setBusy(false);
    }
  }

  const year = month.getFullYear();
  const m = month.getMonth();
  const cells = [...Array(month.getDay()).fill(0), ...Array.from({ length: new Date(year, m + 1, 0).getDate() }, (_, i) => i + 1)];
  const chip = (on: boolean) => ({ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: t.ink, backgroundColor: on ? t.ink : 'transparent' });

  return (
    <ScreenScroll>
      <Text style={{ fontFamily: serif, fontSize: 30, color: t.ink, marginTop: 16 }}>Outfit Calendar</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 12 }}>
        <Button label="‹" variant="ghost" onPress={() => setMonth(new Date(year, m - 1, 1))} />
        <Text style={{ fontFamily: serif, fontSize: 18, color: t.ink }}>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
        <Button label="›" variant="ghost" onPress={() => setMonth(new Date(year, m + 1, 1))} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: t.inkSoft }}>{d}</Text>
        ))}
        {cells.map((n, i) => {
          const key = n ? dayKey(new Date(year, m, n)) : '';
          const planned = plans.some((p) => p.planned_on === key);
          return (
            <Pressable key={i} disabled={!n} onPress={() => setDay(key)} accessibilityRole="button" accessibilityLabel={key || undefined}
              style={{ width: '14.28%', alignItems: 'center', paddingVertical: 8, borderRadius: 20, backgroundColor: key === day ? t.ink : 'transparent' }}>
              <Text style={{ color: key === day ? t.bg : t.ink }}>{n || ''}</Text>
              <Text style={{ fontSize: 8, color: t.accent }}>{planned ? '●' : ' '}</Text>
            </Pressable>
          );
        })}
      </View>

      <Field label={`Plan for ${day}`} value={event} onChangeText={setEvent} placeholder="Event or note" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {OCCASIONS.map((o) => (
          <Pressable key={o} onPress={() => setOccasion(o)} style={chip(o === occasion)}>
            <Text style={{ color: o === occasion ? t.bg : t.ink }}>{OCCASION_LABELS[o]}</Text>
          </Pressable>
        ))}
      </View>
      <Button label="Suggest outfit" variant="outline" onPress={suggest} style={{ marginVertical: 12 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        {items.filter((i) => picked.includes(i.id)).map((i) => (
          <View key={i.id} style={{ width: 96, alignItems: 'center' }}>
            {i.imageUrl ? <Image source={{ uri: i.imageUrl }} style={{ width: 96, height: 120, borderRadius: 8 }} /> : <Text style={{ fontSize: 40 }}>{CATEGORY_EMOJI[i.category]}</Text>}
            <Text numberOfLines={1} style={{ color: t.ink, fontSize: 12 }}>{i.name}</Text>
          </View>
        ))}
      </View>
      <Button label="🧳 Pack for a trip" variant="ghost" onPress={() => router.push('/packing' as never)} />
      <Button label="Save plan" loading={busy} disabled={busy || (!event.trim() && !picked.length)}
        onPress={() => void run(() => savePlan({ planned_on: day, event: event.trim(), item_ids: picked }))} />
      {plans.some((p) => p.planned_on === day) ? (
        <Button label="Remove plan" variant="ghost" disabled={busy} onPress={() => void run(() => deletePlan(day))} />
      ) : null}
    </ScreenScroll>
  );
}
