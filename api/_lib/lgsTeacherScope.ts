// Only the legacy LGS portal uses these queries. The separate school portal
// resolves its own level. Production may still lack the education_level column.
export function lgsPortalScope<T>(query: T): T {
  if (process.env.VERCEL_PROJECT_ID !== 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV'
    || process.env.VERCEL_ENV !== 'preview') return query;
  return (query as unknown as {eq(column: string, value: string): T})
    .eq('education_level', 'MIDDLE_SCHOOL');
}

export const lgsTeacherScope = lgsPortalScope;
