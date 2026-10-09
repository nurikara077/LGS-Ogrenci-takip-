import { assignedStudentBookIds, studentAssignedBooks } from '../../utils/activeStudentBooks';
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { BookOpen, Sparkles, BookMarked, Layers, Calendar, Target } from 'lucide-react';
import { PageMatrixModal } from '../common/PageMatrixModal';
import { ResourceTopic } from '../../types';
import {studentPageStatus} from '../../utils/studentPageStatus';
import { getLocalToday } from '../../utils/dateUtils';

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
  const historySocialSubjects = subjects.filter(subject => { const name = subject.name.toLocaleLowerCase('tr-TR'); return (name.includes('sosyal') && name.includes('bilgi')) || name.includes('inkılap') || name.includes('inklap'); });
  const subjectFilterOptions = [
    ...(historySocialSubjects.length ? [{ id: 'HISTORY_SOCIAL', name: 'İnkılap Tarihi / Sosyal Bilgiler', colorHex: historySocialSubjects[0].colorHex, subjectIds: historySocialSubjects.map(subject => subject.id) }] : []),
    ...subjects.filter(subject => !historySocialSubjects.some(historySubject => historySubject.id === subject.id)).map(subject => ({...subject, subjectIds: [subject.id]})),
  ];
  const selectedSubjectOption = subjectFilterOptions.find(option => option.id === selectedSubjectFilter);
  const filteredAssignedResources = assignedResources.filter(book => selectedSubjectFilter === 'ALL' || selectedSubjectOption?.subjectIds.includes(book.subjectId));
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
    const firstUnit = resourceTopics.filter(topic => topic.resourceId === resourceId && topic.startPage > 0)
      .sort((a,b) => a.orderIndex - b.orderIndex || a.startPage - b.startPage)[0];
    const assignment = myAssignedBooks.find(item => item.resourceId === resourceId);
    const bookStart = firstUnit?.startPage || book?.startPage || 1;
    return {first:Math.max(bookStart, assignment?.assignedStartPage || bookStart),
      last:assignment?.assignedEndPage || book?.endPage || book?.totalPages || bookStart};
  };
  const resourceHomeworkProgress = (resourceId: string) => {
    const book = resources.find(item => item.id === resourceId);
    if (!book) return {
      assignedCount:0, completedCount:0, verifiedCount:0, pendingCount:0,
      totalBookPages:0, assignedPercentage:0, completedPercentage:0,
      verifiedPercentage:0, pendingPercentage:0,
    };

    const firstBookPage = Math.max(1, Math.floor(book.startPage || 1));
    const lastBookPage = Math.max(firstBookPage, Math.floor(book.endPage || book.totalPages || firstBookPage));
    const assignedPages = new Set<number>();
    const submittedPages = new Set<number>();
    const addRange = (target: Set<number>, startPage?: number, endPage?: number) => {
      if (!Number.isFinite(startPage) || !Number.isFinite(endPage)) return;
      const first = Math.max(firstBookPage, Math.floor(Math.min(startPage!, endPage!)));
      const last = Math.min(lastBookPage, Math.floor(Math.max(startPage!, endPage!)));
      for (let page = first; page <= last; page++) target.add(page);
    };

    // An individual book assignment has an explicit page scope.
    const directAssignment = myAssignedBooks.find(item => item.resourceId === resourceId);
    if (directAssignment) addRange(assignedPages, directAssignment.assignedStartPage, directAssignment.assignedEndPage);

    // Count actual page homework as a unique page union; overlapping tasks do not inflate the total.
    const homeworkTasks = dailyTasks.filter(task => {
      if (task.isDeleted || task.studentId !== studentId) return false;
      const topicResourceId = resourceTopics.find(topic => topic.id === task.resourceTopicId)?.resourceId;
      return (task.resourceId || topicResourceId) === resourceId
        && Number.isFinite(task.startPage) && Number.isFinite(task.endPage);
    });
    const rangedTasks = homeworkTasks.map(task => ({
      task,
      first: Math.max(firstBookPage, Math.floor(Math.min(task.startPage!, task.endPage!))),
      last: Math.min(lastBookPage, Math.floor(Math.max(task.startPage!, task.endPage!))),
    })).filter(item => item.first <= item.last);
    rangedTasks.forEach(item => addRange(assignedPages, item.first, item.last));

    // Saved completion records remain pending until their task is approved.
    for (const page of getResourceProgress(studentId, resourceId).completedPages) submittedPages.add(page);
    for (const record of studyRecords) {
      if (record.isDeleted || record.studentId !== studentId || record.resourceId !== resourceId) continue;
      if (record.dailyTaskId && dailyTasks.some(task => task.id === record.dailyTaskId && task.isDeleted)) continue;
      addRange(submittedPages, record.completedStartPage, record.completedEndPage);
    }

    let verifiedCount = 0;
    let pendingCount = 0;
    for (const page of assignedPages) {
      const pageTasks = rangedTasks.filter(item => page >= item.first && page <= item.last).map(item => item.task);
      if (pageTasks.some(task => task.verificationStatus === 'VERIFIED')) {
        verifiedCount++;
        continue;
      }
      if (pageTasks.some(task => task.verificationStatus === 'REJECTED')) continue;
      const awaitingApproval = pageTasks.some(task => task.isCompleted) || submittedPages.has(page);
      if (awaitingApproval) pendingCount++;
    }

    const assignedCount = assignedPages.size;
    const completedCount = verifiedCount + pendingCount;
    const totalBookPages = Math.max(0, book.totalPages || (lastBookPage - firstBookPage + 1));
    const verifiedPercentage = assignedCount ? Math.min(100, Math.round(verifiedCount / assignedCount * 100)) : 0;
    const pendingPercentage = assignedCount ? Math.min(100 - verifiedPercentage, Math.round(pendingCount / assignedCount * 100)) : 0;
    return {
      assignedCount,
      completedCount,
      verifiedCount,
      pendingCount,
      totalBookPages,
      assignedPercentage: totalBookPages ? Math.min(100, Math.round(assignedCount / totalBookPages * 100)) : 0,
      completedPercentage: assignedCount ? Math.min(100, Math.round(completedCount / assignedCount * 100)) : 0,
      verifiedPercentage,
      pendingPercentage,
    };
  };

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
    <div className="max-w-7xl mx-auto space-y-6">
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
      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
        <aside className="bg-white rounded-2xl border border-slate-200 p-3 flex gap-2 overflow-x-auto lg:block lg:space-y-2 lg:h-[calc(100vh-360px)] lg:overflow-y-auto lg:overflow-x-hidden">
          {filteredAssignedResources.length === 0 ? <p className="text-sm text-slate-500">Bu derste atanmış kaynak bulunmuyor.</p> : filteredAssignedResources.map(book => {
            const homeworkProgress = resourceHomeworkProgress(book.id);
            const {assignedPercentage, completedPercentage, assignedCount, completedCount, totalBookPages, verifiedCount, pendingCount, verifiedPercentage, pendingPercentage} = homeworkProgress;
            const completionLabel = pendingCount > 0 ? 'Onay bekliyor' : verifiedCount > 0 ? 'Yapıldı' : 'Yapılan';
            const completionLabelColor = pendingCount > 0 ? 'text-amber-600' : verifiedCount > 0 ? 'text-emerald-700' : 'text-slate-600';
            return <button key={book.id} onClick={() => {setSelectedResourceId(book.id); setSelectedMatrixPage(null);}}
              aria-pressed={activeResource?.id === book.id}
              className={`w-56 shrink-0 lg:w-full text-left rounded-xl p-3 border ${activeResource?.id === book.id ? 'bg-emerald-50 border-emerald-400' : 'border-slate-100 hover:bg-slate-50'}`}>
              <span className="block text-sm font-bold text-slate-900">{book.title}</span>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-semibold text-slate-600">Ödev verilen</span>
                    <span className="font-bold text-rose-600">%{assignedPercentage}</span>
                  </div>
                  <div className="mt-1.5 h-2 bg-slate-100 rounded-full overflow-hidden" role="progressbar" aria-label="Ödev verilen" aria-valuemin={0} aria-valuemax={100} aria-valuenow={assignedPercentage}>
                    <div className="h-full bg-rose-500 rounded-full" style={{width:`${assignedPercentage}%`}} />
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">{assignedCount > 0 ? `${assignedCount} / ${totalBookPages} sayfa` : "Henüz sayfa ödevi yok"}</div>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className={'font-semibold ' + completionLabelColor}>{completionLabel}</span>
                    <span className={'font-bold ' + completionLabelColor}>%{completedPercentage}</span>
                  </div>
                  <div className="mt-1.5 h-2 bg-slate-100 rounded-full overflow-hidden flex" role="progressbar" aria-label={completionLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={completedPercentage}>
                    <div className="h-full bg-emerald-500" style={{width: verifiedPercentage + '%'}} />
                    <div className="h-full bg-amber-500" style={{width: pendingPercentage + '%'}} />
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">{completedCount} / {assignedCount} sayfa{pendingCount > 0 ? ' · ' + pendingCount + ' onay bekliyor' : ''}</div>
                </div>
              </div>
            </button>;
          })}
        </aside>
      {activeResource ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
          {/* Book Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: activeSubject?.colorHex || '#10B981' }}
                />
                <span className="text-xs font-bold text-slate-700">{activeSubject?.name}</span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs text-slate-500">{activeResource.publisher}</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">{activeResource.title}</h2>
              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                <span>Atanan Aralık: <strong>Sayfa {activeRange.first} - {activeRange.last}</strong> ({progress.totalCount} Sayfa)</span>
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
                  const {cellClass, statusText} = studentPageStatus(dailyTasks, studyRecords, studentId, activeResource.id, pNum, getLocalToday());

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
