import { router, usePathname, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useAppTheme } from '../../lib/use-app-theme';

const TABS = [
  ['/', '🏠', 'Home'],
  ['/wardrobe', '👗', 'Closet'],
  ['/add-clothes', '➕', 'Add'],
  ['/calendar', '📅', 'Plan'],
  ['/chat', '💬', 'Stylist'],
  ['/settings', '⚙️', 'Settings'],
] as const;

export function TabBar() {
  const t = useAppTheme();
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  const { session } = useAuth();
  if (!session || !TABS.some(([href]) => href === path)) return null;
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: t.border, backgroundColor: t.surface, paddingBottom: bottom }}>
      {TABS.map(([href, icon, label]) => (
        <Pressable
          key={href}
          onPress={() => href !== path && router.navigate(href as Href)}
          accessibilityRole="tab"
          accessibilityLabel={`${label} tab`}
          accessibilityState={{ selected: href === path }}
          style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}
        >
          <Text style={{ fontSize: 20 }}>{icon}</Text>
          <Text style={{ fontSize: 11, color: href === path ? t.ink : t.inkSoft, fontWeight: href === path ? '700' : '400' }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
