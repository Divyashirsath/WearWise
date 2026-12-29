import { supabase } from './supabase';

export type SavedMessage = { role: 'user' | 'assistant'; content: string };

export async function loadChat(): Promise<SavedMessage[]> {
  const { data, error } = await supabase.from('chat_messages').select('role,content').order('id', { ascending: false }).limit(50);
  if (error) throw error;
  return ((data ?? []) as SavedMessage[]).reverse();
}

export async function saveChat(messages: SavedMessage[]): Promise<void> {
  const { error } = await supabase.from('chat_messages').insert(messages.map(({ role, content }) => ({ role, content: content.slice(0, 8000) })));
  if (error) throw error;
}

export async function clearChat(): Promise<void> {
  const { error } = await supabase.from('chat_messages').delete().gt('id', 0);
  if (error) throw error;
}
