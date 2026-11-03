import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const migration = readFileSync(
  new URL('../../supabase/migrations/202611030001_auth_credential_uniqueness.sql', import.meta.url),
  'utf8',
).toLowerCase().replace(/\s+/g, ' ');

describe('auth credential uniqueness migration safeguards', () => {
  it('fails closed on unexpected table, column, null, and duplicate states', () => {
    expect(migration).toContain("to_regclass('public.auth_credentials')");
    expect(migration).toContain("credential_table_kind is distinct from 'r'::\"char\"");
    expect(migration).toContain("attname = 'user_id'");
    expect(migration).toContain('user_id is null');
    expect(migration).toContain('user_id_not_null is distinct from true');
    expect(migration).toContain('having count(*) > 1');
  });

  it('validates the named index target, key, uniqueness, validity, and shape', () => {
    expect(migration).toContain("index_schema.nspname = 'public'");
    expect(migration).toContain("index_relation.relname = 'auth_credentials_user_id_key'");
    expect(migration).toContain("existing_index.relkind is distinct from 'i'::\"char\"");
    expect(migration).toContain('existing_index.indrelid is distinct from credential_table_oid');
    expect(migration).toContain('existing_index.indisunique is distinct from true');
    expect(migration).toContain('existing_index.indisvalid is distinct from true');
    expect(migration).toContain('existing_index.indisready is distinct from true');
    expect(migration).toContain('existing_index.indislive is distinct from true');
    expect(migration).toContain('existing_index.indnkeyatts is distinct from 1');
    expect(migration).toContain('existing_index.indnatts is distinct from 1');
    expect(migration).toContain('existing_index.attname is distinct from \'user_id\'');
    expect(migration).toContain('existing_index.has_no_predicate is distinct from true');
    expect(migration).toContain('existing_index.has_no_expressions is distinct from true');
    expect(migration).toContain("existing_index.amname is distinct from 'btree'");
    expect(migration).toContain('index_metadata.indkey[0] = user_id_attnum');
    expect(migration).toContain('into has_user_id_unique_index');
    expect(migration).toContain('if not has_user_id_unique_index then');
    expect(migration).toContain('create unique index auth_credentials_user_id_key on public.auth_credentials (user_id)');
    expect(migration).not.toContain('if not exists');
  });
});
