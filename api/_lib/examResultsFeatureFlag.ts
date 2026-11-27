import {validateStagingSupabaseConfiguration} from './supabase.js';

function isEnabledFlag(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

export function isExamResultsFeatureEnabled(): boolean {
  if (process.env.NODE_ENV === 'test' && !process.env.VERCEL) return true;

  const isStagingPreview =
    process.env.VERCEL === '1'
    && process.env.VERCEL_PROJECT_ID === 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV'
    && process.env.VERCEL_ENV === 'preview'
    && process.env.VERCEL_TARGET_ENV === 'preview';
  if (isStagingPreview) {
    try {
      validateStagingSupabaseConfiguration();
    } catch {
      return false;
    }
    return true;
  }

  const productionEnabled = isEnabledFlag(process.env.EXAM_RESULTS_PRODUCTION_ENABLED);
  const isProductionRuntime =
    process.env.VERCEL === '1'
    && process.env.VERCEL_PROJECT_ID === 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k'
    && process.env.VERCEL_ENV === 'production'
    && process.env.VERCEL_TARGET_ENV === 'production';
  if (productionEnabled && isProductionRuntime) {
    const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF?.trim();
    const supabaseUrl = process.env.SUPABASE_URL?.trim().toLowerCase();
    if (
      expectedRef === 'fzzjcwphfrzzrxdqkyvr'
      || (expectedRef === 'hvejtiqncpupcmuudfgj' && supabaseUrl?.includes('fzzjcwphfrzzrxdqkyvr'))
      || supabaseUrl?.includes('fzzjcwphfrzzrxdqkyvr')
    ) {
      return false;
    }
    return true;
  }

  return false;
}
