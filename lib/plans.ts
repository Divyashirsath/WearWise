import { supabase } from './supabase';

export type Plan = { planned_on: string; event: string; item_ids: string[] };

/** Local calendar date as YYYY-MM-DD (toISOString would shift the day in India). */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function loadPlans(): Promise<Plan[]> {
  const { data, error } = await supabase.from('outfit_plans').select('planned_on,event,item_ids').order('planned_on');
  if (error) throw error;
  return (data ?? []) as Plan[];
}

export async function savePlan(plan: Plan): Promise<void> {
  const { error } = await supabase.from('outfit_plans').upsert(plan, { onConflict: 'user_id,planned_on' });
  if (error) throw error;
}

export async function deletePlan(day: string): Promise<void> {
  const { error } = await supabase.from('outfit_plans').delete().eq('planned_on', day);
  if (error) throw error;
}
