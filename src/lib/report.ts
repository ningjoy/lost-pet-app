import { supabase } from './supabase';

/**
 * Owner action: close a lost report because the pet is home. The rules only let
 * the report owner do this, and a closed report no longer takes sightings.
 */
export async function markReportFound(reportId: string): Promise<void> {
  const { error } = await supabase
    .from('lost_reports')
    .update({ status: 'found', closed_at: new Date().toISOString() })
    .eq('id', reportId);
  if (error) throw error;
}
