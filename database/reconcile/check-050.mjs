// Synthetic catalog fixtures only. No connection string, external database or application records.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const sql=readFileSync('permissions-050.sql','utf8');
async function audit(){
 await db.exec('BEGIN READ ONLY');
 try{return (await db.query(sql)).rows}finally{await db.exec('ROLLBACK')}
}
try {
 const empty=await audit();
 assert.ok(empty.some(r=>r.subject==='roles'&&r.detail==='0'));
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE ROLE inherited; GRANT inherited TO anon;
 CREATE TABLE example (id int); ALTER TABLE example ENABLE ROW LEVEL SECURITY;
 GRANT TRUNCATE ON example TO inherited;
 GRANT TRIGGER ON example TO authenticated;
 GRANT REFERENCES(id) ON example TO authenticated;
 CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='pg_catalog' AS $$ BEGIN RETURN; END $$;
 CREATE EVENT TRIGGER ensure_rls ON ddl_command_end EXECUTE FUNCTION public.rls_auto_enable();`);
 const r=await audit();
 for(const detail of ['anon TRUNCATE','authenticated TRIGGER','authenticated REFERENCES'])assert.ok(r.some(x=>x.check_name==='client_table'&&x.detail===detail));
 assert.equal(r.filter(x=>x.check_name==='client_execute').length,2);
 assert.ok(r.some(x=>x.check_name==='public_rls_auto_execute'));
 assert.ok(r.some(x=>x.check_name==='rls_auto_enable'&&x.detail==='linked'));
 await db.exec('REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC');
 const after=await audit();
 assert.ok(!after.some(x=>['public_rls_auto_execute','client_execute'].includes(x.check_name)));
 assert.ok(after.some(x=>x.check_name==='rls_auto_enable'&&x.detail==='linked'));
 console.log('OK missing roles, inherited and column grants, event trigger remains linked after synthetic public ACL change');
} catch(e){console.log(e.message);process.exitCode=1} finally{await db.close()}
