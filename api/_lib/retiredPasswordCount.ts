import type {SupabaseClient} from '@supabase/supabase-js';
import {usesRetiredPassword} from './authCrypto.js';

// Called only after the server verifies both levels for the signed-in admin.
// Page by user ID and never accept a list of account IDs from the browser.
export async function countRetiredPasswords(db: SupabaseClient, organizationId: string) {
  let after: string | undefined;
  let count = 0;
  for (;;) {
    let query = db.from('users').select('id,organization_id,is_active,role')
      .eq('organization_id', organizationId).eq('is_active', true)
      .in('role', ['STUDENT', 'TEACHER']).order('id').limit(50);
    if (after) query = query.gt('id', after);
    const users = await query;
    if (users.error || !Array.isArray(users.data)) throw Error('Account count unavailable');
    if (!users.data.length) return {count};
    const ids = new Set<string>();
    for (const row of users.data) {
      if (typeof row.id !== 'string' || !row.id || row.id === after || ids.has(row.id)
        || row.organization_id !== organizationId || row.is_active !== true
        || !['STUDENT', 'TEACHER'].includes(row.role)) throw Error('Invalid account scope');
      ids.add(row.id);
    }
    after = users.data[users.data.length - 1].id;
    const credentials = await db.from('auth_credentials').select('user_id,password_hash', {count: 'exact'})
      .in('user_id', [...ids]);
    if (credentials.error || !Array.isArray(credentials.data) || credentials.count !== credentials.data.length)
      throw Error('Incomplete credential count');
    // Missing credentials require recovery but do not match the retired password.
    for (const row of credentials.data) {
      if (!ids.delete(row.user_id) || typeof row.password_hash !== 'string') throw Error('Invalid credential scope');
      if (await usesRetiredPassword(row.password_hash)) count++;
    }
    if (users.data.length < 50) return {count};
  }
}
