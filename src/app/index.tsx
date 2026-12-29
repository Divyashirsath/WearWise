import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { confirmLogout } from '../../lib/logout';
import { useAuth } from '../../lib/auth';
import { generateOutfitForUser, generateOutfitRemix, generateOutfitForWeather, rateOutfit, matchAccessory, generateTripPlan } from '../../lib/stylist';
import { analysePalette } from '../../lib/palette';
import type { ClothingView, Occasion, Outfit } from '../../lib/types';
import { OCCASIONS, OCCASION_EMOJI, OCCASION_LABELS } from '../../lib/types';
import { loadWardrobe } from '../../lib/wardrobe';
import { getPreferences, type UserPreferences } from '../../lib/preferences';

type Summary = { total: number; topColour: { hex: string; count: number } | null; versatile: number; readyFor: string[] };

export default function HomeScreen() {
  const t = useAppTheme();
  const { user } = useAuth();
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [recommendation, setRecommendation] = useState<Outfit | null>(null);
  const [recommendationBusy, setRecommendationBusy] = useState(false);
  const [daily, setDaily] = useState<Outfit | null>(null);
  const [dailyBusy, setDailyBusy] = useState(false);
  const [remixes, setRemixes] = useState<Outfit[]>([]);
  const [remixBusy, setRemixBusy] = useState(false);
  const [rating, setRating] = useState<{ rating: number; comment: string } | null>(null);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [accessoryOutfit, setAccessoryOutfit] = useState<Outfit | null>(null);
  const [accessoryBusy, setAccessoryBusy] = useState(false);
  const [tripOutfits, setTripOutfits] = useState<Outfit[]>([]);
  const [tripBusy, setTripBusy] = useState(false);
  const [wardrobe, setWardrobe] = useState<ClothingView[]>([]);
  const [profileEmpty, setProfileEmpty] = useState(false);

  // The "outfit of the day" rotates through the occasions so the hero never
  // repeats within a week.
  const dailyOccasion = OCCASIONS[Math.floor(Date.now() / 86400000) % OCCASIONS.length];

  const loadDaily = useCallback(async () => {
    if (wardrobe.length === 0) {
      setDaily(null);
      return;
    }
    setDailyBusy(true);
    try {
      const { preferences } = await getPreferences();
      const outfit = await generateOutfitForUser(wardrobe, dailyOccasion, [], preferences);
      setDaily(outfit);
    } finally {
      setDailyBusy(false);
    }
  }, [wardrobe, dailyOccasion]);

  useEffect(() => {
    void loadDaily();
  }, [loadDaily]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { isEmpty } = await getPreferences();
      if (active) setProfileEmpty(isEmpty);
    })();
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadWardrobe()
        .then((items) => {
          if (active) setWardrobe(items);
        })
        .catch(() => {
          if (active) setWardrobe([]);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const summary = useMemo(() => summarizeForHome(wardrobe), [wardrobe]);
  const palette = useMemo(() => analysePalette(wardrobe), [wardrobe]);

  const generateFor = useCallback(
    async (plan: Occasion) => {
      setRecommendationBusy(true);
      try {
        const { preferences } = await getPreferences();
        const result = await generateOutfitForUser(wardrobe, plan, [], preferences);
        setRecommendation(result);
      } finally {
        setRecommendationBusy(false);
      }
    },
    [wardrobe],
  );

  const pickOccasion = (plan: Occasion) => {
    setOccasion(plan);
    void generateFor(plan);
  };

  const createOutfit = () => {
    if (!occasion) return;
    router.push({ pathname: '/outfit', params: { occasion } });
  };

  const createDailyOutfit = () => {
    if (!daily) return;
    setOccasion(daily.occasion);
    setRecommendation(daily);
    router.push({ pathname: '/outfit', params: { occasion: daily.occasion } });
  };

  const remix = async () => {
    if (!occasion || !recommendation) return;
    setRemixBusy(true);
    try {
      const { preferences } = await getPreferences();
      const results = await generateOutfitRemix(wardrobe, recommendation, occasion, preferences);
      setRemixes(results);
    } finally {
      setRemixBusy(false);
    }
  };

  const weatherLook = async () => {
    if (wardrobe.length === 0) return;
    setRemixBusy(true);
    try {
      const { preferences } = await getPreferences();
      const outfit = await generateOutfitForWeather(wardrobe, preferences.weather ?? { condition: 'rainy', tempC: 12 }, preferences);
      if (outfit) {
        setOccasion(outfit.occasion);
        setRecommendation(outfit);
      }
    } finally {
      setRemixBusy(false);
    }
  };

  const rate = async () => {
    if (!occasion || !recommendation) return;
    setRatingBusy(true);
    try {
      const { preferences } = await getPreferences();
      const result = await rateOutfit(wardrobe, recommendation, occasion, preferences);
      if (result) setRating(result);
    } finally {
      setRatingBusy(false);
    }
  };

  const addAccessory = async () => {
    if (!occasion || !recommendation) return;
    setAccessoryBusy(true);
    try {
      const { preferences } = await getPreferences();
      const outfit = await matchAccessory(wardrobe, recommendation, occasion, preferences);
      if (outfit) setAccessoryOutfit(outfit);
    } finally {
      setAccessoryBusy(false);
    }
  };

  const packTrip = async () => {
    if (wardrobe.length === 0) return;
    setTripBusy(true);
    try {
      const { preferences } = await getPreferences();
      const results = await generateTripPlan(wardrobe, { days: 3, destination: '', season: 'the current season' }, preferences);
      setTripOutfits(results);
    } finally {
      setTripBusy(false);
    }
  };

  const surprise = () => {
    const plan = OCCASIONS[Math.floor(Math.random() * OCCASIONS.length)];
    pickOccasion(plan);
  };

  const styles = makeStyles(t);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const readyCount = summary.readyFor.length;

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.wordmark}>WearWise</Text>
        <Text style={styles.greeting}>{greeting}</Text>
        <Text style={styles.title}>What should you wear today?</Text>
        <Text style={styles.subtitle}>Your wardrobe. Your style. Your AI stylist.</Text>
      </View>

      {dailyBusy ? (
        <View style={styles.heroCard}>
          <Text style={styles.heroEyebrow}>Outfit of the day</Text>
          <Text style={styles.heroTitle}>Styling…</Text>
          <Text style={styles.heroReason}>One moment while the stylist thinks.</Text>
        </View>
      ) : null}

      {daily ? (
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <Text style={styles.heroEyebrow}>Outfit of the day</Text>
            <Text style={styles.heroEmoji}>{OCCASION_EMOJI[daily.occasion]}</Text>
          </View>
          <Text style={styles.heroTitle}>{OCCASION_LABELS[daily.occasion]}</Text>
          <Text style={styles.heroReason}>{daily.reason}</Text>
          <View style={styles.heroDivider} />
          {daily.items.map((item, index) => (
            <View key={item.id} style={styles.heroItem}>
              <Text style={styles.heroItemIndex}>{String(index + 1).padStart(2, '0')}</Text>
              <View style={styles.heroItemBody}>
                <Text style={styles.heroItemName}>{item.name}</Text>
                <Text style={styles.heroItemMeta}>
                  {item.category} · {item.color}
                </Text>
              </View>
            </View>
          ))}
          <Button label="Create My Outfit" style={styles.heroButton} onPress={createDailyOutfit} labelColor={t.ink} />
        </View>
      ) : null}

      {summary.total > 0 ? (
        <View style={styles.snapshot}>
          <Text style={styles.snapshotEyebrow}>Your wardrobe</Text>
          <View style={styles.snapshotStats}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{summary.total}</Text>
              <Text style={styles.statLabel}>Items</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{summary.versatile}</Text>
              <Text style={styles.statLabel}>Flexible</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{summary.topColour ? summary.topColour.hex : '—'}</Text>
              <Text style={styles.statValueSmall}>Top colour</Text>
            </View>
          </View>
          {palette.palette.length > 0 ? (
            <View style={styles.chipRow}>
              {palette.palette.map((hex) => (
                <View key={hex} style={[styles.chip, { backgroundColor: hex }]} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>What's your plan?</Text>

      <View style={styles.grid}>
        {OCCASIONS.map((item) => {
          const selected = occasion === item;
          const unavailable = summary !== null && summary.readyFor.length > 0 && !summary.readyFor.includes(item);
          return (
            <Pressable
              key={item}
              onPress={() => pickOccasion(item)}
              accessibilityRole="radio"
              accessibilityLabel={OCCASION_LABELS[item]}
              accessibilityHint={unavailable ? 'You may not have enough clothes for this yet' : undefined}
              accessibilityState={{ selected }}
              style={styles.slot}
            >
              {({ pressed }) => (
                <View style={[styles.card, selected && styles.cardSelected, pressed && styles.cardPressed]}>
                  <Text style={styles.emoji}>{OCCASION_EMOJI[item]}</Text>
                  <Text style={[styles.cardText, selected && styles.cardTextSelected]}>{OCCASION_LABELS[item]}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {recommendationBusy ? (
        <View style={styles.result}>
          <Text style={styles.resultTitle}>Styling…</Text>
          <Text style={styles.resultSubtext}>Reading your wardrobe.</Text>
        </View>
      ) : null}

      {occasion && recommendation ? (
        <View style={styles.result}>
          <Text style={styles.resultTitle}>Perfect! 🎯</Text>
          <Text style={styles.resultText}>For {OCCASION_LABELS[occasion].toLowerCase()}</Text>
          <Text style={styles.resultSubtext}>{recommendation.reason}</Text>
          {recommendation.items.map((item) => (
            <View key={item.id} style={styles.recItem}>
              <Text style={styles.recItemName}>{item.name}</Text>
              <Text style={styles.recItemMeta}>
                {item.category} · {item.color}
              </Text>
            </View>
          ))}
          <Button label="✨ Create My Outfit" style={{ marginTop: 18 }} onPress={createOutfit} />
          <Button label="🔁 Remix this outfit" variant="outline" onPress={() => void remix()} disabled={remixBusy} loading={remixBusy} style={{ marginTop: 10 }} />
          <Button label="🌦️ Weather look" variant="outline" onPress={() => void weatherLook()} disabled={remixBusy} loading={remixBusy} style={{ marginTop: 10 }} />
          <Button label="⭐ Rate this outfit" variant="outline" onPress={() => void rate()} disabled={ratingBusy} loading={ratingBusy} style={{ marginTop: 10 }} />
          {rating ? <Text style={styles.resultSubtext}>AI rating: {rating.rating}/10 — {rating.comment}</Text> : null}
          <Button label="✨ Accessories" variant="outline" onPress={() => void addAccessory()} disabled={accessoryBusy} loading={accessoryBusy} style={{ marginTop: 10 }} />
          {accessoryOutfit ? (
            <View style={styles.result}>
              <Text style={styles.resultTitle}>Accessory look ✨</Text>
              <Text style={styles.resultSubtext}>{accessoryOutfit.reason}</Text>
              {accessoryOutfit.items.map((item) => (
                <View key={item.id} style={styles.recItem}>
                  <Text style={styles.recItemName}>{item.name}</Text>
                  <Text style={styles.recItemMeta}>
                    {item.category} · {item.color}
                  </Text>
                </View>
              ))}
              <Button
                label="Use this outfit"
                style={{ marginTop: 18 }}
                onPress={() => {
                  setOccasion(accessoryOutfit.occasion);
                  setRecommendation(accessoryOutfit);
                  router.push({ pathname: '/outfit', params: { occasion: accessoryOutfit.occasion } });
                }}
              />
            </View>
          ) : null}

          <Button label="🎒 Trip pack" variant="outline" onPress={() => void packTrip()} disabled={tripBusy} loading={tripBusy} style={{ marginTop: 10 }} />
          {tripOutfits.length > 0 ? (
            <View style={styles.result}>
              <Text style={styles.resultTitle}>Trip packing 🎒</Text>
              {tripOutfits.map((o) => (
                <View key={o.key} style={styles.recItem}>
                  <Text style={styles.recItemName}>{OCCASION_LABELS[o.occasion]}</Text>
                  <Text style={styles.recItemMeta}>{o.reason}</Text>
                  <Button
                    label="Use this outfit"
                    style={{ marginTop: 8 }}
                    onPress={() => {
                      setOccasion(o.occasion);
                      setRecommendation(o);
                      router.push({ pathname: '/outfit', params: { occasion: o.occasion } });
                    }}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {profileEmpty ? (
        <Button label="✨ Style profile" variant="outline" onPress={() => router.push('/onboarding')} style={{ marginTop: 10 }} />
      ) : null}

      {remixes.length > 0 ? (
        <View style={styles.result}>
          <Text style={styles.resultTitle}>Remixes 🔁</Text>
          {remixes.map((r) => (
            <View key={r.key} style={styles.recItem}>
              <Text style={styles.recItemName}>{OCCASION_LABELS[r.occasion]}</Text>
              <Text style={styles.recItemMeta}>{r.reason}</Text>
              <Button
                label="Use this outfit"
                style={{ marginTop: 8 }}
                onPress={() => {
                  setOccasion(r.occasion);
                  setRecommendation(r);
                  router.push({ pathname: '/outfit', params: { occasion: r.occasion } });
                }}
              />
            </View>
          ))}
        </View>
      ) : null}

      <Button label="👕  My Wardrobe" variant="outline" onPress={() => router.push('/wardrobe')} style={{ marginTop: 16 }} />
      <Button label="📊 Style Insights" variant="ghost" onPress={() => router.push('/insights')} style={{ marginTop: 8 }} />
      <Button label="⚙️ Style Settings" variant="ghost" onPress={() => router.push('/settings')} style={{ marginTop: 8 }} />
      <Button label="📜 Past Outfits" variant="ghost" onPress={() => router.push('/outfit-history')} style={{ marginTop: 8 }} />
      <Button label="🎲 Surprise Me" variant="outline" onPress={surprise} style={{ marginTop: 8 }} />

      <Button label="💬 Chat with Stylist" variant="outline" onPress={() => router.push('/chat')} style={{ marginTop: 8 }} />
      <Button label="📅 Outfit Planner" variant="outline" onPress={() => router.push('/planner')} style={{ marginTop: 8 }} />
      <Button label="🪞 Virtual Try-On" variant="outline" onPress={() => router.push('/try-on')} style={{ marginTop: 8 }} />

      <Button label="Log out" variant="ghost" onPress={() => confirmLogout('local')} style={{ marginTop: 8 }} />

      <Text style={styles.footer}>{user?.email}</Text>
    </ScreenScroll>
  );
}

function summarizeForHome(wardrobe: ClothingView[]): Summary {
  const colours = new Map<string, number>();
  for (const item of wardrobe) {
    colours.set(item.color, (colours.get(item.color) ?? 0) + 1);
  }
  let topColour: Summary['topColour'] = null;
  for (const [hex, count] of colours) {
    if (!topColour || count > topColour.count) topColour = { hex, count };
  }
  return {
    total: wardrobe.length,
    topColour,
    versatile: wardrobe.filter((c) => c.occasions.length === 0).length,
    readyFor: [],
  };
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    header: { paddingBottom: 30 },
    wordmark: { fontSize: 16, fontFamily: serif, fontWeight: '400', letterSpacing: 4, textTransform: 'uppercase', color: t.ink, marginBottom: 44 },
    greeting: { fontSize: 11, fontWeight: '700', letterSpacing: 2.5, textTransform: 'uppercase', color: t.inkSoft, marginBottom: 10 },
    title: { fontSize: 40, fontFamily: serif, fontWeight: '400', lineHeight: 49, letterSpacing: -0.6, color: t.ink },
    subtitle: { fontSize: 15, color: t.inkSoft, marginTop: 14, lineHeight: 22 },

    heroCard: { marginTop: 30, borderRadius: 10, borderTopLeftRadius: 90, borderTopRightRadius: 90, backgroundColor: t.ink, padding: 26, paddingTop: 44 },
    heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    heroEyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 2.5, textTransform: 'uppercase', color: t.ink, opacity: 0.6 },
    heroEmoji: { fontSize: 22 },
    heroTitle: { fontSize: 34, fontFamily: serif, fontWeight: '400', lineHeight: 40, color: t.onInk, marginTop: 18 },
    heroReason: { fontSize: 15, color: t.onInk, opacity: 0.78, marginTop: 12, lineHeight: 23 },
    heroDivider: { height: 1, backgroundColor: t.border, marginVertical: 20 },
    heroItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
    heroItemIndex: { width: 30, fontSize: 12, fontWeight: '700', color: t.ink, opacity: 0.45 },
    heroItemBody: { flex: 1 },
    heroItemName: { fontSize: 16, fontWeight: '700', color: t.onInk },
    heroItemMeta: { fontSize: 12, color: t.onInk, opacity: 0.6, marginTop: 2 },
    heroButton: { backgroundColor: t.onInk, marginTop: 20 },

    snapshot: { marginTop: 34, padding: 22, borderRadius: 24, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    snapshotEyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 2.5, textTransform: 'uppercase', color: t.inkSoft, marginBottom: 16 },
    snapshotStats: { flexDirection: 'row' },
    stat: { flex: 1, alignItems: 'center' },
    statValue: { fontSize: 30, fontFamily: serif, fontWeight: '400', color: t.ink, lineHeight: 34 },
    statValueSmall: { fontSize: 15, fontWeight: '800', color: t.ink, marginTop: 8 },
    statLabel: { fontSize: 11, fontWeight: '600', color: t.inkSoft, marginTop: 6 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18 },
    chip: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: t.border, marginRight: 8, marginBottom: 8 },

    sectionTitle: { fontSize: 22, fontFamily: serif, fontWeight: '400', letterSpacing: -0.2, marginTop: 38, marginBottom: 16, color: t.ink },

    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
    slot: { width: '48%', paddingHorizontal: 6, marginBottom: 12 },
    card: {
      backgroundColor: t.surface,
      borderRadius: 10,
      borderTopLeftRadius: 60,
      borderTopRightRadius: 60,
      borderWidth: 1,
      borderColor: t.border,
      paddingVertical: 24,
      alignItems: 'center',
    },
    cardSelected: { backgroundColor: t.ink, borderColor: t.ink },
    cardPressed: { opacity: 0.85 },
    emoji: { fontSize: 30, marginBottom: 10 },
    cardText: { fontSize: 13, fontWeight: '600', color: t.ink, textAlign: 'center', paddingHorizontal: 10 },
    cardTextSelected: { color: t.onInk },

    result: { marginTop: 16, padding: 22, borderRadius: 24, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    resultTitle: { fontSize: 21, fontFamily: serif, fontWeight: '400', color: t.ink },
    resultText: { fontSize: 17, marginTop: 8, color: t.ink },
    resultSubtext: { color: t.inkSoft, marginTop: 8, lineHeight: 20 },

    recItem: { marginTop: 12 },
    recItemName: { fontSize: 16, fontWeight: '700', color: t.ink },
    recItemMeta: { fontSize: 13, color: t.inkSoft, marginTop: 2 },

    footer: { marginTop: 24, textAlign: 'center', color: t.inkSoft, fontSize: 13 },
  });
}
