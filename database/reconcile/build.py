"""Print an isolated, rollback-only SQL rehearsal. Never connects to a database."""
from pathlib import Path
import re

here = Path(__file__).resolve().parent
root = here.parents[1]
archive = root / 'docs/schema-recovery'
source = (archive / 'production/functions-public.sql').read_text()
names = ['exam_result_content_fingerprint'] + [
    'limit_8a_homework_' + op for op in ('create', 'approval', 'submit', 'details', 'closed_topics')
]

def function(name):
    matches = re.findall(r'(?ms)^CREATE OR REPLACE FUNCTION public\.' + name +
                         r'\(.*?^\$function\$\s*;', source)
    if len(matches) != 1 or 'SECURITY DEFINER' in matches[0].upper():
        raise ValueError(name)
    return matches[0].replace('CREATE OR REPLACE', 'CREATE', 1)

def build():
    yield "BEGIN; SET LOCAL lgs.rehearsal = 'isolated';"
    yield "SET LOCAL search_path=public,extensions,pg_catalog;"
    yield (here / 'preflight.sql').read_text()
    yield function(names[0])
    yield 'REVOKE ALL ON FUNCTION public.exam_result_content_fingerprint(jsonb) FROM PUBLIC,anon,authenticated;'
    yield (here / 'common.sql').read_text()
    for name in names[1:]:
        yield function(name)
        yield f'REVOKE ALL ON FUNCTION public.{name} FROM PUBLIC,anon,authenticated;'
        yield f'GRANT EXECUTE ON FUNCTION public.{name} TO service_role;'
    yield 'ROLLBACK;'

if __name__ == '__main__':
    print('\n'.join(build()))
