export type DialogButton = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
export type Dialog = { title: string; message?: string; buttons: DialogButton[] };

let queue: Dialog[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showAlert(title: string, message?: string, buttons?: DialogButton[]): void {
  queue = [...queue, { title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] }];
  emit();
}

export const currentDialog = (): Dialog | null => queue[0] ?? null;

export function closeDialog(button?: DialogButton): void {
  queue = queue.slice(1);
  emit();
  button?.onPress?.();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
