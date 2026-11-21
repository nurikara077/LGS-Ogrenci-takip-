import React from 'react';
import {useApp} from '../../context/AppContext';
import {BarChart,Bar,XAxis,YAxis,CartesianGrid,Tooltip,Legend,ResponsiveContainer,LabelList} from 'recharts';
import {getLocalToday} from '../../utils/dateUtils';
import {weeklyPageComparison} from '../../utils/weeklyPageComparison';
import {excludedMetricTaskIds, isStudyRecordIncludedInMetrics} from '../../utils/taskMetricEligibility';
import {ExamResultsPanel} from '../common/ExamResultsPanel';
import {useExamResultsFeatureStatus} from '../../hooks/useExamResultsFeatureStatus';
export const StudentPerformanceView: React.FC = () => {
  const {currentUser,studentProfiles,studyRecords,dailyTasks,subjects}=useApp();
  const {enabled: examResultsEnabled} = useExamResultsFeatureStatus();
  const studentId=studentProfiles.find(profile=>profile.userId===currentUser.id)?.id || '';
  const year=Number(getLocalToday().slice(0,4));
  const excludedTaskIds = excludedMetricTaskIds(dailyTasks.filter((task) => task.studentId === studentId));
  const metricRecords = studyRecords.filter((record) => isStudyRecordIncludedInMetrics(record, excludedTaskIds));
  return <div className="max-w-7xl mx-auto space-y-6">
    {examResultsEnabled === true && <ExamResultsPanel studentName={currentUser.fullName} />}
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
