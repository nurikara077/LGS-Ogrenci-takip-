import {AsyncLocalStorage} from 'node:async_hooks';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {EducationLevel} from '../../src/utils/educationLevel.js';

type EducationDatabaseRequest = {
  level: EducationLevel;
  client: SupabaseClient;
};

const requestScope = new AsyncLocalStorage<EducationDatabaseRequest>();

export function withEducationDatabase<T>(scope: EducationDatabaseRequest, operation: () => T): T {
  return requestScope.run(scope, operation);
}

export function educationDatabaseRequest(): EducationDatabaseRequest | undefined {
  return requestScope.getStore();
}
