import {assessmentRequest} from './assessmentRequest.js';
import {getSupabaseServerClient} from './supabase.js';

export function assessmentRpc(operation: string, legacyFunction: string, args: Record<string, unknown>) {
  const db = getSupabaseServerClient();
  const scope = assessmentRequest();
  if (!scope) return db.rpc(legacyFunction, args);
  return db.rpc('education_assessment_rpc', {
    p_org: scope.actor.organizationId, p_actor: scope.actor.id, p_level: scope.level,
    p_operation: operation, p_args: args,
  });
}
