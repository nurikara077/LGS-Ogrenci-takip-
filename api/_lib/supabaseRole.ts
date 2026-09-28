export type SupabaseActorRole = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type FrontendUserRole = 'INSTITUTE_ADMIN' | 'TEACHER' | 'STUDENT';

export type NormalizedSupabaseRole = {
  actorRole: SupabaseActorRole;
  userRole: FrontendUserRole;
};

export function normalizeSupabaseRole(role: unknown): NormalizedSupabaseRole | undefined {
  if (role === 'ADMIN' || role === 'INSTITUTE_ADMIN') {
    return {actorRole: 'ADMIN', userRole: 'INSTITUTE_ADMIN'};
  }
  if (role === 'TEACHER' || role === 'STUDENT') {
    return {actorRole: role, userRole: role};
  }
  return undefined;
}
