/**
 * Repository Module Entry Point
 * 
 * Provides unified access to interfaces, domain repositories, and the active IDataStore.
 */

export * from './interfaces/IRepository';
export * from './local/LocalStorageBaseRepository';
export * from './local/LocalStorageDomainRepositories';
export * from './local/LocalStorageDataStore';

import { IDataStore } from './interfaces/IRepository';
import { localDataStore } from './local/LocalStorageDataStore';

/**
 * Returns the currently active IDataStore implementation.
 * Defaults to LocalStorageDataStore. In future phases, this can dynamically return
 * GoogleSheetsDataStore based on AppSettings or environment configuration.
 */
export function getDataStore(): IDataStore {
  return localDataStore;
}
