/**
 * Repository Module Entry Point
 * 
 * Provides unified access to interfaces, domain repositories, and the active IDataStore.
 */

export * from './interfaces/IRepository';
export * from './local/LocalStorageBaseRepository';
export * from './local/LocalStorageDomainRepositories';
export * from './local/LocalStorageDataStore';
export * from './supabase/SupabaseDataStore';

import { IDataStore } from './interfaces/IRepository';
import { SupabaseDataStore } from './supabase/SupabaseDataStore';
import { localDataStore } from './local/LocalStorageDataStore';

/**
 * Returns the currently active IDataStore implementation.
 * Supabase is the default provider; LOCAL_STORAGE is an explicit offline mode.
 */
export function getDataStore(): IDataStore {
  const provider = (import.meta as ImportMeta & {env?: Record<string, string | undefined>}).env?.VITE_DATA_STORE_PROVIDER;
  return selectDataStore(provider);
}

export function selectDataStore(provider?: string): IDataStore {
  return provider === 'LOCAL_STORAGE' ? localDataStore : supabaseDataStore;
}

export const supabaseDataStore = new SupabaseDataStore(localDataStore);
