import { ScrollView, View } from 'react-native';
import type { RefreshControlProps, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../lib/use-app-theme';

type BaseProps = {
  children: React.ReactNode;
  /** Extra space under the last child, inside the safe area. */
  bottomInset?: boolean;
  style?: StyleProp<ViewStyle>;
};

function useScreenPadding(hasHeader: boolean) {
  const insets = useSafeAreaInsets();
  return {
    paddingTop: hasHeader ? insets.top + 12 : insets.top,
    paddingBottom: insets.bottom,
  };
}

/** Fixed-height page body. Use when the content fits without scrolling. */
export function Screen({ children, bottomInset = true, style }: BaseProps) {
  const padding = useScreenPadding(false);
  return (
    <View
      style={[
        { flex: 1, backgroundColor: useAppTheme().bg, paddingHorizontal: 24 },
        padding,
        bottomInset && { paddingBottom: padding.paddingBottom + 24 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Scrollable page body. Preferred for anything that can overflow. */
export function ScreenScroll({
  children,
  bottomInset = true,
  style,
  refreshControl,
}: BaseProps & { refreshControl?: React.ReactElement<RefreshControlProps> }) {
  const padding = useScreenPadding(false);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: useAppTheme().bg }}
      contentContainerStyle={[
        { paddingHorizontal: 24, flexGrow: 1 },
        padding,
        bottomInset && { paddingBottom: padding.paddingBottom + 24 },
        style,
      ]}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}
