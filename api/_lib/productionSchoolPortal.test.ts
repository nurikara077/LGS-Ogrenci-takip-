import {expect,it} from 'vitest';
import {productionSchoolPortalEnabled} from './supabase.js';

it('requires both production identities and the independent opt-in',()=>{
 const ref='hvejtiqncpupcmuudfgj';
 const env={VERCEL:'1',VERCEL_ENV:'production',VERCEL_TARGET_ENV:'production',
   VERCEL_PROJECT_ID:'prj_example',SCHOOL_PORTAL_PRODUCTION_PROJECT_ID:'prj_example',
   SUPABASE_URL:'https://'+ref+'.supabase.co',EXPECTED_SUPABASE_PROJECT_REF:ref,
   SUPABASE_SERVICE_ROLE_KEY:'unit-test',SCHOOL_PORTAL_PRODUCTION:'1'};
 expect(productionSchoolPortalEnabled(env)).toBe(true);
 expect(productionSchoolPortalEnabled({...env,SCHOOL_PORTAL_PRODUCTION:'',TEACHER_SCHOOL_PORTAL_PREVIEW:'1'})).toBe(false);
 for(const change of [{VERCEL_ENV:'preview'},{VERCEL_PROJECT_ID:'other'},{SUPABASE_URL:'https://example.com'},
   {EXPECTED_SUPABASE_PROJECT_REF:'other'},{SUPABASE_SERVICE_ROLE_KEY:''}]){
   expect(()=>productionSchoolPortalEnabled({...env,...change})).toThrow();
 }
});
