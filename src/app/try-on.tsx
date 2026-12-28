import { router } from 'expo-router';
import { Text } from 'react-native';
import { Button } from '../components/button';
import { ScreenScroll } from '../components/screen';
import { useAppTheme } from '../../lib/use-app-theme';

export default function TryOnScreen() {
  const t = useAppTheme();
  return (
    <ScreenScroll>
      <Text style={{ fontSize: 30, color: t.ink, marginTop: 24 }}>Virtual try-on</Text>
      <Text style={{ color: t.inkSoft, marginTop: 14, lineHeight: 22 }}>Coming soon. We will only show it once it can put your real clothes on your real photo.</Text>
      <Button label="← Home" variant="ghost" onPress={() => router.replace('/')} style={{ marginTop: 24 }} />
    </ScreenScroll>
  );
}
