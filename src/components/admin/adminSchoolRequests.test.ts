import {beforeEach,expect,it,vi} from 'vitest';
import {runAdminSchoolPreview} from '../../../api/_lib/adminSchoolPreview';
const db=vi.hoisted(()=>({rpc:vi.fn(),from:vi.fn()}));
vi.mock('../../../api/_lib/supabase.js',()=>({getSupabaseServerClient:()=>db}));
vi.mock('../../../api/_lib/supabaseActor.js',()=>({
 requireSupabaseActor:async()=>({id:'admin',role:'ADMIN',organizationId:'school'}),
 SupabaseActorAuthenticationError:Error,
}));
beforeEach(()=>{
 db.rpc.mockReset().mockResolvedValue({data:{allowedLevels:['MIDDLE_SCHOOL']},error:null});
 db.from.mockReset();
});
it('rejects a nonassigned level before performing any task query',async()=>{
 await expect(runAdminSchoolPreview('test','HIGH_SCHOOL','admin-school-task-ids',undefined)).rejects.toMatchObject({status:403});
 expect(db.from).not.toHaveBeenCalled();
});
it('only requests task ids in the active school and advances across full pages',async()=>{
 const query={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),
  limit:vi.fn().mockReturnThis(),gt:vi.fn().mockReturnThis(),error:null,data:Array.from({length:500},(_,i)=>({id:String(1000+i)}))};
 db.from.mockReturnValueOnce(query).mockReturnValueOnce({...query,data:[{id:'1500'}]});
 const result=await runAdminSchoolPreview('test','MIDDLE_SCHOOL','admin-school-task-ids',undefined);
 expect(db.rpc).toHaveBeenCalledWith('education_admin_school_access',{o:'school',a:'admin'});
 expect(query.eq.mock.calls).toEqual(Array(2).fill([['organization_id','school'],['education_level','MIDDLE_SCHOOL'],['is_deleted',false]]).flat());
 expect(query.gt).toHaveBeenCalledWith('id','1499');
 expect(result).toEqual({educationLevel:'MIDDLE_SCHOOL',passiveStudents:[],ids:Array.from({length:501},(_,i)=>String(1000+i))});
});
it('forwards validated new student fields to the student RPC without a plaintext password',async()=>{
 vi.stubEnv('AUTH_SESSION_SECRET','unit-test-only');
 try{
  const requestId='017e8560-1385-43d3-b357-ed7481dc0544',operation='CREATE_STUDENT',educationLevel='MIDDLE_SCHOOL';
  const data={requestId,operation,educationLevel,entityId:'created',changed:true,replayed:false};
  db.rpc.mockResolvedValueOnce({data,error:null});
  const result=await runAdminSchoolPreview('test',educationLevel,'admin-school-mutate',{
   requestId,operation,name:'Test Öğrenci',email:'TEST@invalid.example',temporaryPassword:'SyntheticSample42!',
   classId:'class',studentNumber:'123',phone:null,parentPhone:null,notes:null});
  expect(result).toEqual(data);
  const [name,args]=db.rpc.mock.calls[0];
  expect(name).toBe('education_admin_school_student_mutate');
  expect(args).toMatchObject({o:'school',a:'admin',l:educationLevel,p:{classId:'class',studentNumber:'123',email:'test@invalid.example'}});
  expect(args.p).not.toHaveProperty('temporaryPassword');
  expect(args.p.passwordHash).toMatch(/^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
 }finally{vi.unstubAllEnvs();}
});

it('limits inactive names to students on authorized tasks and returns no account data',async()=>{
 const page=(data:unknown[])=>({data,error:null,select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),
  order:vi.fn().mockReturnThis(),limit:vi.fn().mockReturnThis(),in:vi.fn().mockReturnThis()});
 const tasks=page([{id:'a',student_id:'s'},{id:'b',student_id:'s'},{id:'c',student_id:'active'},{id:'d',student_id:'disabled'}]);
 const students=page([{id:'s',user_id:'u',is_active:false},{id:'unrelated',user_id:'other',is_active:false},
  {id:'active',user_id:'a',is_active:true},{id:'disabled',user_id:'d',is_active:true}]);
 const users=page([{id:'u',display_name:'Örnek Öğrenci',email:'private@example.invalid',is_active:true},
  {id:'a',display_name:'Aktif',is_active:true},{id:'d',display_name:'Pasif Hesap',is_active:false}]);
 db.from.mockReturnValueOnce(tasks).mockReturnValueOnce(students).mockReturnValueOnce(users);
 const result=await runAdminSchoolPreview('test','MIDDLE_SCHOOL','admin-school-task-ids',undefined);
 expect(db.from.mock.calls).toEqual([['tasks'],['students'],['users']]);
 expect(students.eq.mock.calls).toEqual([['organization_id','school'],['education_level','MIDDLE_SCHOOL']]);
 expect(students.in).toHaveBeenCalledWith('id',['s','active','disabled']);
 expect(users.in).toHaveBeenCalledWith('id',['u','a','d']);
 expect(users.eq.mock.calls).toEqual([['organization_id','school'],['role','STUDENT']]);
 expect(result).toEqual({educationLevel:'MIDDLE_SCHOOL',ids:['a','b','c','d'],passiveStudents:[{studentId:'s',name:'Örnek Öğrenci'},{studentId:'disabled',name:'Pasif Hesap'}]});
});
