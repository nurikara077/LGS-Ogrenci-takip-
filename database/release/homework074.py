"""Build the 074 upgrade or reversal offline, without changing migration history."""
import argparse
from hashlib import sha256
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
PREFLIGHT = r"""
DO $check074$
DECLARE
  scope_name text := 'test_homework_teacher_scope(text,text,text,text,text)';
  helper regprocedure := to_regprocedure('@schema@.' || scope_name);
  alternate regprocedure := to_regprocedure('@other@.' || scope_name);
  current_body text;
BEGIN
  IF helper IS NULL
     OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=helper AND prokind='f'
                    AND prorettype='boolean'::regtype AND NOT proretset) THEN
    RAISE EXCEPTION '074: missing, ambiguous or incompatible teacher scope';
  END IF;
  -- Different grants on the two helpers are intentional. Never change either ACL.
  IF alternate IS NOT NULL THEN
    IF (SELECT count(*) FROM pg_proc p JOIN pg_language l ON l.oid=p.prolang
        WHERE p.oid IN (helper,alternate) AND p.prokind='f' AND l.lanname='sql'
          AND p.prorettype='boolean'::regtype AND NOT p.proretset
          AND p.proargnames=ARRAY['org','actor','teacher','student','subject']
          AND p.provolatile='s' AND NOT p.prosecdef AND NOT p.proisstrict
          AND p.proconfig=ARRAY['search_path=""']
          AND p.proowner=(SELECT proowner FROM pg_proc WHERE oid=helper)
          AND encode(sha256(convert_to(btrim(p.prosrc,E' \n\r\t'),'UTF8')),'hex')='@scope_hash@') <> 2 THEN
      RAISE EXCEPTION '074: missing, ambiguous or incompatible teacher scope';
    END IF;
  END IF;
  IF alternate IS NOT NULL OR @strict@ THEN
    -- Pin all three bodies before patching or reversing a deployed revision.
    IF EXISTS (
      SELECT FROM (VALUES @expected@) AS expected(sig,digest,original)
      LEFT JOIN pg_proc p ON p.oid=to_regprocedure('education_private.' || expected.sig)
      WHERE p.oid IS NULL OR NOT p.prosecdef
         OR encode(sha256(convert_to(btrim(p.prosrc,E' \n\r\t'),'UTF8')),'hex')
            NOT IN (expected.digest,expected.original)
    ) THEN
      RAISE EXCEPTION '074: unexpected portal definitions';
    END IF;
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


PORTAL_SIGNATURES = (
    'portal_homework_can_approve(text,text,public.education_level,public.tasks)',
    'teacher_homework_approval(text,text,public.education_level,text,text,boolean)',
    'teacher_homework_create(text,text,public.education_level,jsonb)',
)


def digest(body):
    return sha256(body.strip(' \n\r\t').encode('utf-8')).hexdigest()


# The write lock conflicts with the rollback lock and stays until transaction end.
# The separate SELECT in these VOLATILE routines must see a fresh catalog snapshot.
WRITER = """  -- 101: locked writer
  LOCK TABLE public.tasks IN ROW EXCLUSIVE MODE;
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed'
     OR NOT EXISTS (
       SELECT FROM pg_catalog.pg_proc p
       WHERE p.oid=pg_catalog.to_regprocedure('education_private.@signature@')
         AND pg_catalog.strpos(p.prosrc,'-- 101: locked writer')>0
     ) THEN
    RAISE EXCEPTION 'Homework version changed' USING ERRCODE='PT409';
  END IF;
"""


def protected_up(sql):
    for sig, anchor in zip(PORTAL_SIGNATURES[1:], (
        "  IF p_level IS NULL OR NOT (p_level=ANY(education_private.teacher_assignment_levels",
        "  IF p_input->'priorWork'='true'::jsonb THEN\n",
    )):
        if sql.count(anchor) != 1:
            raise ValueError('Review 074 writer entry')
        guard = WRITER.replace('@signature@', sig)
        if 'priorWork' in anchor:
            sql = sql.replace(anchor, anchor + guard)
        else:
            sql = sql.replace(anchor, guard + anchor)
    return sql


def dual_checks(direction, schema):
    # Read the archived definition without executing any archive SQL.
    archive = (ROOT / 'docs/schema-recovery/staging/functions-public.sql').read_text(encoding='utf-8')
    helper = archive.split('CREATE OR REPLACE FUNCTION public.test_homework_teacher_scope(')
    if len(helper) != 2:
        raise ValueError('Review archived scope')
    scope_hash = digest(helper[1].split('$function$')[1])
    previous = SOURCES['down' if direction == 'up' else 'up'][0].read_text(encoding='utf-8')
    previous = previous.replace(CALL, schema + CALL[len('public'):])
    if direction == 'down':
        previous = protected_up(previous)
    parts = previous.split('$function$')
    if len(parts) != 7:
        raise ValueError('Review 074 reference bodies')
    rows = []
    for index, sig in enumerate(PORTAL_SIGNATURES):
        name = sig.split('(')[0]
        if f'CREATE OR REPLACE FUNCTION education_private.{name}(' not in parts[index * 2]:
            raise ValueError('Review 074 reference order')
        body = parts[index * 2 + 1]
        original = body
        if direction == 'up' and index == 2:
            # Both the original pre-074 baseline and the safe legacy reversal are valid.
            start = body.index('  -- 101: never reinterpret')
            original = body[:start] + body[body.index('  IF task_id IS NULL OR kind IS NULL',start):]
        rows.append(f"('{sig}','{digest(body)}','{digest(original)}')")
    return scope_hash, ',\n        '.join(rows)


def build(direction, schema, apply=False):
    if schema not in SCHEMAS:
        raise ValueError('Unknown teacher scope schema')
    path, expected = SOURCES['up' if direction == 'protect' else direction]
    sql = path.read_text(encoding='utf-8')
    if sql.count(CALL) != expected or sql.count('test_homework_teacher_scope') != expected:
        raise ValueError('Review 074 scope calls')
    if re.search(r'(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK|END TRANSACTION);', sql):
        raise ValueError('Unexpected transaction control')
    if direction == 'down' and not (
        sql.index('DO $rollback074$') < sql.index("ERRCODE='P7099'") < sql.index('CREATE OR REPLACE')
        and sql.rstrip().endswith('END $rollback074$;')
    ):
        raise ValueError('Missing 074 decision guard')
    other = next(name for name in SCHEMAS if name != schema)
    guard = PREFLIGHT.replace('@schema@', schema).replace('@other@', other)
    scope_hash, expected_rows = dual_checks(direction, schema)
    guard = guard.replace('@scope_hash@', scope_hash).replace('@expected@', expected_rows)
    guard = guard.replace('@strict@', 'true' if direction != 'up' else 'false')
    body = sql.replace(CALL, schema + CALL[len('public'):])
    if direction in ('up', 'protect'):
        body = protected_up(body)
        if direction == 'protect':
            # Only replace the two verified existing writers. Drain pre-101 calls first.
            body = body[body.index('CREATE OR REPLACE FUNCTION education_private.teacher_homework_approval('):]
    end = 'COMMIT;' if apply else 'ROLLBACK;'
    return f'BEGIN;\nSET LOCAL search_path = pg_catalog;\n{guard}\n{body}\n{end}\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('direction', choices=(*SOURCES, 'protect'))
    parser.add_argument('--schema', choices=SCHEMAS, required=True)
    parser.add_argument('--apply-script', action='store_true',
                        help='Emit COMMIT instead of the default ROLLBACK')
    args = parser.parse_args()
    print(build(args.direction, args.schema, args.apply_script), end='')
