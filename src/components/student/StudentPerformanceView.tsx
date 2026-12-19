import React from 'react';
import {useApp} from '../../context/AppContext';
import {BarChart,Bar,XAxis,YAxis,CartesianGrid,Tooltip,Legend,ResponsiveContainer,LabelList} from 'recharts';
import {getLocalToday} from '../../utils/dateUtils';
import {weeklyPageComparison} from '../../utils/weeklyPageComparison';
import {excludedMetricTaskIds, isStudyRecordIncludedInMetrics} from '../../utils/taskMetricEligibility';
import {ExamResultsPanel} from '../common/ExamResultsPanel';
import {useExamResultsFeatureStatus} from '../../hooks/useExamResultsFeatureStatus';
import {getSchoolYearQuestionTotals, getTestHomeworkMetrics} from '../../utils/testHomeworkMetrics';
export const StudentPerformanceView: React.FC = () => {
  const {currentUser,studentProfiles,studyRecords,dailyTasks,subjects}=useApp();
  const {enabled: examResultsEnabled} = useExamResultsFeatureStatus();
  const studentId=studentProfiles.find(profile=>profile.userId===currentUser.id)?.id || '';
  const today = getLocalToday();
  const year=Number(today.slice(0,4));
  const studentTasks = dailyTasks.filter((task) => task.studentId === studentId);
  const studentRecords = studyRecords.filter((record) => record.studentId === studentId);
  const excludedTaskIds = excludedMetricTaskIds(studentTasks);
  const metricRecords = studentRecords.filter((record) => isStudyRecordIncludedInMetrics(record, excludedTaskIds));
  const schoolYear = getSchoolYearQuestionTotals(studentTasks, studentRecords, today);
  const testMetrics = getTestHomeworkMetrics(studentTasks, metricRecords);
  return <div className="max-w-7xl mx-auto space-y-6">
    {examResultsEnabled === true && <ExamResultsPanel studentName={currentUser.fullName} />}
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-bold text-slate-900">Okul yılı başından beri çözülen soru</h2>
      <p className="mt-2 text-2xl font-bold text-slate-900">{schoolYear.total} soru</p>
      <p className="text-sm text-slate-600">{schoolYear.academicYear} · 1 Eylül’den bugüne</p>
    </section>
    {testMetrics.assignments > 0 && <section className="space-y-2 rounded-2xl border bg-white p-6">
      <h2 className="text-xl font-bold">Test ödevleri</h2>
      <p>{testMetrics.completed} / {testMetrics.total} test teslim edildi · {testMetrics.verifiedAssignments} / {testMetrics.assignments} ödev onaylandı</p>
      <p>{testMetrics.questions} çözülen soru · {testMetrics.repeats} tekrar · {testMetrics.unscored} sonuç bildirimi eksik</p>
      {testMetrics.accuracy !== null && <p>Ölçülen başarı %{testMetrics.accuracy}</p>}
      {subjects.map((subject) => {
        const metrics = getTestHomeworkMetrics(studentTasks.filter((task) => task.subjectId === subject.id), metricRecords);
        return metrics.total ? <p key={subject.id}>{subject.name} · {metrics.completed}/{metrics.total} test · {metrics.questions} soru</p> : null;
      })}
    </section>}
    <div className="bg-white p-6 rounded-2xl border border-slate-200">
      <h1 className="text-xl font-bold text-slate-900">Haftalık Çözülen Sayfalar</h1>
      <p className="text-sm text-slate-500 mt-1">Ekim – Kasım {year} · Derslere göre haftalık karşılaştırma</p>
      <p className="text-xs text-slate-500 mt-2">Haftalar pazartesi–pazar aralığıdır. Ay başındaki ve sonundaki haftalar yalnız o aya ait günleri kapsar.</p>
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {subjects.map(subject=>{
        const data=weeklyPageComparison(metricRecords,studentId,subject.id,year);
        return <section key={subject.id} className="bg-white rounded-2xl border border-slate-200 p-5 min-w-0">
          <h2 className="text-base font-bold text-slate-900 mb-5">{subject.name}</h2>
          <div className="h-72" role="img" aria-label={`${subject.name} Ekim ve Kasım haftalık çözülen sayfa karşılaştırması`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{top:20,right:10,left:0,bottom:5}}>
                <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                <XAxis dataKey="week" tick={{fontSize:11}}/>
                <YAxis allowDecimals={false} width={35}/>
                <Tooltip formatter={(value)=>[`${value} sayfa`]} />
                <Legend/>
                <Bar dataKey="ekim" name="Ekim" fill="#10b981" radius={[4,4,0,0]}><LabelList dataKey="ekim" position="top" fontSize={11}/></Bar>
                <Bar dataKey="kasim" name="Kasım" fill="#2563eb" radius={[4,4,0,0]}><LabelList dataKey="kasim" position="top" fontSize={11}/></Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>;
      })}
    </div>
  </div>;
};
