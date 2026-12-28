import { supabase } from './supabase';

/** Asks the server-side stylist. The AI key never reaches the app. */
export async function askStylist(messages: { role: string; content: unknown }[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke('stylist', { body: { messages } });
  if (!error && data?.reply) return data.reply;
  const body = await error?.context?.json?.().catch(() => null);
  throw new Error(body?.error ?? 'The AI stylist is not available right now. “Style me” below still works.');
}
