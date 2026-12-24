// Shared bootstrap for disposable SQL tests. Only repository DDL and synthetic users.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');

export async function preparePortal(run) {
 const fixture=read('../lgs-phase1/tests/fixture.sql');
 const tables=read('../../docs/schema-recovery/production/tables.sql').split('\n').filter(l=>l.startsWith('CREATE TABLE')).join('\n');
 await run(`CREATE SCHEMA extensions;
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 ${tables}
 ${read('portal-fixture.sql')}
 ALTER TABLE public.students ADD CONSTRAINT students_user_id_key UNIQUE(user_id);
 ALTER TABLE public.teachers ADD CONSTRAINT teachers_user_id_key UNIQUE(user_id);
 ALTER TABLE public.users ADD PRIMARY KEY(id);
 ALTER TABLE public.organizations ADD PRIMARY KEY(id);
 ALTER TABLE public.teachers ADD PRIMARY KEY(id);
 ALTER TABLE public.students ADD PRIMARY KEY(id);
 ALTER TABLE public.tasks ADD PRIMARY KEY(id);
 ${fixture.slice(fixture.indexOf('CREATE FUNCTION stamp'),fixture.indexOf('CREATE TABLE tasks'))}
 SET lgs.middle_only='confirmed'; SET lgs.restore_verified='confirmed'; SET lgs.release_approved='confirmed'; SET lgs.portal_approved='confirmed';`);
 const initial=read('release.sql');
 for(const t of initial.match(/LOCK TABLE (.+) IN SHARE/)[1].split(', '))await run('alter table '+t+' enable row level security');

 const portal=execFileSync('python3',['-B','build.py','--with-portal','--apply-script'],{encoding:'utf8'});
 await run(`INSERT INTO public.organizations(id,name) VALUES('org','Demo');
 INSERT INTO public.users(id,organization_id,role,is_active) VALUES('admin','org','ADMIN',true),('s','org','STUDENT',true),('t','org','TEACHER',true);
 SET lgs.unassigned_reviewed='confirmed'; SET lgs.portal_org='org';SET lgs.portal_admin='admin';
 INSERT INTO students(id,organization_id,user_id) VALUES('p','org','s');`);
 return portal;
}
