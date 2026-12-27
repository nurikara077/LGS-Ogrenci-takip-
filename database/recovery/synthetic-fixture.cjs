'use strict';
const digest=(data,algorithm='sha256')=>require('node:crypto').createHash(algorithm).update(data).digest('hex');
function fixture(kinds=['PDF','PDF','EXCEL']) {
  const bucket='exam-result-pdfs',storage={bucket,files:[]},inventory={version:1,files:[],imports:[]};
  const doc={};
  for(const t of ['storage.objects','public.exam_result_imports','public.exam_result_import_rows',
    'public.student_exam_results','public.users','public.students']) doc[t]={rows:[]};
  doc['public.users'].rows.push({organization_id:'org',id:'actor'});
  kinds.forEach((kind,i)=>{
    const id='00000000-0000-4000-8000-'+String(i).padStart(12,'0');
    const high=i===1,education_level=high?'HIGH_SCHOOL':'MIDDLE_SCHOOL';
    const path=(high?'high-school/'+digest('org:actor','md5')+'/':'')+id+'.pdf';
    const scope={organization_id:'org',education_level};
    doc['public.exam_result_imports'].rows.push({...scope,id,created_by:'actor',pdf_path:path});
    const student_id='s'+i,row={...scope,student_id,import_id:id};
    doc['public.students'].rows.push({...scope,id:student_id});
    doc['public.exam_result_import_rows'].rows.push({...row,status:'AUTO_RECORDED'});
    doc['public.student_exam_results'].rows.push({...row});
    inventory.imports.push({id,kind});
    if(kind==='EXCEL') return;
    const data=Buffer.from('%PDF-1.7\n%fixture '+i+'\n%%EOF');
    doc['storage.objects'].rows.push({bucket_id:bucket,name:path,metadata:{size:data.length,eTag:digest(data,'md5')}});
    storage.files.push({path,content:data.toString('base64'),sha:digest(data)});
    inventory.files.push({bucket,path,size:data.length,sha256:digest(data)});
  });
  return {doc,storage,inventory};
}
module.exports={fixture,digest};
