import { ActivityIndicator, Pressable, Text } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useAppTheme } from '../../lib/use-app-theme';

type Variant = 'primary' | 'accent' | 'outline' | 'ghost';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Overrides the label text colour (used for CTAs placed on coloured surfaces). */
  labelColor?: string;
};

export function Button({ label, onPress, variant = 'primary', disabled, loading, style, labelColor }: Props) {
  const inert = Boolean(disabled || loading);
  const t = useAppTheme();

  const CONTAINER: Record<Variant, ViewStyle> = {
    primary: { backgroundColor: t.ink },
    accent: { backgroundColor: t.accent },
    outline: { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    ghost: { backgroundColor: 'transparent' },
  };

  const LABEL: Record<Variant, { color: string }> = {
    primary: { color: t.onInk },
    accent: { color: '#FFFFFF' },
    outline: { color: t.ink },
    ghost: { color: t.inkSoft },
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={inert}
      accessibilityRole="button"
      accessibilityState={{ disabled: inert, busy: Boolean(loading) }}
      style={({ pressed }) => [
        {
          paddingVertical: 17,
          paddingHorizontal: 22,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
        },
        CONTAINER[variant],
        pressed && !inert && { opacity: 0.75 },
        inert && { opacity: 0.45 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={LABEL[variant].color} />
      ) : (
        <Text style={[{ fontSize: 16, fontWeight: '700' }, { color: labelColor ?? LABEL[variant].color }]}>{label}</Text>
      )}
    </Pressable>
  );
}
