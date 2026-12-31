import {recordedDuration} from '../../utils/durationDisplay';
import {WeeklyQuestions} from '../common/WeeklyQuestions';
import {studentWeeklyQuestions} from '../../utils/weeklyQuestions';
import {StudentStudyFilters} from './StudentStudyFilters';
import {StudentSubjectBreakdown} from './StudentSubjectBreakdown';
import {studentDuration} from '../../utils/studentDuration';
import type {studentStudyPeriods} from '../../utils/studentStudyPeriods';
import React from 'react';
import type {StudentPortalSnapshot,StudentPortalStudy} from '../../utils/studentSchoolPortal';
import {monthWeeks} from '../../utils/weeklyPageComparison';

const card='rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';

function pageCount(rows:StudentPortalStudy[],start:string,end:string){
  // The portal exposes resource names, not book IDs. Merge overlaps within each book and week.
  const books=new Map<string,[number,number][]>();
  for(const r of rows){
    if(r.date<start||r.date>end||!r.resourceName||!r.startPage||!r.endPage||r.endPage<r.startPage)continue;
    const ranges=books.get(r.resourceName)??[];
    ranges.push([r.startPage,r.endPage]);
    books.set(r.resourceName,ranges);
  }
  let count=0;
  for(const ranges of books.values()){
    let last=0;
    for(const [first,endPage] of ranges.sort((a,b)=>a[0]-b[0])){
      count+=Math.max(0,endPage-Math.max(last,first-1));
      last=Math.max(last,endPage);
    }
  }
  return count;
}

function PageComparison({records,year,today}:{records:StudentPortalStudy[];year:number;today:string}){
  const subjects=new Map<string,StudentPortalStudy[]>();
  for(const r of records){
    if(!r.resourceName||!r.startPage||!r.endPage||r.endPage<r.startPage||r.date<year+'-10-01'||r.date>year+'-11-30')continue;
    const name=r.subjectName||'Diğer';
    const rows=subjects.get(name)??[];
    rows.push(r);
    subjects.set(name,rows);
  }
  const months=[monthWeeks(year,10),monthWeeks(year,11)];
  return <section className={card}>
    <h2 className="font-bold">Haftalık çözülen sayfalar</h2>
    <p className="mt-1 text-xs text-slate-600">Ekim ve Kasım {year} · Aynı derste ve aynı adlı kaynakta çakışan sayfalar haftada bir kez sayılır.</p>
    {!subjects.size&&<p className="mt-3 text-sm">Bu dönem için sayfa kaydı yok.</p>}
    {Array.from(subjects,([name,rows])=>{
      const values=months.map(weeks=>weeks.map(w=>w.start>today?null:pageCount(rows,w.start,w.end)));
      const max=Math.max(1,...values.flat().map(n=>n??0));
      return <div key={name} className="mt-4 border-t border-slate-100 pt-3">
        <h3 className="font-semibold text-sm break-words">{name}</h3>
        <div className="mt-2 grid grid-cols-2 gap-4">
          {values.map((counts,i)=><div key={i} className="min-w-0">
            <strong className="text-xs">{i?'Kasım':'Ekim'}</strong>
            {counts.map((n,j)=><div key={j} className="mt-2 flex items-center gap-2 text-xs tabular-nums">
              <span>{j+1}. hf.</span>
              <span className="h-2 flex-1 rounded-full bg-slate-100"><span className={'block h-full rounded-full '+(i?'bg-violet-600':'bg-sky-600')} style={{width:100*(n??0)/max+'%'}}/></span>
              <span>{n??'—'}</span>
            </div>)}
          </div>)}
        </div>
      </div>;
    })}
  </section>;
}

type HomeworkChartProps={
  homework:{completed:number;open:number;approved:number;assigned:number};
  showTasks:(filter:'completed'|'open'|'approved')=>void;
};

function HomeworkChart({homework,showTasks,limited}:HomeworkChartProps&{limited:boolean}){
  const total=homework.completed+homework.open;
  return <section aria-label="Ödev durumu" className={card}>
    <h2 className="font-bold">Ödev durumu</h2>
    <p className="mt-1 text-xs leading-5 text-slate-600">Tamamlanan ve bekleyen ödevlerde her paket bir kez sayılır. Tamamlananlar öğretmen onayı bekleyebilir.</p>
    {limited&&<p className="mt-2 text-sm text-amber-800">Grafikler yalnızca listede görülebilen kayıtları kapsar. Genel toplamlar farklı olabilir.</p>}
    {total===0&&homework.assigned===0?<p className="mt-3 text-sm">Gösterilecek ödev yok.</p>:
      ([
        ['completed','Tamamlanan',total,'bg-sky-600'],
        ['open','Bekleyen',total,'bg-amber-500'],
        ['approved','Öğretmen onaylı',homework.assigned,'bg-emerald-600'],
      ] as const).map(([key,label,max,color])=><div key={key}>
        {key==='approved'&&<p className="mt-3 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-600">Öğretmen onayı bugüne kadar verilen görevler içindir. Paket parçaları ayrı sayılır.</p>}
        <button type="button" onClick={()=>showTasks(key)} aria-label={label+' · '+homework[key]+' / '+max+' · Listeyi aç'}
          className="mt-2 block w-full rounded-xl bg-slate-50 p-3 text-left text-sm hover:bg-slate-100 focus-visible:outline-blue-700">
          <span className="flex flex-wrap justify-between gap-2 font-semibold">
            <span>{label}</span><span className="tabular-nums">{homework[key]} / {max} →</span>
          </span>
          {max>0&&<span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-slate-200">
            <span className={'block h-full rounded-full '+color} style={{width:100*homework[key]/max+'%'}}/>
          </span>}
        </button>
      </div>)}
  </section>;
}

export function StudentPerformancePanel({data,periods,approved,open,homework,showTasks}:HomeworkChartProps&{
  data:StudentPortalSnapshot;periods:ReturnType<typeof studentStudyPeriods>;approved?:number;open:(key:'study'|'exams')=>void;
}){
  const {year,schoolYear,day,week,month}=periods;
  const records=schoolYear.records;
  const windows=[['Bugün',day],['Bu hafta',week],['Bu ay',month]] as const;
  const limited=[...windows,['Okul yılı',schoolYear] as const].filter(([,value])=>value.partial).map(([label])=>label);
  const tasks=data.tasks.filter(t=>t.taskDate<=data.today&&t.tests.length);
  const tests=tasks.flatMap(t=>t.tests);
  const submitted=tests.filter(t=>t.submitted);
  const scored=submitted.filter(t=>t.correct!==null&&t.incorrect!==null&&t.blank!==null);
  const measured=scored.reduce((sum,t)=>sum+t.questions,0);
  const correct=scored.reduce((sum,t)=>sum+(t.correct??0),0);
  const subjects=new Map<string,{total:number;sent:number;questions:number}>();
  for(const task of tasks){
    const row=subjects.get(task.subjectName)??{total:0,sent:0,questions:0};
    row.total+=task.tests.length;
    for(const test of task.tests)if(test.submitted){row.sent++;row.questions+=test.questions;}
    subjects.set(task.subjectName,row);
  }
  return <section aria-label="Performansım" className="space-y-4 text-slate-900 [overflow-wrap:anywhere]">
    <div className="rounded-2xl bg-[#102f4b] p-5 text-white shadow-sm">
      <p className="text-sm text-sky-100">{data.name} · {year}–{year+1}</p>
      <h2 className="mt-3 text-sm font-semibold">Okul yılı başından beri çözülen soru</h2>
      <p aria-label="Okul yılı soru toplamı" className="mt-1 text-3xl font-bold">{schoolYear.questions} soru</p>
      <p className="mt-1 text-xs text-blue-100">1 Eylül’den bugüne · {records.length} çalışma · {recordedDuration(schoolYear.minutes,records)}</p>
      <dl className="mt-4 grid gap-2 sm:grid-cols-3" aria-label="Soru toplamları">
        {windows.map(([label,value])=>
          <div key={label} className="flex flex-wrap items-center justify-between gap-1 rounded-xl bg-white/10 px-3 py-2 sm:block">
            <dt className="text-xs text-blue-100">{label}</dt>
            <dd className="font-bold tabular-nums">{value.questions} soru</dd>
          </div>)}
      </dl>
      {limited.length>0&&<p className="mt-2 text-sm text-amber-200">Son {data.study.length} kayıtla sınırlı dönemler · {limited.join(', ')}. Toplamlar eksik olabilir.</p>}
      <p className="mt-3 border-t border-white/20 pt-3 text-sm">{periods.dailyLabel}</p>
      <p className="mt-1 text-sm">Bugüne kadar onaylanan görev · {approved??'—'}</p>
    </div>
    <WeeklyQuestions summary={studentWeeklyQuestions(data,week)}/>
    <HomeworkChart homework={homework} showTasks={showTasks}
      limited={data.tasks.length<data.taskCount||(data.packageCount??0)>(data.packages?.length??0)}/>
    <StudentStudyFilters records={records} scope="Yalnızca okul yılının ders dağılımı ve haftalık sayfa karşılaştırması süzülür.">
      {rows=><>
        <StudentSubjectBreakdown records={rows} partial={schoolYear.partial}/>
        <PageComparison records={rows} year={year} today={data.today}/>
      </>}
    </StudentStudyFilters>
    <section aria-label="Çalışma süresi" className={card}>
      <h2 className="font-bold">Çalışma süresi</h2>
      <p className="mt-1 text-xs leading-5 text-slate-600">Hedef, dönem içinde verilen ödevlerin süre toplamıdır. Gerçekleşen süre, serbest çalışmalar dahil tüm çalışma kayıtlarını kapsar.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {[...windows,['Okul yılı',schoolYear] as const].map(([label,value])=>{
          const {target,actual,percent,partialTarget,partialActual}=studentDuration(data,value);
          return <section key={label} aria-label={label+' çalışma süresi'} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <h3 className="font-semibold">{label}</h3>
              {percent!==null&&<strong className="text-emerald-800">Tamamlanma %{percent}</strong>}
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs text-slate-700">
              <span>{partialTarget?'Hedef verisi eksik':target?'Hedef '+target+' dk':'Hedef belirlenmedi'}</span>
              <span>{partialActual?'Kayıtlarda görünen':'Gerçekleşen'} {recordedDuration(actual,value.records)}</span>
            </div>
            {percent!==null&&<>
              <progress aria-label={label+' süre hedefi'} className="mt-2 block h-2 w-full accent-emerald-600" max={target} value={Math.min(actual,target)}/>
              {actual>target&&<p className="mt-2 text-xs text-emerald-800">Hedef {actual-target} dk aşıldı.</p>}
            </>}
            {(partialTarget||partialActual)&&<p className="mt-2 text-xs text-amber-800">Eksik kayıtlar nedeniyle oran hesaplanamadı.</p>}
          </section>;
        })}
      </div>
    </section>
    <div className="grid gap-3 sm:grid-cols-2">
      <button className={card+' text-left font-semibold text-blue-900'} onClick={()=>open('study')}>Çalışmalarım → <span className="block text-xs font-normal">Son {data.study.length} çalışma kaydı</span></button>
      <button className={card+' text-left font-semibold text-blue-900'} onClick={()=>open('exams')}>Sınav sonuçlarım → <span className="block text-xs font-normal">{data.exams.resultCount} sınav</span></button>
    </div>
    <section className={card}>
      <h2 className="font-bold">Test ödevleri</h2>
      {!tests.length?<p className="mt-2 text-sm">Listelenen ödevlerde test yok.</p>:<>
        <p className="mt-2 text-sm">{submitted.length} / {tests.length} test teslim edildi · {tasks.filter(t=>t.verificationStatus==='VERIFIED').length} / {tasks.length} ödev onaylandı</p>
        <p className="mt-1 text-sm">{submitted.length-scored.length} sonuç bildirimi eksik{measured>0&&' · Ölçülen başarı %'+Math.round(100*correct/measured)}</p>
        {Array.from(subjects,([name,row])=><p key={name} className="mt-2 border-t border-slate-100 pt-2 text-sm">{name} · {row.sent}/{row.total} test · {row.questions} soru</p>)}
        <p className="mt-2 text-xs text-slate-600">Teslim edilen testlerin soruları çalışma toplamına ayrıca eklenmez. Tekrarlar ayrı gösterilemiyor.</p>
      </>}
    </section>

  </section>;
}
