import { assignedStudentBookIds, studentAssignedBooks } from '../../utils/activeStudentBooks';
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { BookOpen, Sparkles, BookMarked, Layers, Calendar, Target, Search } from 'lucide-react';
import { PageMatrixModal } from '../common/PageMatrixModal';
import { ResourceTopic } from '../../types';
import {studentPageStatus} from '../../utils/studentPageStatus';
import {studentMatrixSummary} from '../../utils/studentMatrixSummary';
import { getLocalToday } from '../../utils/dateUtils';
import {resolveResourcePageRange} from '../../utils/resourcePageRange';
import {getResourceDisplayName, getResourceDisplayTitle, getResourcePublisherLabel} from '../../utils/resourceDisplay';
import {Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';

export const StudentResourcesView: React.FC = () => {
  const { 
    currentUser, 
    studentProfiles, 
    studentResources, 
    classResourceAssignments,
    resources, 
    resourceTopics, 
    subjects, 
    dailyTasks,
    studyRecords,
    getResourceProgress 
  } = useApp();

  const currentStudent = studentProfiles.find((sp) => sp.userId === currentUser.id);
  const studentId = currentStudent?.id || '';

  const myAssignedBooks = studentAssignedBooks(studentResources, resources, studentId);
  const visibleIds = new Set([...assignedStudentBookIds(studentResources, classResourceAssignments, resources, studentId, currentStudent?.classId),
    ...dailyTasks.filter(task => task.studentId === studentId && !task.isDeleted).map(task => task.resourceId)]);
  const assignedResources = resources.filter(book => visibleIds.has(book.id) && !book.isDeleted && !book.isArchived && book.status !== 'ARCHIVED');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('ALL');
  const [resourceSearch, setResourceSearch] = useState('');
  const historySocialSubjects = subjects.filter(subject => { const name = subject.name.toLocaleLowerCase('tr-TR'); return (name.includes('sosyal') && name.includes('bilgi')) || name.includes('inkılap') || name.includes('inklap'); });
  const subjectFilterOptions = [
    ...(historySocialSubjects.length ? [{ id: 'HISTORY_SOCIAL', name: 'İnkılap Tarihi / Sosyal Bilgiler', colorHex: historySocialSubjects[0].colorHex, subjectIds: historySocialSubjects.map(subject => subject.id) }] : []),
    ...subjects.filter(subject => !historySocialSubjects.some(historySubject => historySubject.id === subject.id)).map(subject => ({...subject, subjectIds: [subject.id]})),
  ];
  const selectedSubjectOption = subjectFilterOptions.find(option => option.id === selectedSubjectFilter);
  const filteredAssignedResources = assignedResources.filter(book => {
    const matchesSubject = selectedSubjectFilter === 'ALL' || selectedSubjectOption?.subjectIds.includes(book.subjectId);
    const searchText = `${book.title} ${book.publisher || ''}`.toLocaleLowerCase('tr-TR');
    return matchesSubject && searchText.includes(resourceSearch.trim().toLocaleLowerCase('tr-TR'));
  });
  const [selectedResourceId, setSelectedResourceId] = useState<string>(
    assignedResources[0]?.id || ''
  );

  const [selectedMatrixPage, setSelectedMatrixPage] = useState<{
    pageNum: number;
    topic?: ResourceTopic;
  } | null>(null);

  const activeResource = filteredAssignedResources.find((resource) => resource.id === selectedResourceId) || filteredAssignedResources[0];
  const activeAssignment = myAssignedBooks.find((sr) => sr.resourceId === activeResource?.id);
  const activeSubject = subjects.find((s) => s.id === activeResource?.subjectId);
  const activeTopics = resourceTopics.filter((t) => t.resourceId === activeResource?.id);

  const resourceRange = (resourceId: string) => {
    const book = resources.find(item => item.id === resourceId);
    const assignment = myAssignedBooks.find(item => item.resourceId === resourceId);
    if (assignment && assignment.assignedStartPage >= 1 && assignment.assignedEndPage >= assignment.assignedStartPage) {
      return {first: assignment.assignedStartPage, last: assignment.assignedEndPage};
    }
    const range = book ? resolveResourcePageRange(book, resourceTopics.filter(topic => topic.resourceId === resourceId)) : null;
    return range ? {first: range.startPage, last: range.endPage} : {first: 1, last: 0};
  };
  const resourceHomeworkProgress = (resourceId: string) => {
    const book = resources.find(item => item.id === resourceId);
    if (!book) return {
      assignedCount:0, completedCount:0, verifiedCount:0, pendingCount:0,
      totalBookPages:0, assignedPercentage:0, completedPercentage:0,
      verifiedPercentage:0, pendingPercentage:0,
    };
    const {first, last} = resourceRange(resourceId);
    return studentMatrixSummary(
      dailyTasks, studyRecords, studentId, resourceId, first, last, getLocalToday(),
      resourceTopics.filter(topic => topic.resourceId === resourceId),
    );
  };
  const resourceHomeworkChartData = filteredAssignedResources.map(book => {
    const summary = resourceHomeworkProgress(book.id);
    return {
      id: book.id,
      name: getResourceDisplayName(book),
      assignedCount: summary.assignedCount,
      completedCount: summary.completedCount,
    };
  });

  const resourceProgress = (resourceId: string) => {
    const stored = getResourceProgress(studentId, resourceId);
    const {first,last} = resourceRange(resourceId);
    const completed = new Set<number>(stored.completedPages.filter(page => page >= first && page <= last));
    for (const record of studyRecords.filter(row => row.studentId === studentId && row.resourceId === resourceId && !row.isDeleted)) {
      for (let page = Math.max(first, record.completedStartPage || 0); page <= Math.min(last, record.completedEndPage || 0); page++) completed.add(page);
    }
    const totalCount = Math.max(0, last - first + 1);
    return {...stored, totalCount, completedCount:completed.size, remainingCount:totalCount-completed.size,
      percentage:totalCount ? Number((completed.size / totalCount * 100).toFixed(1)) : 0};
  };
  const progress = activeResource ? resourceProgress(activeResource.id)
    : {totalCount:0,completedCount:0,remainingCount:0,percentage:0};
  const activeRange = activeResource ? resourceRange(activeResource.id) : {first:1,last:0};
  const pages = Array.from({length:Math.max(0,activeRange.last-activeRange.first+1)},(_,index)=>activeRange.first+index);

  return (
    <div className="tarhan-resource-page max-w-7xl mx-auto space-y-6">
      <div className="tarhan-resource-sticky-bar space-y-3">
        {/* Header */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-600" />
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">Kaynak Kitaplarım</h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Öğretmeninin sana atadığı fasikül ve soru bankalarının sayfa çözülme matrisi
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3">
          <div className="flex flex-wrap gap-2" aria-label="Derse göre kaynakları filtrele">
            <button type="button" onClick={() => {setSelectedSubjectFilter('ALL'); if (!assignedResources.some(book => book.id === selectedResourceId)) setSelectedResourceId(assignedResources[0]?.id || '');}} aria-pressed={selectedSubjectFilter === 'ALL'}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${selectedSubjectFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              Tümü ({assignedResources.length})
            </button>
            {subjectFilterOptions.map(subject => {
              const count = assignedResources.filter(book => subject.subjectIds.includes(book.subjectId)).length;
              return <button type="button" key={subject.id} onClick={() => {setSelectedSubjectFilter(subject.id); const firstBook = assignedResources.find(book => subject.subjectIds.includes(book.subjectId)); if (firstBook) setSelectedResourceId(firstBook.id);}}
                aria-pressed={selectedSubjectFilter === subject.id}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${selectedSubjectFilter === subject.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                <span className="w-2 h-2 rounded-full" style={{backgroundColor:subject.colorHex || '#2563EB'}} />
                {subject.name} ({count})
              </button>;
            })}
          </div>
        </div>
      </div>
      {resourceHomeworkChartData.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4" aria-label="Kaynaklara göre verilen ve tamamlanan ödevler">
          <h2 className="text-sm font-bold text-slate-800">Kaynaklara Göre Sayfa Ödevi</h2>
          <p className="mt-1 text-xs text-slate-500">
            Her sayfa aynı kaynakta bir kez sayılır. Tamamlanan sayıya öğretmen onayı bekleyen öğrenci beyanları da dahildir; kaynağı seçerek matriste ayrıntıyı görebilirsin.
          </p>
          <div className="mt-3 overflow-x-auto" role="img" aria-label="Kaynak bazında verilen ve tamamlanan sayfa ödevi sütun grafiği">
            <div style={{width: `${Math.max(420, resourceHomeworkChartData.length * 100)}px`, height: '280px'}}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resourceHomeworkChartData} margin={{top: 22, right: 16, left: 0, bottom: 70}}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" interval={0} angle={-30} textAnchor="end" height={80} tick={{fontSize: 10}} />
                  <YAxis allowDecimals={false} width={42} tick={{fontSize: 11}} />
                  <Tooltip formatter={(value, name) => [`${value} sayfa`, name === 'Tamamlanan' ? 'Tamamlanan' : 'Verilen ödev']} />
                  <Bar dataKey="assignedCount" name="Verilen ödev" fill="#2563eb" radius={[5, 5, 0, 0]}
                    onClick={(_, index) => {
                      const selected = resourceHomeworkChartData[index];
                      if (selected) setSelectedResourceId(selected.id);
                    }}>
                    <LabelList dataKey="assignedCount" position="top" fontSize={10} />
                  </Bar>
                  <Bar dataKey="completedCount" name="Tamamlanan" fill="#10b981" radius={[5, 5, 0, 0]}
                    onClick={(_, index) => {
                      const selected = resourceHomeworkChartData[index];
                      if (selected) setSelectedResourceId(selected.id);
                    }}>
                    <LabelList dataKey="completedCount" position="top" fontSize={10} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(270px,340px)_minmax(0,1fr)] gap-6 items-start">
        <aside className="tarhan-student-resource-sidebar bg-white rounded-2xl border border-slate-200 p-3 lg:sticky lg:top-4">
          <div className="flex items-center justify-between gap-2 px-1 pb-3">
            <h2 className="text-sm font-bold text-slate-800">Kaynaklar</h2>
            <span className="text-xs text-slate-500">{filteredAssignedResources.length} kitap</span>
          </div>
          <label className="relative block mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
            <input value={resourceSearch} onChange={event => setResourceSearch(event.target.value)} placeholder="Kitap ara..." aria-label="Kaynak kitaplarda ara"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
          </label>
          <div className="tarhan-student-resource-list space-y-2 lg:max-h-[calc(100vh-300px)] lg:min-h-48 lg:overflow-y-auto lg:pr-1">
          {filteredAssignedResources.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{assignedResources.length ? 'Aramanla eşleşen kaynak bulunamadı.' : 'Henüz sana atanmış kaynak yok.'}</p> : filteredAssignedResources.map(book => {
            const homeworkProgress = resourceHomeworkProgress(book.id);
            const {completedPercentage, assignedCount, completedCount, verifiedPercentage, pendingPercentage, pendingCount} = homeworkProgress;
            return <button key={book.id} onClick={() => {setSelectedResourceId(book.id); setSelectedMatrixPage(null);}}
              aria-pressed={activeResource?.id === book.id}
              className={`w-full text-left rounded-xl p-3 border transition-colors ${activeResource?.id === book.id ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>
              <span className="block text-xs font-bold leading-5 text-slate-900">{getResourcePublisherLabel(book)}</span>
              <span className="block text-sm leading-5 text-slate-700">{getResourceDisplayTitle(book)}</span>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">{subjects.find(subject => subject.id === book.subjectId)?.name || 'Kaynak'}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${assignedCount ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                  {assignedCount ? `${assignedCount} sayfa ödev` : 'Ödev yok'}
                </span>
              </div>
              {assignedCount > 0 ? <div className="mt-3">
                <div className="flex justify-between gap-2 text-[11px] font-medium text-slate-600">
                  <span>Tamamlanan{pendingCount > 0 ? ` (${pendingCount} onay bekliyor)` : ''}</span>
                  <span className="shrink-0">{completedCount} / {assignedCount} sayfa · %{completedPercentage}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 flex" role="progressbar" aria-label="Ödev sayfalarının ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completedPercentage}>
                  <div className="h-full bg-emerald-500" style={{width: `${verifiedPercentage}%`}} />
                  <div className="h-full bg-amber-400" style={{width: `${pendingPercentage}%`}} />
                </div>
              </div> : <p className="mt-2 text-xs text-slate-500">Sayfa ödevi henüz atanmadı.</p>}
            </button>;
          })}
          </div>
        </aside>
      {activeResource ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
          {/* Book Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{getResourcePublisherLabel(activeResource)}</h2>
              <p className="text-sm text-slate-600 mt-1">{getResourceDisplayTitle(activeResource)}</p>
              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                <span>Atanan Aralık: <strong>{activeRange.last >= activeRange.first ? `Sayfa ${activeRange.first} - ${activeRange.last}` : 'Sayfa aralığı tanımlı değil'}</strong> ({progress.totalCount} Sayfa)</span>
                <span>•</span>
                <span className="text-emerald-700 font-semibold">{progress.completedCount} Çözüldü</span>
                <span>•</span>
                <span className="text-slate-500 font-medium">{progress.remainingCount} Kalan</span>
                {activeAssignment?.targetDate && (
                  <>
                    <span>•</span>
                    <span className="text-amber-700 font-medium flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> Hedef: {new Date(activeAssignment?.targetDate).toLocaleDateString('tr-TR')}
                    </span>
                  </>
                )}
                {activeAssignment?.dailyQuestionTarget && (
                  <>
                    <span>•</span>
                    <span className="text-indigo-700 font-medium flex items-center gap-1">
                      <Target className="w-3.5 h-3.5" /> Günlük {activeAssignment?.dailyQuestionTarget} Soru
                    </span>
                  </>
                )}
              </div>
              {activeAssignment?.description && (
                <p className="text-xs text-slate-600 mt-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 italic">
                  Öğretmen Notu: "{activeAssignment?.description}"
                </p>
              )}
            </div>

            <div className="sm:text-right shrink-0">
              <span className="text-2xl font-bold text-emerald-700">%{progress.percentage}</span>
              <div className="text-xs text-slate-500 font-medium">
                {progress.completedCount} / {progress.totalCount} tekil sayfa tamamlandı
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${progress.percentage}%` }}
            />
          </div>

          {/* Interactive Page Matrix with 6-Color Standard */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-emerald-600" />
                Sayfa Matrisi ve Doğrulama Durumu (Tıklanabilir)
              </h3>
              {/* 6-Color Legend */}
              <div className="flex items-center gap-2.5 text-[10px] text-slate-600 font-medium flex-wrap">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> Doğrulandı (Yeşil)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-amber-400 border border-amber-500" /> Öğrenci Beyanı (Sarı)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-rose-500" /> Yapılmadı/Gecikmiş (Kırmızı)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-indigo-500" /> Gecikmeli Tamamlandı (Mavi)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-white border border-slate-300" /> Planlanmış / Boş (Beyaz)
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
              <div className="flex flex-wrap gap-2">
                {pages.map((pNum) => {
                  const {cellClass, statusText} = studentPageStatus(dailyTasks, studyRecords, studentId, activeResource.id, pNum, getLocalToday(), activeTopics);

                  const matchingTopic = activeTopics.find(
                    (tp) => pNum >= tp.startPage && pNum <= tp.endPage
                  );

                  return (
                    <button
                      type="button"
                      key={pNum}
                      onClick={() => {
                        setSelectedMatrixPage({
                          pageNum: pNum,
                          topic: matchingTopic,
                        });
                      }}
                      className={`w-9 h-9 rounded-lg text-xs font-bold flex items-center justify-center transition-all cursor-pointer hover:scale-110 ${cellClass}`}
                      title={`Sayfa ${pNum}: ${statusText} • Detay görmek için tıkla`}
                    >
                      {pNum}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>
                    Sayfaların üzerine tıklayarak çalışma kayıtlarını ve öğretmenin doğrulama durumunu inceleyebilirsin.
                  </span>
                </div>
                <span className="font-semibold text-slate-700 shrink-0">
                  Toplam {pages.length} Sayfa
                </span>
              </div>
            </div>
          </div>

          {/* Topics Breakdown */}
          {activeTopics.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                Kitap İçi Konu ve Bölümler
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeTopics.map((topic) => (
                  <div key={topic.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                    <span className="font-bold text-slate-900">{topic.title}</span>
                    <div className="text-slate-500 mt-1">
                      Sayfa: {topic.startPage} - {topic.endPage} ({topic.endPage - topic.startPage + 1} Sayfa)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-2" />
          <p className="text-slate-600 font-semibold text-sm">Henüz atanmış kaynak bulunmamaktadır.</p>
        </div>
      )}

      </div>

      {/* Page Inspection Modal */}
      {selectedMatrixPage && activeResource && (
        <PageMatrixModal
          isOpen={true}
          onClose={() => setSelectedMatrixPage(null)}
          pageNum={selectedMatrixPage.pageNum}
          resource={activeResource}
          studentId={studentId}
          studentName={currentUser.fullName}
          topic={selectedMatrixPage.topic}
          isTeacherOrAdmin={false}
        />
      )}
    </div>
  );
};
