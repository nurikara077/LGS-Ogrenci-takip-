/**
 * LocalStorage Generic Base Repository
 * 
 * Implements IRepository<T, TId> using browser localStorage as the persistence layer.
 * Includes in-memory fallback for SSR/testing environments and preserves existing stored data.
 */

import { IRepository } from '../interfaces/IRepository';

class MemoryStorageFallback implements Storage {
  private store: Map<string, string> = new Map();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const memoryStorageInstance = new MemoryStorageFallback();

export function getSafeStorage(): Storage {
  const candidate =
    typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : typeof globalThis !== 'undefined' && (globalThis as any).localStorage
      ? (globalThis as any).localStorage
      : null;

  if (candidate) {
    try {
      const testKey = '__storage_test__';
      candidate.setItem(testKey, '1');
      candidate.removeItem(testKey);
      return candidate;
    } catch {
      return memoryStorageInstance;
    }
  }
  return memoryStorageInstance;
}

export class LocalStorageBaseRepository<T extends Record<string, any>, TId = string> implements IRepository<T, TId> {
  protected storageKey: string;
  protected seedData: T[];
  protected idField: string;

  constructor(storageKey: string, seedData: T[] = [], idField: string = 'id') {
    this.storageKey = storageKey;
    this.seedData = seedData;
    this.idField = idField;
  }

  /**
   * Reads the current raw array from localStorage.
   * If the key does not exist yet, initializes storage with seedData.
   */
  public rawLoad(): T[] {
    const storage = getSafeStorage();
    const raw = storage.getItem(this.storageKey);
    if (!raw) {
      // Initialize with seed data if storage is empty
      if (this.seedData && this.seedData.length > 0) {
        this.rawSave(this.seedData);
        return [...this.seedData];
      }
      return [];
    }

    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
      return [];
    } catch (err) {
      console.warn(`[LocalStorageBaseRepository] Failed to parse key ${this.storageKey}:`, err);
      return [...this.seedData];
    }
  }

  /**
   * Persists items directly to localStorage.
   */
  public rawSave(items: T[]): void {
    const storage = getSafeStorage();
    try {
      storage.setItem(this.storageKey, JSON.stringify(items));
    } catch (err) {
      console.error(`[LocalStorageBaseRepository] Failed to save key ${this.storageKey}:`, err);
    }
  }

  public async getAll(filter?: (item: T) => boolean): Promise<T[]> {
    const items = this.rawLoad();
    if (filter) {
      return items.filter(filter);
    }
    return items;
  }

  public async getById(id: TId): Promise<T | null> {
    const items = this.rawLoad();
    const found = items.find((item) => String(item[this.idField]) === String(id));
    return found ? { ...found } : null;
  }

  public async create(item: Omit<T, 'id'> & { id?: TId }): Promise<T> {
    const items = this.rawLoad();
    const generatedId = (item as any)[this.idField] || `${this.storageKey.split('_').pop()}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    
    const newItem = {
      ...item,
      [this.idField]: generatedId,
    } as T;

    items.push(newItem);
    this.rawSave(items);
    return { ...newItem };
  }

  public async update(id: TId, updates: Partial<T>): Promise<T> {
    const items = this.rawLoad();
    const index = items.findIndex((item) => String(item[this.idField]) === String(id));
    if (index === -1) {
      throw new Error(`Item with ${this.idField}="${String(id)}" not found in ${this.storageKey}`);
    }

    const updatedItem = {
      ...items[index],
      ...updates,
      [this.idField]: items[index][this.idField], // Ensure ID is never mutated
    };

    items[index] = updatedItem;
    this.rawSave(items);
    return { ...updatedItem };
  }

  public async delete(id: TId): Promise<boolean> {
    const items = this.rawLoad();
    const initialLength = items.length;
    const filtered = items.filter((item) => String(item[this.idField]) !== String(id));
    if (filtered.length !== initialLength) {
      this.rawSave(filtered);
      return true;
    }
    return false;
  }

  public async batchCreate(items: (Omit<T, 'id'> & { id?: TId })[]): Promise<T[]> {
    const existing = this.rawLoad();
    const createdList: T[] = [];

    for (const item of items) {
      const generatedId = (item as any)[this.idField] || `${this.storageKey.split('_').pop()}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const newItem = {
        ...item,
        [this.idField]: generatedId,
      } as T;
      existing.push(newItem);
      createdList.push(newItem);
    }

    this.rawSave(existing);
    return createdList;
  }

  public async batchUpdate(items: { id: TId; updates: Partial<T> }[]): Promise<T[]> {
    const existing = this.rawLoad();
    const updatedList: T[] = [];

    for (const { id, updates } of items) {
      const index = existing.findIndex((item) => String(item[this.idField]) === String(id));
      if (index !== -1) {
        existing[index] = {
          ...existing[index],
          ...updates,
          [this.idField]: existing[index][this.idField],
        };
        updatedList.push({ ...existing[index] });
      }
    }

    this.rawSave(existing);
    return updatedList;
  }

  /**
   * Resets this repository's storage back to its initial seed data.
   */
  public async resetToInitial(): Promise<void> {
    this.rawSave(this.seedData);
  }
}
