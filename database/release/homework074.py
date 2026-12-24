"""Build the 074 upgrade or reversal offline, without changing migration history."""
import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
SOURCES = {
    'up': (ROOT / 'supabase/migrations/20261223081055_teacher_direct_prior_work.sql', 2),
    'down': (ROOT / 'docs/staging-migrations/rollback-074.sql', 1),
}
CALL = 'public.test_homework_teacher_scope(o,a,t.teacher_id,t.student_id,t.subject_id)'
SCHEMAS = ('public', 'education_private')

# Do not let CREATE OR REPLACE silently create a new function with default grants.
PREFLIGHT = """
DO $check074$
DECLARE
  scope_name text := 'test_homework_teacher_scope(text,text,text,text,text)';
  helper regprocedure := to_regprocedure('@schema@.' || scope_name);
  current_body text;
BEGIN
  IF helper IS NULL OR to_regprocedure('@other@.' || scope_name) IS NOT NULL
     OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=helper AND prokind='f'
                    AND prorettype='boolean'::regtype AND NOT proretset) THEN
    RAISE EXCEPTION '074: missing, ambiguous or incompatible teacher scope';
  END IF;
  SELECT prosrc INTO current_body FROM pg_proc WHERE oid =
    to_regprocedure('education_private.portal_homework_can_approve(text,text,public.education_level,public.tasks)');
  IF current_body IS NULL OR strpos(current_body,'@schema@.test_homework_teacher_scope(')=0
     OR strpos(current_body,'@other@.test_homework_teacher_scope(')>0
     OR to_regprocedure('education_private.teacher_homework_approval(text,text,public.education_level,text,text,boolean)') IS NULL
     OR to_regprocedure('education_private.teacher_homework_create(text,text,public.education_level,jsonb)') IS NULL THEN
    RAISE EXCEPTION '074: unexpected portal definitions';
  END IF;
END $check074$;
"""


def build(direction, schema, apply=False):
    if schema not in SCHEMAS:
        raise ValueError('Unknown teacher scope schema')
    path, expected = SOURCES[direction]
    sql = path.read_text(encoding='utf-8')
    if sql.count(CALL) != expected or sql.count('test_homework_teacher_scope') != expected:
        raise ValueError('Review 074 scope calls')
    if re.search(r'(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK|END TRANSACTION);', sql):
        raise ValueError('Unexpected transaction control')
    other = next(name for name in SCHEMAS if name != schema)
    guard = PREFLIGHT.replace('@schema@', schema).replace('@other@', other)
    body = sql.replace(CALL, schema + CALL[len('public'):])
    end = 'COMMIT;' if apply else 'ROLLBACK;'
    return f'BEGIN;\nSET LOCAL search_path = pg_catalog;\n{guard}\n{body}\n{end}\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('direction', choices=SOURCES)
    parser.add_argument('--schema', choices=SCHEMAS, required=True)
    parser.add_argument('--apply-script', action='store_true',
                        help='Emit COMMIT instead of the default ROLLBACK')
    args = parser.parse_args()
    print(build(args.direction, args.schema, args.apply_script), end='')
