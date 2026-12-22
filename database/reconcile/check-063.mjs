import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

import {install, preflight, rollback} from './guard-063.mjs';

// Only a disposable, in-memory PGlite restore. No URL or remote client.
export async function rehearse(db, verify) {
  assert.ok(db.dataDir === 'memory://', 'Expected memory database');
  const compatible = async () => (await db.query(preflight)).rows[0].compatible;
  const apply = sql => db.transaction(tx => tx.exec(sql));
  const expectError = async (fn, test) => {
    try { await fn(); } catch (e) {
      if (test(e)) return;
      throw e;
    }
    assert.fail('Expected rejection');
  };
  const blocked = e => e.message.includes('063 incompatible');
  assert.equal(await compatible(), true);
  for (const change of [
    'DROP INDEX public.exam_result_imports_org_content_fingerprint_unique',
    'ALTER TABLE public.exam_result_imports ALTER COLUMN content_fingerprint DROP NOT NULL',
    'ALTER TABLE education_private.yks_import_receipts ADD COLUMN batch_digest bytea',
  ]) {
    await expectError(() => apply(change+';'+install), blocked);
  }
  await apply(install);
  await expectError(() => apply(install), blocked);
  await verify('installed');
  await apply(rollback);
  assert.equal(await compatible(), true);
  await verify('reversed');
  console.log('PASS schema checks, repeat install and reversal');

  // Only synthetic identities below. Each successful upload commits separately.
  const org='test-'+randomUUID(), admin=randomUUID(), user=randomUUID(), student=randomUUID();
  await db.transaction(async tx => {
    await tx.query("INSERT INTO public.organizations(id,name) VALUES ($1,'Sample')",[org]);
    await tx.query(`INSERT INTO public.users(id,organization_id,role,display_name,is_active)
      VALUES ($1,$3,'ADMIN','Demo',true),($2,$3,'STUDENT','Synthetic',true)`,[admin,user,org]);
    await tx.query(`INSERT INTO public.students(id,organization_id,user_id,education_level)
      VALUES ($1,$2,$3,'HIGH_SCHOOL')`,[student,org,user]);
    await tx.query(`INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
      VALUES ($1,$2,'HIGH_SCHOOL'),($1,$3,'HIGH_SCHOOL'),($1,$3,'MIDDLE_SCHOOL')`,[org,user,admin]);
  });
  const common = (correct, once=false) => db.transaction(tx => {
    const id=randomUUID();
    const row={student_label:'Sample',student_number:'001',
      subject_scores:[{subject_id:'MAT',correct,incorrect:1,question_count:20}]};
    const args=[id,org,'Title '+id,id+'.pdf',id.replaceAll('-','').repeat(2),admin,JSON.stringify([row])];
    if (once) return tx.query(`SELECT public.create_exam_result_import_once(
      $5,now()+interval '10 minutes',$1,$2,$3,current_date,$4,$5,$6,$7::jsonb)`,args);
    return tx.query('SELECT public.create_exam_result_import($1,$2,$3,current_date,$4,$5,$6,$7::jsonb)',args);
  });
  const yks = (correct, requestId=randomUUID(), examType='YDT', reverse=false) => db.transaction(tx =>
    tx.query('SELECT public.education_admin_yks_create($1,$2,$3::jsonb)',[org,admin,JSON.stringify({
      requestId,examType,title:'Title '+requestId,examDate:'2026-12-01',
      rows:[{studentId:student,expectedName:'Synthetic',expectedNumber:null,
        scores:examType==='YDT' ? [{section:'LANGUAGE',correct,incorrect:1}] :
          (examType==='TYT' ? ['TURKISH','SOCIAL','MATH','SCIENCE'] :
            ['LITERATURE_SOCIAL1','SOCIAL2','MATH','SCIENCE']).map(section=>({section,correct,incorrect:1})).sort((a,b)=>
            reverse ? b.section.localeCompare(a.section) : a.section.localeCompare(b.section))}],
    })]));
  const counts = async () => (await db.query(`SELECT
    (SELECT count(*)::int FROM public.exam_result_imports WHERE organization_id=$1) imports,
    (SELECT count(*)::int FROM public.exam_result_import_rows WHERE organization_id=$1) items,
    (SELECT count(*)::int FROM education_private.yks_exam_results WHERE organization_id=$1) results,
    count(*)::int receipts, count(batch_digest)::int sealed
    FROM education_private.yks_import_receipts WHERE organization_id=$1`,[org])).rows[0];
  await common(7);
  await yks(60);
  const old = await db.query('SELECT to_jsonb(r) AS row FROM education_private.yks_import_receipts r WHERE organization_id=$1',[org]);
  await apply(install);
  const retained = await db.query("SELECT to_jsonb(r)-'batch_digest' AS row FROM education_private.yks_import_receipts r WHERE organization_id=$1",[org]);
  assert.deepEqual(retained.rows,old.rows);
  const baseline=await counts();
  assert.deepEqual(baseline,{imports:1,items:1,results:1,receipts:1,sealed:0});
  const duplicate = e => e.code==='23505';
  await expectError(()=>common(7,true),e=>duplicate(e) && e.constraint==='exam_result_imports_org_content_fingerprint_unique');
  await expectError(()=>yks(60),e=>duplicate(e) && e.message.includes('historical'));
  assert.deepEqual(await counts(),baseline);
  await common(8,true);
  await expectError(()=>common(8),duplicate);
  const request=randomUUID();
  await yks(61,request);
  await yks(61,request);
  await expectError(()=>yks(61),e=>duplicate(e) && e.constraint==='yks_batch_once');
  await expectError(()=>apply(rollback),e=>e.message.includes('preserve new digests'));
  assert.deepEqual(await counts(),{imports:2,items:2,results:2,receipts:2,sealed:1});
  for (const exam of ['TYT','AYT']) {
    await yks(10,randomUUID(),exam);
    await expectError(()=>yks(10,randomUUID(),exam,true),e=>duplicate(e) && e.constraint==='yks_batch_once');
    await yks(11,randomUUID(),exam);
  }
  assert.deepEqual(await counts(),{imports:2,items:2,results:6,receipts:6,sealed:5});
  const invalid=await db.query(`SELECT count(*)::int n FROM education_private.yks_import_receipts
    WHERE organization_id=$1 AND batch_digest IS NOT NULL AND
    batch_digest IS DISTINCT FROM education_private.yks_batch_digest(organization_id,request_key)`,[org]);
  assert.equal(invalid.rows[0].n,0);
  console.log('PASS TYT, AYT, YDT, reordered sections and five receipt digests');
  console.log('PASS common writer, historical and new YKS, replay, changed results, rollback guard');
}
