import {createClient, type SupabaseClient} from '@supabase/supabase-js';

let client: SupabaseClient | undefined;

export class SupabaseConfigurationError extends Error {
  constructor() {
    super('Supabase server configuration is incomplete.');
    this.name = 'SupabaseConfigurationError';
  }
}

export function getSupabaseServerClient(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new SupabaseConfigurationError();
  }

  client = createClient(url, serviceRoleKey, {
    global: {fetch: (input, init) => fetch(input, {...init, cache: 'no-store'})},
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}
