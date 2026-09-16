/**
 * Canonical organization identity (FAZ 5 data integrity fix).
 *
 * Production Google Sheets rows were written by different code generations with
 * three different values for the same institution (Tarhan Koleji):
 *
 *   - `kurum-1`  → the canonical production id (api/auth, addTeacher, addStudent)
 *   - `org-1`    → legacy id written by older resources/classes code
 *   - `""`       → blank organizationId on legacy rows (and on the Nuri Kara
 *                  Kullanicilar row when the configured-hash login response
 *                  omitted the field)
 *
 * Every read/write boundary must therefore funnel through these helpers so the
 * app evaluates `org-1`, `kurum-1` and blank legacy rows as ONE institution,
 * while real other institutions (e.g. `org-2`) are never rewritten.
 */

/** The only institutional (Tarhan Koleji) organization id used for writes. */
export const CANONICAL_ORGANIZATION_ID = 'kurum-1';

/** Legacy ids that were used for the same Tarhan Koleji institution. */
const LEGACY_ORGANIZATION_ALIASES: Record<string, string> = {
  'org-1': CANONICAL_ORGANIZATION_ID,
};

/**
 * Normalizes any stored organization/institution id to its canonical value.
 * Blank/undefined input yields `undefined` so callers can decide what a blank
 * legacy row means; other real institutions pass through untouched.
 */
export function normalizeOrganizationId(raw?: string | null): string | undefined {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return undefined;
  return LEGACY_ORGANIZATION_ALIASES[value.toLowerCase()] ?? value;
}

/**
 * Write-boundary resolver: a missing organizationId always resolves to the
 * canonical Tarhan kurumu so a new resource/teacher/student is never written
 * with a legacy alias or a blank id. A concrete foreign id (e.g. `org-2`) is
 * preserved as-is.
 */
export function resolveWriteOrganizationId(raw?: string | null): string {
  return normalizeOrganizationId(raw) ?? CANONICAL_ORGANIZATION_ID;
}

/**
 * Read/visibility-boundary comparator. Blank legacy rows are treated as
 * belonging to the canonical Tarhan kurumu, so they stay visible for the
 * `kurum-1` admin instead of silently disappearing — but a different real
 * institution (e.g. `org-2`) can never match them.
 */
export function organizationIdsMatch(a?: string | null, b?: string | null): boolean {
  const normalizedA = normalizeOrganizationId(a) ?? CANONICAL_ORGANIZATION_ID;
  const normalizedB = normalizeOrganizationId(b) ?? CANONICAL_ORGANIZATION_ID;
  return normalizedA === normalizedB;
}

/**
 * Kurum kaynağı görünürlüğü.
 *
 * The stored `institutionId` is preferred over `organizationId` (that is the
 * established precedence), and both go through the canonical comparator so:
 *   - `org-1` / blank legacy rows of Tarhan Koleji stay visible for `kurum-1`,
 *     no matter whether the admin's own Kullanicilar row carries `kurum-1`, the
 *     legacy `org-1` alias or no organization at all;
 *   - a foreign institution's resource is still never shown to another tenant.
 */
export function isResourceVisibleForOrganization(
  resource: { institutionId?: string | null; organizationId?: string | null },
  organizationId?: string | null,
): boolean {
  return organizationIdsMatch(resource.institutionId || resource.organizationId, organizationId);
}
