import { goBack } from '../../lib/go-back';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { serif } from '../../lib/fonts';
import { generateOutfitForUser, generateOutfitWithAnchor } from '../../lib/stylist';
import { useAuth } from '../../lib/auth';
import { getPreferences, type UserPreferences } from '../../lib/preferences';
import { loadWardrobe, recentOutfitKeys, type ClothingView } from '../../lib/wardrobe';
import { type Theme } from '../../lib/theme';
import { useAppTheme } from '../../lib/use-app-theme';
import { OCCASIONS, OCCASION_EMOJI, OCCASION_LABELS, type Occasion, type Outfit } from '../../lib/types';
import { type Message } from '../../lib/llm';
import { gapReply, readQuestion } from '../../lib/free-reply';
import { clearChat, loadChat, saveChat } from '../../lib/chat-history';
import { showAlert } from '../../lib/dialog';
import { askStylist } from '../../lib/ai-stylist';

const OPENING: Message = {
  role: 'assistant',
  content: "Hi! I'm your personal AI stylist ✨\nTell me about your style, what you feel like wearing, or ask me for an outfit for any occasion.",
};

export default function ChatScreen() {
  const t = useAppTheme();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([OPENING]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [wardrobe, setWardrobe] = useState<ClothingView[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [occasion, setOccasion] = useState<Occasion>(OCCASIONS[0]);
  const [busyOutfit, setBusyOutfit] = useState(false);
  const [lastOutfit, setLastOutfit] = useState<Outfit | null>(null);
  const styles = makeStyles(t);
  const params = useLocalSearchParams<{ occasion?: string; item?: string }>();
  const occasionParam = (OCCASIONS as readonly string[]).includes(params.occasion ?? '') ? (params.occasion as Occasion) : null;
  const [anchorId, setAnchorId] = useState<string | null>(null);

  useEffect(() => {
    if (occasionParam) setOccasion(occasionParam);
  }, [occasionParam]);

  useEffect(() => {
    if (params.item) setAnchorId(params.item);
  }, [params.item]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [items, keys, prefs] = await Promise.all([loadWardrobe(), recentOutfitKeys(), getPreferences()]);
        if (!active) return;
        setWardrobe(items);
        setRecent(keys);
        setPreferences(prefs.preferences);
      } catch {
        // The chat still works without a wardrobe; the stylist will just answer from taste.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  /** How many messages are already stored; null until the saved chat has loaded. */
  const stored = useRef<number | null>(null);
  useEffect(() => {
    loadChat()
      .then((saved) => {
        stored.current = 1 + saved.length;
        setMessages((prev) => [OPENING, ...saved, ...prev.slice(1)]);
      })
      .catch(() => undefined); // chat still works, it just is not saved
  }, []);
  useEffect(() => {
    if (stored.current === null || busy || busyOutfit || messages.length <= stored.current) return;
    const fresh = messages.slice(stored.current) as { role: 'user' | 'assistant'; content: string }[];
    stored.current = messages.length;
    saveChat(fresh).catch(() => showAlert('Chat not saved', 'Check your internet connection.'));
  }, [messages, busy, busyOutfit]);

  function askToClear() {
    showAlert('Clear chat?', 'Your saved messages are deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () =>
          void clearChat()
            .then(() => {
              stored.current = 1;
              setMessages([OPENING]);
            })
            .catch(() => showAlert('Could not clear', 'Please try again.')),
      },
    ]);
  }

  async function send(question?: string) {
    const text = (question ?? input).trim();
    if (!text || busy) return;

    const history: Message[] = [...messages, { role: 'user', content: text }];
    setMessages([...history, { role: 'assistant', content: '…' }]);
    setInput('');
    setBusy(true);

    try {
      const reply = await askStylist(history.slice(1));
      setMessages([...history, { role: 'assistant', content: reply }]);
    } catch {
      // No AI available (not set up, offline or daily limit): answer for free from the wardrobe.
      const { occasion: wanted, wantsGaps } = readQuestion(text, occasion);
      let content = gapReply(wardrobe);
      if (!wantsGaps) {
        const outfit = await generateOutfitForUser(wardrobe, wanted, recent, preferences).catch(() => null);
        content = outfit
          ? [`For ${OCCASION_LABELS[wanted].toLowerCase()}, try:`, ...outfit.items.map((i) => `• ${i.name}`), outfit.reason].join('\n')
          : `I couldn't build a full outfit yet. ${content}`;
      }
      setMessages([...history, { role: 'assistant', content }]);
    } finally {
      setBusy(false);
    }
  }

  async function styleMe() {
    setBusyOutfit(true);
    try {
      const anchor = anchorId ? wardrobe.find((w) => w.id === anchorId) ?? null : null;
      const outfit = anchor
        ? generateOutfitWithAnchor(wardrobe, anchor, occasion, preferences)
        : await generateOutfitForUser(wardrobe, occasion, recent, preferences);
      if (!outfit) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: 'Your wardrobe needs a few more pieces before I can style you for that one. Add some clothes and try again!' },
        ]);
        return;
      }

      const lines = [
        `Here's your AI stylist pick for ${OCCASION_LABELS[occasion].toLowerCase()} ✨`,
        outfit.reason,
        ...outfit.items.map((i) => `• ${i.name} — ${i.category} · ${i.color}`),
      ];
      setLastOutfit(outfit);
      setMessages((prev) => [...prev, { role: 'assistant', content: lines.join('\n') }]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: e instanceof Error ? e.message : 'Could not style you right now. Try again in a moment.' },
      ]);
    } finally {
      setBusyOutfit(false);
    }
  }

  const renderContent = (m: Message) =>
    typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n');

  return (
    <ScreenScroll>
      <View style={styles.header}>
        <Text style={styles.title}>AI Stylist 💬</Text>
        <Text style={styles.subtitle}>Chat with your personal style assistant.</Text>
      </View>

      <View style={[styles.thread, { backgroundColor: t.surface }]}>
        {messages.map((m, idx) => {
          const mine = m.role === 'user';
          return (
            <View key={idx} style={[styles.row, mine && styles.rowMine]}>
              <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{renderContent(m)}</Text>
              </View>
            </View>
          );
        })}

        {busy ? (
          <View style={styles.row}>
            <View style={[styles.bubble, styles.bubbleTheirs, styles.bubbleBusy]}>
              <ActivityIndicator color={t.accent} />
            </View>
          </View>
        ) : null}
      </View>

      {messages.length > 1 ? (
        <Pressable accessibilityRole="button" onPress={askToClear} disabled={busy || busyOutfit} style={{ alignSelf: 'flex-end', padding: 8 }}>
          <Text style={styles.chipText}>Clear chat</Text>
        </Pressable>
      ) : null}
      <View style={styles.chips}>
        {['What should I wear today?', 'Outfit for college', 'What am I missing?'].map((q) => (
          <Pressable key={q} accessibilityRole="button" disabled={busy} onPress={() => void send(q)} style={styles.chip}>
            <Text style={styles.chipText}>{q}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.composer}>
        <TextInput
          style={[styles.input, { backgroundColor: t.surface, borderColor: input ? t.ink : t.border, color: t.ink }]}
          value={input}
          onChangeText={setInput}
          placeholder="Ask about style, outfits…"
          placeholderTextColor={t.inkSoft}
          multiline
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          accessibilityLabel="Message your stylist"
        />
        <Button
          label="Send"
          onPress={() => void send()}
          disabled={busy || input.trim().length === 0}
          loading={busy}
          style={{ alignSelf: 'flex-end' }}
        />
      </View>

      <Text style={styles.meta}>Wardrobe items loaded: {wardrobe.length}</Text>

      <Text style={styles.label}>Or let the stylist pick for you</Text>
      <View style={styles.chips}>
        {OCCASIONS.map((value) => (
          <Pressable
            key={value}
            onPress={() => setOccasion(value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: occasion === value }}
            style={({ pressed }) => [styles.chip, occasion === value && styles.chipSelected, pressed && { opacity: 0.8 }]}
          >
            <Text style={[styles.chipText, occasion === value && styles.chipTextSelected]}>
              {OCCASION_EMOJI[value]} {OCCASION_LABELS[value]}
            </Text>
          </Pressable>
        ))}
      </View>

      <Button label={busyOutfit ? 'Styling…' : '✨ Style me for this'} onPress={() => void styleMe()} disabled={busyOutfit} loading={busyOutfit} style={{ marginTop: 10 }} />

      {lastOutfit ? (
        <Button
          label="✨ Try this on me"
          variant="outline"
          onPress={() => router.push({ pathname: '/try-on', params: { occasion: lastOutfit.occasion } })}
          style={{ marginTop: 10 }}
        />
      ) : null}

      <Button label="← Back" variant="ghost" onPress={() => goBack()} style={{ marginTop: 8 }} />
    </ScreenScroll>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    header: { paddingTop: 24, paddingBottom: 18 },
    title: { fontSize: 30, fontFamily: serif, fontWeight: '400', color: t.ink },
    subtitle: { color: t.inkSoft, marginTop: 8, fontSize: 15 },
    thread: { backgroundColor: t.surface, borderRadius: 24, borderWidth: 1, borderColor: t.border, padding: 18, minHeight: 300, maxHeight: 420 },
    row: { flexDirection: 'row', marginBottom: 10 },
    rowMine: { justifyContent: 'flex-end' },
    bubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18 },
    bubbleMine: { backgroundColor: t.ink, borderBottomRightRadius: 18 },
    bubbleTheirs: { backgroundColor: t.surfaceAlt, borderBottomLeftRadius: 18 },
    bubbleBusy: { paddingVertical: 16, alignItems: 'center' },
    bubbleText: { fontSize: 15, lineHeight: 21, color: t.ink },
    bubbleTextMine: { color: t.onInk },
    composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 14 },
    input: { flex: 1, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, minHeight: 48 },
    meta: { color: t.inkSoft, fontSize: 12, marginTop: 10 },
    label: { fontSize: 13, fontWeight: '700', color: t.inkSoft, marginTop: 16, marginBottom: 10 },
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
  });
}
