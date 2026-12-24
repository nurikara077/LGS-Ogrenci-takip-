"""Compose an opt-in companion transaction from pinned repository sources."""
from pathlib import Path
import re
base=Path(__file__).resolve().parent
docs=base.parents[1]/'docs'
def read(path):
    return (base/path).read_text()
def archive(schema,name):
    source=(docs/'schema-recovery/staging'/('functions-'+schema+'.sql')).read_text()
    match=re.search(r'(?ms)^CREATE OR REPLACE FUNCTION '+schema+r'\.'+name+r'\(.*?^\$function\$\s*;',source)
    if not match:
        raise ValueError(name)
    return match.group()
def adapt_audit(match):
    """Adapt only the known portal INSERT shape, including superseded definitions."""
    statement=match.group()
    if "'actorName'" in statement and "'actorRole'" in statement:
        return statement
    if not re.fullmatch(
        r"INSERT INTO public\.audit_logs\(organization_id,user_id,action,entity_type,entity_id,payload\)"
        r"\s+VALUES\(o,a,[^;]+,\s*jsonb_build_object\([^;]+\)\);",statement):
        raise ValueError('Review portal audit INSERT before generating a release')
    # Merge on the right so client-supplied fields can never override the snapshot.
    return statement[:-2]+' || education_private.portal_audit_actor(o,a));'

def portal():
    yield read('portal-start.sql')
    yield read('portal-audit.sql')
    for name in ['request_claim','assessment_write_level']:
        yield archive('education_private',name)
    for name in ['actor_role','teacher_scope','request','catalog_snapshot','catalog_visible','closed_topics','details','create','submit','approval','manage']:
        fn=archive('public','test_homework_'+name)
        if 'SECURITY DEFINER' in fn.upper():
            raise ValueError(name)
        yield fn.replace('public.test_homework_', 'education_private.test_homework_')
    grants=[]
    for filename in read('portal-order.txt').splitlines():
        sql=(docs/'staging-migrations'/filename).read_text()
        if filename=='teacher_assignment_effective_access.sql':
            sql=sql[:sql.index('CREATE OR REPLACE FUNCTION education_private.list_access_accounts')]
            pos=sql.index('CREATE OR REPLACE FUNCTION education_private.assessment_teacher_has_level')
            sql=sql[:pos]+archive('education_private','is_education_admin')+'\n'+sql[pos:]
        if filename=='teacher_portal_exam_results.sql':
            sql=sql[sql.index('CREATE OR REPLACE FUNCTION education_private.admin_yks_authorized'):]
        if filename=='student_school_portal_permissions.sql':
            sql=sql.replace('x.is_active)=1','x.is_active AND x.education_level=l)=1').replace('g.revoked_at IS NULL)=1','g.revoked_at IS NULL AND g.education_level=l)=1')
        sql=re.sub(r'INSERT\s+INTO\s+public\.audit_logs\b[^;]*;',adapt_audit,sql,flags=re.I)
        # A grant can wrap before TO. Keep the match inside a single statement
        # and replay only grants whose sole recipient is service_role.
        grants.extend(re.findall(
            r'(?im)^GRANT EXECUTE ON FUNCTION [^;]+?\s+TO\s+service_role\s*;', sql))
        yield '-- '+filename+'\n'+sql.replace('public.test_homework_teacher_scope(', 'education_private.test_homework_teacher_scope(')
        if filename=='teacher_assignment_effective_access.sql':
            yield archive('education_private','set_catalog_scope')
            yield read('portal-runtime.sql')
    yield 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA education_private FROM service_role;'
    yield '\n'.join(grants)
    yield read('portal-end.sql')
    yield read('../../supabase/migrations/20261224182526_enable_private_portal_rls.sql')
