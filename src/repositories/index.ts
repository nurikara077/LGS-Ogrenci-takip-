/**
 * Repository Module Entry Point
 * 
 * Provides unified access to interfaces, domain repositories, and the active IDataStore.
 */

export * from './interfaces/IRepository';
export * from './local/LocalStorageBaseRepository';
export * from './local/LocalStorageDomainRepositories';
export * from './local/LocalStorageDataStore';
export * from './google/GoogleSheetsDataStore';

import { IDataStore } from './interfaces/IRepository';
import { GoogleSheetsDataStore } from './google/GoogleSheetsDataStore';
import { localDataStore } from './local/LocalStorageDataStore';

/**
 * Returns the currently active IDataStore implementation.
 * Defaults to LocalStorageDataStore. In future phases, this can dynamically return
 * GoogleSheetsDataStore based on AppSettings or environment configuration.
 */
export function getDataStore(): IDataStore {
  const provider = (import.meta as ImportMeta & {env?: Record<string, string | undefined>}).env?.VITE_DATA_STORE_PROVIDER;
  return provider === 'GOOGLE_SHEETS'
    ? googleSheetsDataStore
    : localDataStore;
}

export const googleSheetsDataStore = new GoogleSheetsDataStore(localDataStore);
