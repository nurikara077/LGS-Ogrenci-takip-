"""Offline build. Never opens a database connection."""
from pathlib import Path
import re
import argparse
base=Path(__file__).resolve().parent
def read(name):
    return (base/name).read_text().strip()
def parts():
    level=read('../education-phase2/foundation.sql')
    if level.count('BEGIN;')!=1 or not level.endswith('COMMIT;'):
        raise ValueError('Review transaction boundaries')
    level=level.replace('BEGIN;', '', 1).removesuffix('COMMIT;')
    phase='\n'.join(read('../lgs-phase1/'+name+'.sql') for name in
                    ['00_check','01_sessions','02_plans','03_exam_scope','04_pages','05_verify'])
    targets=sorted(re.findall(r'ALTER TABLE public\.(\w+) ADD education_level ',phase+level))
    if len(set(targets))!=29 or len(targets)!=29:
        raise ValueError('Unexpected scope')
    tables=sorted(targets+['users','organizations'])
    exam=read('../../docs/staging-migrations/teacher_portal_exam_results.sql')
    exam=exam[:exam.index('CREATE OR REPLACE FUNCTION education_private.admin_yks_authorized')]
    if exam.count('CREATE TABLE')!=2 or exam.count('FUNCTION ')!=1:
        raise ValueError('Unexpected YKS dependencies')
    exam=exam.replace('IF NOT EXISTS ','').replace(',lgs_education_runtime','').replace('CREATE OR REPLACE FUNCTION','CREATE FUNCTION')
    yield """BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='120s';
SET LOCAL search_path=pg_catalog,public;
SET LOCAL row_security=off;
SET LOCAL timezone='UTC';
SET LOCAL datestyle='ISO, YMD';
DO $gate$
BEGIN
 IF current_setting('lgs.middle_only',true) IS DISTINCT FROM 'confirmed'
 OR to_regnamespace('education_private') IS NOT NULL
 OR to_regtype('public.education_level') IS NOT NULL
 OR to_regclass('public.auth_sessions') IS NOT NULL
 THEN RAISE EXCEPTION 'REVIEW_TARGET_AND_SCOPE'; END IF;
END $gate$;"""
    yield 'LOCK TABLE '+', '.join('public.'+t for t in tables)+' IN SHARE ROW EXCLUSIVE MODE;'
    yield "CREATE TEMP TABLE release_scope(name text PRIMARY KEY, scoped boolean) ON COMMIT DROP;\nINSERT INTO release_scope VALUES "+', '.join(f"('{t}',{str(t in targets).lower()})" for t in tables)+';'
    yield read('before.sql')
    yield phase
    yield level
    yield """CREATE SCHEMA education_private;
REVOKE ALL ON SCHEMA education_private FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.students ADD CONSTRAINT release_student_scope UNIQUE(organization_id,education_level,id);
ALTER TABLE public.teachers ADD CONSTRAINT release_teacher_scope UNIQUE(organization_id,education_level,id);
CREATE UNIQUE INDEX students_active_level_user_unique_idx ON public.students(organization_id,education_level,user_id) WHERE is_active;
CREATE UNIQUE INDEX teachers_active_level_user_unique_idx ON public.teachers(organization_id,education_level,user_id) WHERE is_active;"""
    yield exam
    yield 'REVOKE ALL ON FUNCTION education_private.yks_section_limit(text,text) FROM PUBLIC,anon,authenticated,service_role;'
    yield read('after.sql')
def build(apply=False,with_portal=False):
    body='\n\n'.join(parts())
    if re.findall(r'(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK|END TRANSACTION);',body)!=['BEGIN;']:
        raise ValueError('Unexpected transaction control')
    if with_portal:
        from portal import portal
        extension='\n'.join(portal())
        if re.search(r'(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK|END TRANSACTION);',extension):
            raise ValueError('Unexpected portal transaction control')
        verify,sep,_=read('after.sql').partition(' IF EXISTS (SELECT FROM public.user_education_level_access)')
        if not sep or '   IF item.scoped THEN' not in verify:
            raise ValueError('Review verification block')
        verify=verify.replace('   IF item.scoped THEN',"""   IF item.name IN ('resources','tasks') THEN extras:=array_append(extras,'deleted_at'); END IF;
   IF item.name='notifications' THEN extras:=extras||ARRAY['related_student_id','related_task_id']; END IF;
   IF item.scoped THEN""")
        body+='\n'+extension+'\n'+verify+'END $after$;\n'
    if apply:
        body=body.replace('BEGIN;',"""BEGIN;
DO $approval$ BEGIN
 IF current_setting('lgs.release_approved',true) IS DISTINCT FROM 'confirmed'
 OR current_setting('lgs.restore_verified',true) IS DISTINCT FROM 'confirmed'
 THEN RAISE EXCEPTION 'RELEASE_NOT_APPROVED'; END IF;
END $approval$;""",1)
    return body+('\nNOTIFY pgrst, \'reload schema\';\nCOMMIT;\n' if apply else '\nROLLBACK;\n')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--apply-script',action='store_true')
    parser.add_argument('--with-portal',action='store_true')
    args=parser.parse_args()
    print(build(args.apply_script,args.with_portal),end='')
