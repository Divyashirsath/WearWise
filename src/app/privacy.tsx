import { router } from 'expo-router';
import { Text } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { useAppTheme } from '../../lib/use-app-theme';

export default function PrivacyScreen() {
  const t = useAppTheme();
  return (
    <ScreenScroll>
      <Text style={{ fontSize: 30, color: t.ink, marginTop: 24 }}>Privacy</Text>
      <Text style={{ color: t.inkSoft, marginTop: 14, lineHeight: 22 }}>WearWise stores your email, style preferences, clothing details, photos and outfit history with Supabase.</Text>
      <Text style={{ color: t.inkSoft, marginTop: 14, lineHeight: 22 }}>Your photos are in private storage that only your account can open.</Text>
      <Text style={{ color: t.inkSoft, marginTop: 14, lineHeight: 22 }}>If the AI stylist is switched on, your questions and clothing names and details are sent to Anthropic to write an answer. Photos are not sent.</Text>
      <Text style={{ color: t.inkSoft, marginTop: 14, lineHeight: 22 }}>You can delete your account and its data in Settings.</Text>
      <Button label="← Home" variant="ghost" onPress={() => router.replace('/')} style={{ marginTop: 24 }} />
    </ScreenScroll>
  );
}
