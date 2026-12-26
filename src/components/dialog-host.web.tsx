import { useSyncExternalStore } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { closeDialog, currentDialog, subscribe } from '../../lib/dialog.web';
import { useAppTheme } from '../../lib/use-app-theme';

export function DialogHost() {
  const t = useAppTheme();
  const dialog = useSyncExternalStore(subscribe, currentDialog, currentDialog);
  if (!dialog) return null;
  const cancel = dialog.buttons.find((b) => b.style === 'cancel');

  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => closeDialog(cancel)}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <View role="alertdialog" aria-label={dialog.title} style={{ width: '100%', maxWidth: 360, borderRadius: 16, padding: 20, backgroundColor: t.surface }}>
          <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{dialog.title}</Text>
          {dialog.message ? <Text style={{ color: t.inkSoft, marginTop: 8 }}>{dialog.message}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
            {dialog.buttons.map((b, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                onPress={() => closeDialog(b)}
                style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: t.border }}
              >
                <Text style={{ color: b.style === 'destructive' ? t.danger : t.ink, fontWeight: '600' }}>{b.text ?? 'OK'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}
