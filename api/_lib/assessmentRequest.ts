import {AsyncLocalStorage} from 'node:async_hooks';
import type {EducationLevel} from '../../src/utils/educationLevel.js';
import type {SupabaseActor} from './supabaseActor.js';

export type AssessmentScope = {actor: SupabaseActor; level: EducationLevel};
const scope = new AsyncLocalStorage<AssessmentScope>();

export function assessmentRequest(): AssessmentScope | undefined {
  return scope.getStore();
}

export function withAssessmentRequest<T>(context: AssessmentScope, work: () => T): T {
  return scope.run(context, work);
}
