import { assignedStudentBookIds, studentAssignedBooks } from '../../utils/activeStudentBooks';
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ArrowLeft, BookOpen, Sparkles, BookMarked, Layers, Calendar, Target, ChevronDown } from 'lucide-react';
import { PageMatrixModal } from '../common/PageMatrixModal';
import { ResourceTopic } from '../../types';
import {studentPageStatus} from '../../utils/studentPageStatus';
import {studentMatrixSummary} from '../../utils/studentMatrixSummary';
import { getLocalToday } from '../../utils/dateUtils';
import {resolveResourcePageRange} from '../../utils/resourcePageRange';
import {getResourceDisplayName, getResourceDisplayTitle, getResourcePublisherLabel} from '../../utils/resourceDisplay';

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
  const resourceListRef = useRef<HTMLDivElement>(null);
  const resourceDetailRef = useRef<HTMLDivElement>(null);
  const selectedResourceButtonRef = useRef<HTMLButtonElement>(null);
  const detailHeadingRef = useRef<HTMLHeadingElement>(null);
  const mobileListWindowScrollRef = useRef(0);
  const mobileListPanelScrollRef = useRef(0);
  const [isMobileDetailOpen, setIsMobileDetailOpen] = useState(
    () => typeof window !== 'undefined' && window.history.state?.studentResourceView === 'detail'
  );
  const historySocialSubjects = subjects.filter(subject => { const name = subject.name.toLocaleLowerCase('tr-TR'); return (name.includes('sosyal') && name.includes('bilgi')) || name.includes('inkılap') || name.includes('inklap'); });
  const subjectFilterOptions = [
    ...(historySocialSubjects.length ? [{ id: 'HISTORY_SOCIAL', name: 'İnkılap Tarihi / Sosyal Bilgiler', colorHex: historySocialSubjects[0].colorHex, subjectIds: historySocialSubjects.map(subject => subject.id) }] : []),
    ...subjects.filter(subject => !historySocialSubjects.some(historySubject => historySubject.id === subject.id)).map(subject => ({...subject, subjectIds: [subject.id]})),
  ];
  const selectedSubjectOption = subjectFilterOptions.find(option => option.id === selectedSubjectFilter);
  const filteredAssignedResources = assignedResources.filter(book => {
    return selectedSubjectFilter === 'ALL' || selectedSubjectOption?.subjectIds.includes(book.subjectId);
  });
  const [selectedResourceId, setSelectedResourceId] = useState<string>(() => {
    const historyResourceId = typeof window !== 'undefined' ? window.history.state?.studentResourceId : undefined;
    return typeof historyResourceId === 'string' ? historyResourceId : assignedResources[0]?.id || '';
  });

  const [selectedMatrixPage, setSelectedMatrixPage] = useState<{
    pageNum: number;
    topic?: ResourceTopic;
  } | null>(null);

  const activeResource = filteredAssignedResources.find((resource) => resource.id === selectedResourceId) || filteredAssignedResources[0];
  const restoreMobileResourceList = () => {
    window.requestAnimationFrame(() => {
      window.scrollTo({top: mobileListWindowScrollRef.current, left: 0, behavior: 'auto'});
      if (resourceListRef.current) resourceListRef.current.scrollTop = mobileListPanelScrollRef.current;
      selectedResourceButtonRef.current?.focus({preventScroll: true});
    });
  };
  const openMobileResourceDetail = (resourceId: string) => {
    setSelectedResourceId(resourceId);
    setSelectedMatrixPage(null);
    setIsMobileDetailOpen(true);

    if (window.matchMedia('(max-width: 1023px)').matches) {
      mobileListWindowScrollRef.current = window.scrollY;
      mobileListPanelScrollRef.current = resourceListRef.current?.scrollTop || 0;
      if (window.history.state?.studentResourceView !== 'detail') {
        const listHistoryState = {
          ...window.history.state,
          studentResourceNavigation: true,
          studentResourceView: 'list',
          studentResourceSubjectFilter: selectedSubjectFilter,
          studentResourceListScrollY: mobileListWindowScrollRef.current,
          studentResourceListPanelScrollTop: mobileListPanelScrollRef.current,
        };
        window.history.replaceState(listHistoryState, '');
        window.history.pushState({
          ...listHistoryState,
          studentResourceView: 'detail',
          studentResourceId: resourceId,
        }, '');
      }
      window.requestAnimationFrame(() => {
        window.scrollTo({top: 0, left: 0, behavior: 'auto'});
        detailHeadingRef.current?.focus({preventScroll: true});
      });
    }
  };
  const closeMobileResourceDetail = () => {
    if (window.history.state?.studentResourceView === 'detail') {
      window.history.back();
      return;
    }
    setIsMobileDetailOpen(false);
    restoreMobileResourceList();
  };
  useEffect(() => {
    const handleHistoryNavigation = (event: PopStateEvent) => {
      if (event.state?.studentResourceNavigation !== true) return;
      const shouldShowDetail = event.state?.studentResourceView === 'detail';
      setIsMobileDetailOpen(shouldShowDetail);
      if (typeof event.state?.studentResourceListScrollY === 'number') {
        mobileListWindowScrollRef.current = event.state.studentResourceListScrollY;
      }
      if (typeof event.state?.studentResourceListPanelScrollTop === 'number') {
        mobileListPanelScrollRef.current = event.state.studentResourceListPanelScrollTop;
      }
      if (shouldShowDetail) {
        if (typeof event.state?.studentResourceId === 'string') setSelectedResourceId(event.state.studentResourceId);
        if (typeof event.state?.studentResourceSubjectFilter === 'string') {
          setSelectedSubjectFilter(event.state.studentResourceSubjectFilter);
        }
        window.requestAnimationFrame(() => {
          window.scrollTo({top: 0, left: 0, behavior: 'auto'});
          detailHeadingRef.current?.focus({preventScroll: true});
        });
      } else {
        restoreMobileResourceList();
      }
    };
    window.addEventListener('popstate', handleHistoryNavigation);
    return () => window.removeEventListener('popstate', handleHistoryNavigation);
  }, []);
  useEffect(() => {
    if (resourceDetailRef.current) resourceDetailRef.current.scrollTop = 0;
  }, [activeResource?.id]);
  useEffect(() => {
    if (resourceListRef.current) resourceListRef.current.scrollTop = 0;
  }, [selectedSubjectFilter]);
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
      <div className="tarhan-student-resource-layout grid grid-cols-1 lg:grid-cols-[minmax(270px,340px)_minmax(0,1fr)] gap-6 items-start">
        <aside className={`tarhan-student-resource-sidebar min-w-0 flex-col bg-white rounded-2xl border border-slate-200 p-3 ${isMobileDetailOpen ? 'hidden lg:flex' : 'flex'}`}>
          <div className="flex items-center justify-between gap-2 px-1 pb-3">
            <h2 className="text-sm font-bold text-slate-800">Kaynaklar</h2>
            <span className="text-xs text-slate-500">{filteredAssignedResources.length} kitap</span>
          </div>
          {assignedResources.length > 1 && (
            <div className="relative mb-3 shrink-0">
              <select
                value={selectedSubjectFilter}
                onChange={(event) => {
                  const nextSubjectFilter = event.target.value;
                  setSelectedSubjectFilter(nextSubjectFilter);
                  if (nextSubjectFilter === 'ALL') return;

                  const selectedSubject = subjectFilterOptions.find((subject) => subject.id === nextSubjectFilter);
                  const firstMatchingResource = assignedResources.find((book) =>
                    selectedSubject?.subjectIds.includes(book.subjectId)
                  );
                  if (firstMatchingResource) setSelectedResourceId(firstMatchingResource.id);
                }}
                aria-label="Derse göre kaynakları filtrele"
                className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3 pr-9 text-sm font-semibold text-slate-700 outline-none transition-colors hover:border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="ALL">Tümü ({assignedResources.length})</option>
                {subjectFilterOptions.map((subject) => {
                  const count = assignedResources.filter((book) => subject.subjectIds.includes(book.subjectId)).length;
                  return (
                    <option key={subject.id} value={subject.id}>
                      {subject.name} ({count})
                    </option>
                  );
                })}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </div>
          )}
          <div className="tarhan-student-resource-list space-y-2 lg:max-h-[calc(100vh-300px)] lg:min-h-48 lg:overflow-y-auto lg:pr-1" ref={resourceListRef} data-module-scroll-region>
          {filteredAssignedResources.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{assignedResources.length ? 'Seçili derste atanmış kaynak bulunamadı.' : 'Henüz sana atanmış kaynak yok.'}</p> : filteredAssignedResources.map(book => {
            const homeworkProgress = resourceHomeworkProgress(book.id);
            const {completedPercentage, assignedCount, completedCount, verifiedPercentage, pendingPercentage, pendingCount} = homeworkProgress;
            return <button key={book.id} ref={activeResource?.id === book.id ? selectedResourceButtonRef : undefined} onClick={() => openMobileResourceDetail(book.id)}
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
        <div ref={resourceDetailRef} data-module-scroll-region className={`tarhan-student-resource-detail bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-6 ${isMobileDetailOpen ? 'block' : 'hidden lg:block'}`}>
          {/* Book Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="min-w-0 flex-1">
              <div className="sticky top-[var(--tarhan-nav-sticky-offset)] z-30 -mx-4 -mt-4 flex items-start justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-sm sm:-mx-6 sm:-mt-6 sm:px-6 lg:static lg:m-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none">
                <h2 ref={detailHeadingRef} tabIndex={-1} className="min-w-0 text-lg font-bold text-slate-900 outline-none">{getResourcePublisherLabel(activeResource)}</h2>
                <button
                  type="button"
                  onClick={closeMobileResourceDetail}
                  className="-mr-2 -mt-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 lg:hidden"
                  aria-label="Kaynak listesine dön"
                >
                  <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
                  <span>Kaynaklara dön</span>
                </button>
              </div>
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
        <div className="hidden p-12 text-center bg-white rounded-2xl border border-slate-200 lg:block">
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
