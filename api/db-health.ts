import {
  getSupabaseServerClient,
  SupabaseConfigurationError,
} from './_lib/supabase.js';

type VercelRequest = {method?: string};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({success: false, error: 'Yalnızca GET istekleri desteklenir.'});
  }

  try {
    const {error} = await getSupabaseServerClient()
      .from('organizations')
      .select('id')
      .limit(1);

    if (error) {
      console.error('SUPABASE_DB_HEALTH_QUERY_FAILED', {message: error.message});
      return res.status(503).json({success: false, error: 'Veritabanı bağlantısı doğrulanamadı.'});
    }

    return res.status(200).json({success: true, database: 'supabase'});
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      console.error('SUPABASE_DB_HEALTH_CONFIGURATION_FAILED');
    } else {
      console.error('SUPABASE_DB_HEALTH_UNEXPECTED_FAILURE', {
        message: error instanceof Error ? error.message : 'unknown error',
      });
    }
    return res.status(503).json({success: false, error: 'Veritabanı bağlantısı doğrulanamadı.'});
  }
}
