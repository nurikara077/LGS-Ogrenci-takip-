import {AdminYksResultsSection} from './AdminYksResultsSection';
import {ExamCandidatePicker} from './ExamCandidatePicker';
import {ExamPageNavigation,ExamReviewNavigation} from './ExamReviewNavigation';
import {examReviewPage,paginateExamItems,type ExamReviewFilter} from '../../utils/examReviewPagination';
import {buildExamStudentOptions,parseExamStudentOptions,selectableExamStudent,type ExamStudentOption} from '../../utils/examStudentOptions';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AlertTriangle, Check, FileSpreadsheet, FileText, Loader2, Pencil, Save, ShieldCheck, Upload, X} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import type {
  ExamResultExcelPreview,
  ExamResultExcelPreviewRow,
  ExamResultImportMetadata,
  ExamResultImportSummary,
  ExamResultPdfPreview,
  ExamResultPdfPreviewRow,
  ExamResultReviewRow,
  ExamSubjectKey,
  ExamSubjectScores,
  ParsedExamExcelRow,
} from '../../types';
import {extractExamPdfPagesInBrowser} from '../../utils/examPdfClient';
import {
  EXCEL_SUBJECT_KEYS,
  analyzeOkulistikExcel,
  parseOkulistikExcelWithMapping,
  type ExamExcelAnalysis,
  type ExamExcelColumnOption,
  type ExamExcelMapping,
  type ExamExcelSubjectColumnMapping,
} from '../../utils/okulistikExcelParser';
import {
  hasCompleteExamExcelMapping,
  shouldShowExamExcelMappingEditor,
  shouldShowExamExcelMappingEditButton,
} from '../../utils/examExcelMapping';
import {validateExamImportFile} from '../../utils/examImportFileValidation';
import {uploadPdfToSignedUrl} from './uploadPdfToSignedUrl';

const EXAM_SUBJECT_COLUMNS: Array<{key: ExamSubjectKey; label: string}> = [
  {key: 'turkish', label: 'Türkçe'},
  {key: 'social', label: 'Sosyal'},
  {key: 'religion', label: 'Din Kültürü'},
  {key: 'english', label: 'İngilizce'},
  {key: 'math', label: 'Matematik'},
  {key: 'science', label: 'Fen'},
];
type ExamMatchTarget={kind:'excel'|'pdf';key:number;label:string;selectedId?:string}|{kind:'review';key:string;label:string;selectedId?:string};

function responseError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload
    && typeof payload.error === 'string') return payload.error;
  return fallback;
}

function withCorrectedField(fields: string[] | undefined, field: string): string[] {
  const set = new Set([...(fields ?? []), field]);
  return Array.from(set).sort();
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

import {adminSchoolRequest,parseAdminDirectory} from '../../utils/adminSchoolManagement';

type ExamStudent=ExamStudentOption;
export const AdminExamResultsView: React.FC<{hideYks?:boolean;scopedStudents?:boolean}> = ({hideYks=false,scopedStudents=false}) => {
  if(!hideYks)return <ExamEntry scopedStudents={scopedStudents} hideYks={false}/>;
  return <MiddleSchoolEntry/>;
};

function MiddleSchoolEntry(){
  const [roster,setRoster]=useState<ExamStudent[]|null>(null);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    void adminSchoolRequest('admin-school-directory','MIDDLE_SCHOOL',{kind:'STUDENTS'},c.signal)
      .then(result=>parseAdminDirectory(result,'MIDDLE_SCHOOL','STUDENTS'))
      .then(data=>{
        if(c.signal.aborted)return;
        if(data.students.length!==data.studentCount){
          setError('Ortaokul öğrenci listesinin tamamı alınamadı. Eksik listeyle eşleştirme yapılamaz.');
          return;
        }
        setRoster(buildExamStudentOptions(data.students));
      }).catch(()=>{if(!c.signal.aborted)setError('Ortaokul öğrenci listesi alınamadı.');});
    return ()=>c.abort();
  },[revision]);
  if(error)return <div role="alert">{error} <button type="button" onClick={()=>{setError('');setRevision(r=>r+1);}}>Tekrar dene</button></div>;
  if(!roster)return <p role="status">Ortaokul öğrencileri yükleniyor…</p>;
  return <ExamEntry hideYks roster={roster}/>;
}

const ExamEntry:React.FC<{hideYks:boolean;roster?:ExamStudent[];scopedStudents?:boolean}>=({hideYks,roster,scopedStudents=false})=>{
  const {currentUser, studentProfiles, users, classes = []} = useApp();
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileChangeRequestRef = useRef(0);
  const [parsedExcelRows, setParsedExcelRows] = useState<ParsedExamExcelRow[] | null>(null);
  const [excelPreview, setExcelPreview] = useState<ExamResultExcelPreview | null>(null);
  const [excelPreviewMetadata, setExcelPreviewMetadata] = useState<{title: string; examDate: string} | null>(null);
  const [originalExcelPreviewRows, setOriginalExcelPreviewRows] = useState<
    ParsedExamExcelRow[] | ExamResultExcelPreviewRow[] | null
  >(null);
  const [pdfPreview, setPdfPreview] = useState<ExamResultPdfPreview | null>(null);
  const [originalPdfPreviewRows, setOriginalPdfPreviewRows] = useState<ExamResultPdfPreviewRow[] | null>(null);
  const [pdfPreviewFileKey, setPdfPreviewFileKey] = useState<string | null>(null);
  const [pdfSourceSha256, setPdfSourceSha256] = useState<string | null>(null);
  const [excelAnalysis, setExcelAnalysis] = useState<ExamExcelAnalysis | null>(null);
  const [excelMapping, setExcelMapping] = useState<ExamExcelMapping | null>(null);
  const [excelMappingIssues, setExcelMappingIssues] = useState<string[]>([]);
  const [showExcelMapping, setShowExcelMapping] = useState(false);
  const [reviewRows, setReviewRows] = useState<ExamResultReviewRow[]>([]);
  const [examImports, setExamImports] = useState<ExamResultImportMetadata[]>([]);
  const [loadingExamImports, setLoadingExamImports] = useState(true);
  const [editingImportId, setEditingImportId] = useState<string | null>(null);
  const [metadataTitle, setMetadataTitle] = useState('');
  const [metadataDate, setMetadataDate] = useState('');
  const [savingMetadata, setSavingMetadata] = useState(false);
  const [metadataError, setMetadataError] = useState('');
  const [activeTab, setActiveTab] = useState<'enter' | 'edit'>('enter');
  const [selectedStudents, setSelectedStudents] = useState<Record<string, string>>({});
  const [loadingReview, setLoadingReview] = useState(true);
  const [parsingExcel, setParsingExcel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [excelDirty, setExcelDirty] = useState(false);
  const [pdfDirty, setPdfDirty] = useState(false);
  const [stageStudentOptions, setStageStudentOptions] = useState<ExamStudentOption[]>([]);
  const [excelFilter,setExcelFilter]=useState<ExamReviewFilter>('all'),[pdfFilter,setPdfFilter]=useState<ExamReviewFilter>('all');
  const [excelPage,setExcelPage]=useState(0),[pdfPage,setPdfPage]=useState(0),[reviewPage,setReviewPage]=useState(0);
  const [matchTarget,setMatchTarget]=useState<ExamMatchTarget|null>(null);

  const pdfFileKey = (selectedFile: File) =>
    `${selectedFile.name}|${selectedFile.size}|${selectedFile.lastModified}`;

  const students = useMemo(() => {
    if (scopedStudents) return stageStudentOptions;
    if (roster) return roster;
    if (!currentUser.organizationId) return [];
    const classById = new Map<string,{name:string;gradeLevel:number}>();
    for(const c of classes)if(c.organizationId===currentUser.organizationId&&c.isActive!==false)classById.set(c.id,{name:c.name,gradeLevel:c.gradeLevel});
    return buildExamStudentOptions(studentProfiles
      .filter((student) => student.organizationId === currentUser.organizationId)
      .flatMap((student) => {
        const user = users.find((candidate) => candidate.id === student.userId
          && candidate.organizationId === currentUser.organizationId
          && candidate.isActive);
        const studentClass=student.classId?classById.get(student.classId):undefined;
        return user ? [{id:student.id,name:user.fullName,className:studentClass?.name,gradeLevel:studentClass?.gradeLevel,studentNumber:student.studentNumber}] : [];
      }));
  }, [currentUser.organizationId,roster,studentProfiles,users,classes,scopedStudents,stageStudentOptions]);
  const studentsById=useMemo(()=>new Map<string,ExamStudentOption>(students.map((s:ExamStudentOption)=>[s.id,s] as const)),[students]);
  const matchLabel=(id:string|undefined,name?:string)=>id?(studentsById.get(id)?.label??name??'Eşleşen aday listede yok'):'Eşleşmedi / İnceleme';

  useEffect(() => {
    if (!scopedStudents) return;
    const controller = new AbortController();
    void fetch('/api/exam-results?action=candidates', {credentials: 'same-origin', signal: controller.signal})
      .then(async response => {
        const payload = await response.json();
        if (!response.ok || !payload.success || !Array.isArray(payload.data)) {
          throw new Error(responseError(payload, 'Kademe öğrenci listesi alınamadı.'));
        }
        if (!controller.signal.aborted) {
          setStageStudentOptions(parseExamStudentOptions(payload.data));
        }
      }).catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Kademe öğrenci listesi alınamadı.');
      });
    return () => controller.abort();
  }, [scopedStudents]);

  useEffect(() => {
    const controller = new AbortController();
    const loadReviewRows = async () => {
      setLoadingReview(true);
      setError('');
      try {
        const response = await fetch('/api/exam-results?action=review', {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        const payload = await response.json() as {
          success?: boolean;
          data?: ExamResultReviewRow[];
          error?: string;
        };
        if (!response.ok || payload.success !== true || !Array.isArray(payload.data)) {
          throw new Error(responseError(payload, 'Onay bekleyen sonuçlar alınamadı.'));
        }
        setReviewRows(payload.data);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === 'AbortError') return;
        setError(caught instanceof Error ? caught.message : 'Onay bekleyen sonuçlar alınamadı.');
      } finally {
        if (!controller.signal.aborted) setLoadingReview(false);
      }
    };
    void loadReviewRows();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadExamImports = async () => {
      setLoadingExamImports(true);
      setMetadataError('');
      try {
        const response = await fetch('/api/exam-results?action=imports', {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        const payload = await response.json() as {
          success?: boolean;
          data?: ExamResultImportMetadata[];
          error?: string;
        };
        if (!response.ok || payload.success !== true || !Array.isArray(payload.data)) {
          throw new Error(responseError(payload, 'Kayıtlı denemeler alınamadı.'));
        }
        setExamImports(payload.data);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === 'AbortError') return;
        setMetadataError(caught instanceof Error ? caught.message : 'Kayıtlı denemeler alınamadı.');
      } finally {
        if (!controller.signal.aborted) setLoadingExamImports(false);
      }
    };
    void loadExamImports();
    return () => controller.abort();
  }, []);

  if (currentUser.role !== 'INSTITUTE_ADMIN') return null;

  const resetPreviewNavigation=()=>{setExcelPage(0);setPdfPage(0);setExcelFilter('all');setPdfFilter('all');setMatchTarget(null);};
  const clearImportForm = () => {
    resetPreviewNavigation();
    if (fileInputRef.current) fileInputRef.current.value = '';
    setTitle('');
    setExamDate('');
    setFile(null);
    setParsedExcelRows(null);
    setExcelPreview(null);
    setExcelPreviewMetadata(null);
    setOriginalExcelPreviewRows(null);
    setPdfPreview(null);
    setOriginalPdfPreviewRows(null);
    setPdfPreviewFileKey(null);
    setPdfSourceSha256(null);
    setExcelAnalysis(null);
    setExcelMapping(null);
    setExcelMappingIssues([]);
    setShowExcelMapping(false);
    setExcelDirty(false);
    setPdfDirty(false);
  };

  const recomputeExcelCounts = (rows: ExamResultExcelPreviewRow[]) => {
    const included = rows.filter((row) => !row.excluded);
    return {
      matchedCount: included.filter((row) => row.matchedStudentId).length,
      pendingCount: included.filter((row) => !row.matchedStudentId).length,
      excludedCount: rows.length - included.length,
    };
  };

  const recomputePdfCounts = (rows: ExamResultPdfPreviewRow[]) => {
    const included = rows.filter((row) => !row.excluded);
    return {
      matchedCount: included.filter((row) => row.matchedStudentId).length,
      pendingCount: included.filter((row) => !row.matchedStudentId).length,
      excludedCount: rows.length - included.length,
    };
  };

  const markExcelRowDirty = (updater: (rows: ExamResultExcelPreviewRow[]) => ExamResultExcelPreviewRow[]) => {
    setExcelPreview((current) => {
      if (!current) return current;
      const rows = updater(current.rows);
      return {...current, rows, ...recomputeExcelCounts(rows)};
    });
    setExcelDirty(true);
  };

  const updateExcelScore = (
    rowNumber: number,
    key: ExamSubjectKey,
    field: keyof ExamSubjectScores,
    value: number | undefined,
  ) => {
    markExcelRowDirty((rows) => rows.map((row) => {
      const score = row.subjects[key];
      if (row.rowNumber !== rowNumber || !score) return row;
      return {
        ...row,
        manuallyCorrected: true,
        correctedFields: withCorrectedField(row.correctedFields, `${key}.${field}`),
        subjects: {...row.subjects, [key]: {...score, [field]: value}},
      };
    }));
  };

  const markPdfRowDirty = (updater: (rows: ExamResultPdfPreviewRow[]) => ExamResultPdfPreviewRow[]) => {
    setPdfPreview((current) => {
      if (!current) return current;
      const rows = updater(current.rows);
      return {...current, rows, ...recomputePdfCounts(rows)};
    });
    setPdfDirty(true);
    const input = document.getElementById('exam-results-file') as HTMLInputElement | null;
    if (input) input.value = '';
  };

  const chooseMatch=(id:string|undefined)=>{
    const target=matchTarget;
    if(!target)return;
    const matched=selectableExamStudent(students,id);
    if(id&&!matched)return;
    setMatchTarget(null);
    if(target.selectedId===id)return;
    if(target.kind==='review'){
      if(reviewRows.some(row=>row.id===target.key))setSelectedStudents(current=>({...current,[target.key]:matched?.id||''}));
      return;
    }
    if(target.kind==='excel')markExcelRowDirty(rows=>rows.map(row=>row.rowNumber!==target.key?row:({
      ...row,matchedStudentId:matched?.id,matchedStudentName:matched?.name,manuallyCorrected:true,
      correctedFields:withCorrectedField(row.correctedFields,'matchedStudentId')
    })));
    else markPdfRowDirty(rows=>rows.map(row=>row.index!==target.key?row:({
      ...row,matchedStudentId:matched?.id,matchedStudentName:matched?.name,manuallyCorrected:true,
      correctedFields:withCorrectedField(row.correctedFields,'matchedStudentId')
    })));
  };

  const refreshReviewRows = async () => {
    const reviewResponse = await fetch('/api/exam-results?action=review', {
      credentials: 'same-origin',
    });
    const reviewPayload = await reviewResponse.json() as {
      success?: boolean;
      data?: ExamResultReviewRow[];
      error?: string;
    };
    if (!reviewResponse.ok || reviewPayload.success !== true || !Array.isArray(reviewPayload.data)) {
      throw new Error(responseError(reviewPayload, 'Onay kuyruğu yenilenemedi.'));
    }
    setReviewRows(reviewPayload.data);
  };

  const requestExcelPreview = async (
    rows: ParsedExamExcelRow[],
    examTitle: string,
    selectedExamDate: string,
  ): Promise<ExamResultExcelPreview> => {
    const response = await fetch('/api/exam-results', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        action: 'preview-excel',
        title: examTitle,
        examDate: selectedExamDate,
        rows,
      }),
    });
    const payload = await response.json() as {
      success?: boolean;
      data?: ExamResultExcelPreview;
      error?: string;
    };
    if (!response.ok || payload.success !== true
      || !payload.data?.previewToken || !Array.isArray(payload.data.rows)) {
      throw new Error(responseError(payload, 'Excel önizlemesi oluşturulamadı.'));
    }
    return payload.data;
  };

  const selectedExcelSheet = useMemo(() => {
    if (!excelAnalysis || !excelMapping?.sheetName) return undefined;
    return excelAnalysis.sheets.find((sheet) => sheet.sheetName === excelMapping.sheetName);
  }, [excelAnalysis, excelMapping?.sheetName]);
  const hasUnambiguousAutoMapping = Boolean(
    excelAnalysis?.selectedSheetName === excelMapping?.sheetName
    && selectedExcelSheet?.compatible
    && hasCompleteExamExcelMapping(excelMapping),
  );
  const excelMetadataComplete = Boolean(title.trim() && examDate);
  const excelPreviewMetadataDirty = Boolean(excelPreview && excelPreviewMetadata && (
    excelPreviewMetadata.title !== title.trim()
    || excelPreviewMetadata.examDate !== examDate
  ));
  const isExcelFile = file?.name.toLowerCase().endsWith('.xlsx');
  const excelPageInfo=useMemo(()=>examReviewPage(excelPreview?.rows??[],excelFilter,excelPage,true),[excelPreview?.rows,excelFilter,excelPage]);
  const pdfPageInfo=useMemo(()=>examReviewPage(pdfPreview?.rows??[],pdfFilter,pdfPage),[pdfPreview?.rows,pdfFilter,pdfPage]);
  const reviewPageInfo=useMemo(()=>paginateExamItems(reviewRows,reviewPage),[reviewRows,reviewPage]);
  const excelPreviewRowsForDisplay=excelPageInfo.items;

  const validateExcelMapping = (mapping: ExamExcelMapping | null): string[] => {
    if (!mapping) return ['Excel sütun eşleştirmesi seçilmedi.'];
    const issues: string[] = [];
    if (!mapping.sheetName) issues.push('Lütfen kullanılacak çalışma sayfasını seçin.');
    if (!mapping.studentNumberColumn) issues.push('Öğrenci numarası sütununu seçin.');
    if (!mapping.studentNameColumn) issues.push('Öğrenci adı sütununu seçin.');
    EXCEL_SUBJECT_KEYS.forEach((key) => {
      const subject = mapping.subjects[key];
      const hasCombined = typeof subject?.combined === 'number';
      const hasSplit = typeof subject?.correct === 'number' && typeof subject?.incorrect === 'number';
      if (!hasCombined && !hasSplit) {
        const label = EXAM_SUBJECT_COLUMNS.find((item) => item.key === key)?.label || key;
        issues.push(`${label} için doğru/yanlış sütunlarını seçin (ayrı D/Y veya birleşik D/Y).`);
      }
    });
    return issues;
  };

  const applyExcelSheetSelection = (sheetName: string) => {
    if (!excelAnalysis) return;
    const sheet = excelAnalysis.sheets.find((candidate) => candidate.sheetName === sheetName);
    const suggested = sheet?.suggestedMapping
      ? JSON.parse(JSON.stringify(sheet.suggestedMapping)) as ExamExcelMapping
      : {
          sheetName,
          headerRow: 1,
          headerHeight: 1,
          studentNumberColumn: undefined,
          studentNameColumn: undefined,
          classNameColumn: undefined,
          subjects: EXCEL_SUBJECT_KEYS.reduce((acc, key) => ({...acc, [key]: {}}), {} as Record<ExamSubjectKey, ExamExcelSubjectColumnMapping>),
        } satisfies ExamExcelMapping;
    setExcelMapping(suggested);
    setExcelMappingIssues(validateExcelMapping(suggested));
    setShowExcelMapping(true);
    setParsedExcelRows(null);
    setExcelPreview(null);
    setExcelPreviewMetadata(null);
    setOriginalExcelPreviewRows(null);
    setExcelDirty(false);
  };

  const updateExcelMapping = (updater: (current: ExamExcelMapping) => ExamExcelMapping) => {
    setExcelMapping((current) => {
      if (!current) return current;
      const next = updater(current);
      setExcelMappingIssues(validateExcelMapping(next));
      return next;
    });
    setParsedExcelRows(null);
    setExcelPreview(null);
    setExcelPreviewMetadata(null);
    setOriginalExcelPreviewRows(null);
    setExcelDirty(false);
  };

  const handleFileChange = async (selectedFile: File | null) => {
    const requestId = ++fileChangeRequestRef.current;
    // Metadata detected or entered for the previous file must not carry to another import.
    const initialTitle = file ? '' : title.trim();
    const initialDate = file ? '' : examDate;
    setTitle(initialTitle);
    setExamDate(initialDate);
    resetPreviewNavigation();
    setFile(selectedFile);
    setParsedExcelRows(null);
    setExcelPreview(null);
    setExcelPreviewMetadata(null);
    setOriginalExcelPreviewRows(null);
    setPdfPreview(null);
    setOriginalPdfPreviewRows(null);
    setPdfPreviewFileKey(null);
    setPdfSourceSha256(null);
    setExcelAnalysis(null);
    setExcelMapping(null);
    setExcelMappingIssues([]);
    setShowExcelMapping(false);
    setExcelDirty(false);
    setPdfDirty(false);
    setError('');
    setNotice('');
    setBusy(false);
    setParsingExcel(false);
    if (!selectedFile) return;

    const isExcel = selectedFile.name.toLowerCase().endsWith('.xlsx');
    const isPdf = selectedFile.name.toLowerCase().endsWith('.pdf');
    if (isExcel) setParsingExcel(true);
    const validation = await validateExamImportFile(selectedFile);
    if (requestId !== fileChangeRequestRef.current) return;
    if (validation.valid === false) {
      setError(`Dosya reddedildi: ${validation.reason}`);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setParsingExcel(false);
      return;
    }
    if (isPdf) {
      setNotice('PDF dosyası seçildi. "PDF’yi önizle" ile sonuçları kontrol edin; hiçbir kalıcı kayıt oluşturulmadan önce önizleme gösterilir.');
      setParsingExcel(false);
      return;
    }
    if (!isExcel) {
      setParsingExcel(false);
      return;
    }

    setParsingExcel(true);
    try {
      const buffer = await selectedFile.arrayBuffer();
      if (requestId !== fileChangeRequestRef.current) return;
      const analysis = await analyzeOkulistikExcel(buffer);
      if (requestId !== fileChangeRequestRef.current) return;
      setExcelAnalysis(analysis);
      const compatibleSheets = analysis.sheets.filter((sheet) => sheet.compatible);
      const preferredSheet = analysis.selectedSheetName
        || (compatibleSheets.length === 1 ? compatibleSheets[0].sheetName : undefined)
        || compatibleSheets[0]?.sheetName
        || analysis.sheets[0]?.sheetName;
      if (preferredSheet) {
        const sheet = analysis.sheets.find((candidate) => candidate.sheetName === preferredSheet);
        const suggested = sheet?.suggestedMapping
          ? JSON.parse(JSON.stringify(sheet.suggestedMapping)) as ExamExcelMapping
          : {
              sheetName: preferredSheet,
              headerRow: 1,
              headerHeight: 1,
              studentNumberColumn: undefined,
              studentNameColumn: undefined,
              classNameColumn: undefined,
              subjects: EXCEL_SUBJECT_KEYS.reduce((acc, key) => ({...acc, [key]: {}}), {} as Record<ExamSubjectKey, ExamExcelSubjectColumnMapping>),
            } satisfies ExamExcelMapping;
        const mappingIssues = validateExcelMapping(suggested);
        const isUnambiguousAutoMapping = compatibleSheets.length === 1
          && analysis.selectedSheetName === preferredSheet
          && sheet?.compatible === true
          && hasCompleteExamExcelMapping(suggested)
          && mappingIssues.length === 0;
        let previewReady = false;
        setExcelMapping(suggested);
        setExcelMappingIssues(mappingIssues);
        setShowExcelMapping(!isUnambiguousAutoMapping);

        // Metadata is optional during preview. Only an unambiguous table mapping is required.
        if (sheet?.suggestedMapping && isUnambiguousAutoMapping) {
          try {
            const parsed = await parseOkulistikExcelWithMapping(buffer, suggested);
            if (requestId !== fileChangeRequestRef.current) return;
            setParsedExcelRows(parsed.rows);
            const detectedTitle = initialTitle || parsed.detectedExamName?.trim() || '';
            const detectedDate = initialDate || parsed.detectedExamDate || '';
            if (detectedTitle) setTitle(detectedTitle);
            if (detectedDate) setExamDate(detectedDate);
            setBusy(true);
            try {
              const preview = await requestExcelPreview(parsed.rows, detectedTitle, detectedDate);
              if (requestId !== fileChangeRequestRef.current) return;
              setExcelPreview(preview);
              setExcelPreviewMetadata({title: detectedTitle, examDate: detectedDate});
              setOriginalExcelPreviewRows(parsed.rows);
              setPdfPreview(null);
              setOriginalPdfPreviewRows(null);
              previewReady = true;
            } catch (caught) {
              if (requestId === fileChangeRequestRef.current) {
                setError(caught instanceof Error ? caught.message : 'Excel önizlemesi oluşturulamadı.');
              }
            } finally {
              if (requestId === fileChangeRequestRef.current) setBusy(false);
            }
          } catch (caught) {
            if (requestId !== fileChangeRequestRef.current) return;
            setParsedExcelRows(null);
            setShowExcelMapping(true);
            setError(caught instanceof Error
              ? caught.message
              : 'Excel sütunları otomatik eşleştirilemedi. Lütfen eşleştirmeyi kontrol edin.');
          }
        }

        if (compatibleSheets.length > 1) {
          setNotice('Birden fazla uygun çalışma sayfası algılandı. Lütfen kullanılacak sayfayı ve sütun eşleştirmesini kontrol edin; önizleme sırasında kalıcı kayıt oluşturulmaz.');
        } else if (previewReady) {
          setNotice('Excel önizlemesi hazır. Öğrenci eşleşmelerini kontrol edin; kaydetmeden önce hiçbir sonuç kalıcı olarak yazılmaz.');
        } else if (!isUnambiguousAutoMapping) {
          setNotice('Excel dosyası otomatik olarak tam algılanamadı. Lütfen sayfa ve sütun eşleştirmesini seçip önizleyin. Belirsiz alanlar tahmin edilmez.');
        }
      } else {
        setNotice('Excel dosyasında analiz edilebilir sayfa bulunamadı.');
      }
    } catch (caught) {
      if (requestId !== fileChangeRequestRef.current) return;
      setParsedExcelRows(null);
      setExcelPreview(null);
      setExcelPreviewMetadata(null);
      setOriginalExcelPreviewRows(null);
      setExcelAnalysis(null);
      setExcelMapping(null);
      setExcelMappingIssues([]);
      setShowExcelMapping(false);
      // Seçilen dosyayı bağlam için koru, ancak aynı dosyanın yeniden seçilebilmesi için input değerini sıfırla.
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError(caught instanceof Error ? caught.message : 'Excel dosyası analiz edilemedi. Dosya geçerliyse lütfen yeniden deneyin.');
    } finally {
      if (requestId === fileChangeRequestRef.current) setParsingExcel(false);
    }
  };

  const submitImportFile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || parsingExcel || (isExcelFile && excelPreview && !error)) return;
    setError('');
    setNotice('');
    if (!file) {
      setError('PDF veya Excel dosyası seçilmelidir.');
      return;
    }
    const requestId = fileChangeRequestRef.current;
    const isExcel = file.name.toLowerCase().endsWith('.xlsx');
    setBusy(true);
    const validation = await validateExamImportFile(file);
    if (requestId !== fileChangeRequestRef.current) return;
    if (validation.valid === false) {
      setError(`Dosya reddedildi: ${validation.reason}`);
      setBusy(false);
      return;
    }

    try {
      if (isExcel) {
        if (!excelAnalysis || !excelMapping) {
          setError('Excel dosyası analiz edilmedi. Lütfen dosyayı yeniden seçin.');
          return;
        }
        const mappingIssues = validateExcelMapping(excelMapping);
        setExcelMappingIssues(mappingIssues);
        if (mappingIssues.length > 0) {
          setError('Excel önizlemesi için sütun eşleştirmesini tamamlayın. Belirsiz alanlar tahmin edilmez.');
          return;
        }

        let parsedRows: ParsedExamExcelRow[];
        let previewTitle = title.trim();
        let previewExamDate = examDate;
        try {
          if (parsedExcelRows) {
            parsedRows = parsedExcelRows;
          } else {
            const parsed = await parseOkulistikExcelWithMapping(await file.arrayBuffer(), excelMapping);
            parsedRows = parsed.rows;
            // Keep admin-edited title/date; only fill empty fields from source if detected.
            if (!previewTitle && parsed.detectedExamName) {
              previewTitle = parsed.detectedExamName.trim();
              setTitle(previewTitle);
            }
            if (!previewExamDate && parsed.detectedExamDate) {
              previewExamDate = parsed.detectedExamDate;
              setExamDate(previewExamDate);
            }
          }
        } catch (caught) {
          setParsedExcelRows(null);
          setExcelPreview(null);
          setExcelPreviewMetadata(null);
          setOriginalExcelPreviewRows(null);
          throw caught instanceof Error
            ? caught
            : new Error('Excel dosyası seçilen eşleştirmeyle okunamadı. Lütfen sütunları kontrol edin.');
        }

        const preview = await requestExcelPreview(parsedRows, previewTitle, previewExamDate);
        setParsedExcelRows(parsedRows);
        setExcelPreview(preview);
        setExcelPreviewMetadata({title: previewTitle, examDate: previewExamDate});
        setExcelDirty(false);
        setOriginalExcelPreviewRows(parsedRows);
        setPdfPreview(null);
        setOriginalPdfPreviewRows(null);
        setNotice(previewTitle && previewExamDate
          ? 'Excel önizlemesi hazır. Sınav adı, tarih, sütun eşleştirmesi ve öğrenci eşleşmelerini kontrol edip kaydedin. Bu aşamada kalıcı kayıt oluşturulmaz.'
          : 'Excel önizlemesi hazır. Eksik deneme adı veya sınav tarihi kaydetmeden önce doldurulmalıdır; bu aşamada kalıcı kayıt oluşturulmaz.');
        return;
      }

      const pdfBytes = await file.arrayBuffer();
      const pdfSha256 = await sha256Hex(pdfBytes);
      const pages = await extractExamPdfPagesInBrowser(pdfBytes);
      const previewRequest = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'preview-pdf',
          title: title.trim() || undefined,
          examDate: examDate || undefined,
          pages,
          pdfSha256,
        }),
      });
      const previewPayload = await previewRequest.json() as {
        success?: boolean;
        data?: ExamResultPdfPreview;
        error?: string;
      };
      if (!previewRequest.ok || previewPayload.success !== true
        || !previewPayload.data || !Array.isArray(previewPayload.data.rows)) {
        throw new Error(responseError(previewPayload, 'PDF önizlemesi oluşturulamadı.'));
      }
      const preview = previewPayload.data;
      setPdfPreview(preview);
      setOriginalPdfPreviewRows(preview.rows);
      setPdfSourceSha256(pdfSha256);
      setPdfPreviewFileKey(pdfFileKey(file));
      setPdfDirty(false);
      if (!title.trim() && preview.detectedExamName) setTitle(preview.detectedExamName);
      if (!examDate && preview.detectedExamDate) setExamDate(preview.detectedExamDate);
      const missingFields = [
        !(title.trim() || preview.detectedExamName?.trim()) && 'deneme adı',
        !(examDate || preview.detectedExamDate) && 'sınav tarihi',
      ].filter(Boolean);
      if (missingFields.length) {
        setNotice(`PDF önizlemesi hazır. Eksik bilgi: ${missingFields.join(' ve ')}. Bilgileri tamamlayıp dosyayı yeniden önizleyin.`);
      } else {
        setNotice('PDF önizlemesi hazır. Hiçbir dosya Storage’a yüklenmedi ve veritabanına kayıt oluşturulmadı. Gerekirse eşleştirme ve doğru/yanlış değerlerini düzeltebilir, hatalı satırları hariç tutabilirsiniz. Düzeltme yaptıktan sonra sunucu doğrulaması gerekir.');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Dosya önizlemesi oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const revalidatePdfPreview = async (): Promise<ExamResultPdfPreview | null> => {
    if (!pdfPreview?.previewToken || !originalPdfPreviewRows) return null;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'revalidate-pdf',
          importId: (pdfPreview as {importId?: string}).importId,
          previewToken: pdfPreview.previewToken,
          title: title.trim() || pdfPreview.detectedExamName || 'PDF Deneme',
          examDate: examDate || pdfPreview.detectedExamDate || '1970-01-01',
          rows: pdfPreview.rows,
          originalRows: originalPdfPreviewRows,
          pdfSha256: pdfSourceSha256,
        }),
      });
      const payload = await response.json() as {success?: boolean; data?: ExamResultPdfPreview; error?: string};
      if (!response.ok || payload.success !== true || !payload.data) {
        throw new Error(responseError(payload, 'PDF düzeltmeleri sunucuda doğrulanamadı.'));
      }
      setPdfPreview(payload.data);
      setOriginalPdfPreviewRows(payload.data.rows);
      setPdfDirty(false);
      setNotice('Düzeltmeler sunucuda doğrulandı ve önizleme yeniden imzalandı. Artık kontrol edip kaydedebilirsiniz.');
      return payload.data;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'PDF düzeltmeleri doğrulanamadı.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const confirmAndSavePdf = async () => {
    if (!file || !pdfPreview || !originalPdfPreviewRows) return;
    if (pdfDirty) {
      setError('Düzeltme yaptığınız satırlar kaydedilmeden önce sunucuda doğrulanmalıdır. "Düzeltmeleri doğrula" adımını tamamlayın.');
      return;
    }
    if (pdfPreviewFileKey !== pdfFileKey(file)) {
      setPdfPreview(null);
      setOriginalPdfPreviewRows(null);
      setPdfPreviewFileKey(null);
      setError('Seçili dosya değiştiği için PDF önizlemesi geçersiz oldu. Lütfen dosyayı yeniden önizleyin.');
      return;
    }
    if (!title.trim() || !examDate) {
      setError('Kaydetmeden önce deneme adı ve sınav tarihini kontrol edin.');
      return;
    }
    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    const requestId = fileChangeRequestRef.current;
    setBusy(true);
    const validation = await validateExamImportFile(file);
    if (requestId !== fileChangeRequestRef.current) return;
    if (!isPdf || validation.valid === false) {
      setError(validation.valid === false
        ? `PDF dosyası reddedildi: ${validation.reason}`
        : 'Yalnızca PDF dosyası kaydedilebilir.');
      setBusy(false);
      return;
    }

    setError('');
    setNotice('');
    try {
      const uploadRequest = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'request-upload'}),
      });
      const uploadPayload = await uploadRequest.json() as {
        success?: boolean;
        data?: {importId: string; uploadUrl: string};
        error?: string;
      };
      if (!uploadRequest.ok || uploadPayload.success !== true
        || !uploadPayload.data?.importId || !uploadPayload.data.uploadUrl) {
        throw new Error(responseError(uploadPayload, 'PDF yükleme bağlantısı alınamadı.'));
      }

      let processBody: Record<string, unknown> = {
        action: 'process',
        importId: uploadPayload.data.importId,
        title: title.trim(),
        examDate,
        pdfSha256: pdfSourceSha256,
        previewToken: pdfPreview.previewToken,
      };

      const hasManualState = pdfPreview.rows.some((row) => row.manuallyCorrected || row.excluded);
      if (hasManualState) {
        if (!pdfPreview.previewToken) {
          throw new Error('Düzeltilmiş PDF önizlemesi için sunucu doğrulaması gerekli.');
        }
        // Rebind corrected preview to the concrete upload importId and obtain a corrected signed token for it.
        const revalidateResponse = await fetch('/api/exam-results', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            action: 'revalidate-pdf',
            importId: uploadPayload.data.importId,
            previewToken: pdfPreview.previewToken,
            title: title.trim(),
            examDate,
            rows: pdfPreview.rows,
            originalRows: originalPdfPreviewRows,
            pdfSha256: pdfSourceSha256,
          }),
        });
        const revalidatePayload = await revalidateResponse.json() as {success?: boolean; data?: ExamResultPdfPreview; error?: string};
        if (!revalidateResponse.ok || revalidatePayload.success !== true || !revalidatePayload.data?.previewToken) {
          throw new Error(responseError(revalidatePayload, 'Düzeltilmiş PDF önizlemesi kayda hazırlanamadı.'));
        }
        setPdfPreview(revalidatePayload.data);
        setOriginalPdfPreviewRows(revalidatePayload.data.rows);
        setPdfDirty(false);
        processBody = {
          ...processBody,
          previewToken: revalidatePayload.data.previewToken,
          rows: revalidatePayload.data.rows,
        };
      }

      await uploadPdfToSignedUrl(uploadPayload.data.uploadUrl, file);

      const processRequest = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(processBody),
      });
      const processPayload = await processRequest.json() as {
        success?: boolean;
        data?: ExamResultImportSummary;
        error?: string;
      };
      if (!processRequest.ok || processPayload.success !== true || !processPayload.data) {
        throw new Error(responseError(processPayload, 'PDF sonuçları işlenemedi.'));
      }

      setNotice(`${processPayload.data.matchedCount} öğrencinin sonucu eşleştirilip kaydedildi. `
        + `${processPayload.data.pendingCount} öğrenci yönetici onayı bekliyor.`);
      clearImportForm();
      await refreshReviewRows();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'PDF sonuçları kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const requestExcelRevalidation = async (
    preview: ExamResultExcelPreview,
    originalRows: ParsedExamExcelRow[] | ExamResultExcelPreviewRow[],
  ): Promise<ExamResultExcelPreview> => {
    const response = await fetch('/api/exam-results', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        action: 'revalidate-excel',
        previewToken: preview.previewToken,
        title: title.trim(),
        examDate,
        rows: preview.rows,
        originalRows,
      }),
    });
    const payload = await response.json() as {success?: boolean; data?: ExamResultExcelPreview; error?: string};
    if (!response.ok || payload.success !== true || !payload.data?.previewToken || !Array.isArray(payload.data.rows)) {
      throw new Error(responseError(payload, 'Excel önizlemesi sunucuda doğrulanamadı.'));
    }
    return payload.data;
  };

  const applyExcelRevalidation = (preview: ExamResultExcelPreview, originalRows: ParsedExamExcelRow[] | ExamResultExcelPreviewRow[]) => {
    setExcelPreview(preview);
    setExcelPreviewMetadata({title: title.trim(), examDate});
    setOriginalExcelPreviewRows(preview.corrected ? preview.rows : originalRows);
    setExcelDirty(false);
  };

  const revalidateExcelPreview = async () => {
    if (!excelPreview || !originalExcelPreviewRows) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const preview = await requestExcelRevalidation(excelPreview, originalExcelPreviewRows);
      applyExcelRevalidation(preview, originalExcelPreviewRows);
      setNotice('Excel düzeltmeleri sunucuda doğrulandı ve önizleme yeniden imzalandı.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Excel düzeltmeleri doğrulanamadı.');
    } finally {
      setBusy(false);
    }
  };

  const saveExcelPreview = async () => {
    if (!excelPreview || !parsedExcelRows || !originalExcelPreviewRows || !excelMetadataComplete || excelDirty || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const preview = excelPreviewMetadataDirty
        ? await requestExcelRevalidation(excelPreview, originalExcelPreviewRows)
        : excelPreview;
      if (excelPreviewMetadataDirty) applyExcelRevalidation(preview, originalExcelPreviewRows);
      const response = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'process-excel',
          previewToken: preview.previewToken,
          title: title.trim(),
          examDate,
          rows: preview.corrected ? preview.rows : parsedExcelRows,
        }),
      });
      const payload = await response.json() as {
        success?: boolean;
        data?: ExamResultImportSummary;
        error?: string;
      };
      if (!response.ok || payload.success !== true || !payload.data) {
        throw new Error(responseError(payload, 'Excel sonuçları kaydedilemedi.'));
      }
      setNotice(`${payload.data.matchedCount} öğrencinin sonucu kaydedildi. `
        + `${payload.data.pendingCount} öğrenci yönetici onayı bekliyor.`);
      clearImportForm();
      await refreshReviewRows();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Excel sonuçları kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const approveRow = async (row: ExamResultReviewRow) => {
    const studentId = selectedStudents[row.id];
    if (!selectableExamStudent(students, studentId)) {
      setError('Onaylamak için ayırt edilebilen yetkili bir öğrenci eşleştirin.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'approve', rowId: row.id, studentId}),
      });
      const payload = await response.json() as {success?: boolean; error?: string};
      if (!response.ok || payload.success !== true) {
        throw new Error(responseError(payload, 'Öğrenci eşleştirmesi onaylanamadı.'));
      }
      setReviewRows((current) => current.filter((candidate) => candidate.id !== row.id));
      setSelectedStudents((current) => {
        const next = {...current};
        delete next[row.id];
        return next;
      });
      setNotice(`${row.studentLabel} öğrencisi eşleştirilip sonucu kaydedildi.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Öğrenci eşleştirmesi onaylanamadı.');
    } finally {
      setBusy(false);
    }
  };

  const beginMetadataEdit = (examImport: ExamResultImportMetadata) => {
    setEditingImportId(examImport.importId);
    setMetadataTitle(examImport.title);
    setMetadataDate(examImport.examDate);
    setMetadataError('');
  };

  const cancelMetadataEdit = () => {
    setEditingImportId(null);
    setMetadataTitle('');
    setMetadataDate('');
    setMetadataError('');
  };

  const saveMetadataEdit = async (importId: string) => {
    setSavingMetadata(true);
    setMetadataError('');
    setNotice('');
    try {
      const response = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'update-metadata',
          importId,
          title: metadataTitle,
          examDate: metadataDate,
        }),
      });
      const payload = await response.json() as {
        success?: boolean;
        data?: ExamResultImportMetadata;
        error?: string;
      };
      if (!response.ok || payload.success !== true || !payload.data) {
        throw new Error(responseError(payload, 'Deneme bilgileri güncellenemedi.'));
      }
      const updatedMetadata = payload.data;
      setExamImports((current) => current.map((examImport) =>
        examImport.importId === importId ? {...examImport, ...updatedMetadata} : examImport));
      setEditingImportId(null);
      setNotice('Deneme adı ve tarihi güncellendi; sonuç verileri korundu.');
    } catch (caught) {
      setMetadataError(caught instanceof Error ? caught.message : 'Deneme bilgileri güncellenemedi.');
    } finally {
      setSavingMetadata(false);
    }
  };

  return (
    <section className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      {!hideYks&&<AdminYksResultsSection embedded/>}
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600">Yönetici araçları</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Deneme Sonuçları</h1>
        <p className="mt-2 text-sm text-slate-600">PDF veya desteklenen Excel sonuç dosyalarındaki öğrenci ve ders sonuçları işlenir; eşleşmeyen öğrenciler onayınıza sunulur.</p>
      </header>

      <div role="tablist" aria-label="Deneme sonuçları işlemleri" className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 sm:inline-grid sm:w-auto">
        <button
          type="button"
          role="tab"
          id="exam-results-enter-tab"
          aria-selected={activeTab === 'enter'}
          aria-controls="exam-results-enter-panel"
          onClick={() => setActiveTab('enter')}
          className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${activeTab === 'enter' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
        >
          Deneme Sonucu Gir
        </button>
        <button
          type="button"
          role="tab"
          id="exam-results-edit-tab"
          aria-selected={activeTab === 'edit'}
          aria-controls="exam-results-edit-panel"
          onClick={() => setActiveTab('edit')}
          className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${activeTab === 'edit' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
        >
          Deneme Sonuçlarını Düzenle
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {activeTab === 'edit' ? (
        <section id="exam-results-edit-panel" role="tabpanel" aria-labelledby="exam-results-edit-tab" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <header>
            <h2 id="exam-metadata-heading" className="font-semibold text-slate-900">Kayıtlı denemeler</h2>
            <p className="mt-1 text-sm text-slate-600">Yalnızca deneme adı ve sınav tarihi düzenlenebilir. Öğrenci sonuçları ve eşleştirmeler korunur.</p>
          </header>
          {metadataError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{metadataError}</p>}
          {loadingExamImports ? (
            <p role="status" className="text-sm text-slate-500">Kayıtlı denemeler yükleniyor…</p>
          ) : examImports.length === 0 ? (
            <p className="text-sm text-slate-500">Düzenlenebilir kayıtlı deneme yok.</p>
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(12rem,2fr)_repeat(3,minmax(7rem,1fr))_auto] gap-3 border-b border-slate-200 py-2 text-xs font-semibold text-slate-500 sm:grid">
                <span>Deneme adı</span>
                <span>Sınav tarihi</span>
                <span>Yüklenme tarihi</span>
                <span>Kayıtlı öğrenci</span>
                <span className="sr-only">İşlem</span>
              </div>
              <ul className="divide-y divide-slate-100" aria-label="Sınav tarihine göre sıralanmış denemeler">
                {[...examImports]
                  .sort((left, right) => right.examDate.localeCompare(left.examDate)
                    || (right.uploadedAt ?? '').localeCompare(left.uploadedAt ?? ''))
                  .map((examImport) => {
                    const isEditing = editingImportId === examImport.importId;
                    return (
                      <li key={examImport.importId} className="grid gap-3 py-4 sm:grid-cols-[minmax(12rem,2fr)_repeat(3,minmax(7rem,1fr))_auto] sm:items-center">
                        <div className="min-w-0">
                          {isEditing ? (
                            <label className="block text-xs font-medium text-slate-700">
                              Deneme adı
                              <input
                                aria-label={`${examImport.title} deneme adı`}
                                value={metadataTitle}
                                onChange={(event) => setMetadataTitle(event.target.value)}
                                maxLength={120}
                                disabled={savingMetadata}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              />
                            </label>
                          ) : (
                            <>
                              <span className="block text-xs text-slate-500 sm:hidden">Deneme adı</span>
                              <p className="truncate font-medium text-slate-900" title={examImport.title}>{examImport.title}</p>
                            </>
                          )}
                        </div>
                        <div>
                          {isEditing ? (
                            <label className="block text-xs font-medium text-slate-700">
                              Sınav tarihi
                              <input
                                aria-label={`${examImport.title} sınav tarihi`}
                                type="date"
                                value={metadataDate}
                                onChange={(event) => setMetadataDate(event.target.value)}
                                disabled={savingMetadata}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              />
                            </label>
                          ) : (
                            <p className="text-sm text-slate-700">
                              <span className="block text-xs text-slate-500 sm:hidden">Sınav tarihi</span>
                              {new Date(`${examImport.examDate}T00:00:00`).toLocaleDateString('tr-TR')}
                            </p>
                          )}
                        </div>
                        <p className="text-sm text-slate-700">
                          <span className="block text-xs text-slate-500 sm:hidden">Yüklenme tarihi</span>
                          {examImport.uploadedAt
                            ? new Date(examImport.uploadedAt).toLocaleDateString('tr-TR')
                            : '—'}
                        </p>
                        <p className="text-sm text-slate-700">
                          <span className="block text-xs text-slate-500 sm:hidden">Kayıtlı öğrenci</span>
                          {examImport.registeredStudentCount ?? 0} öğrenci
                        </p>
                        {isEditing ? (
                          <div className="flex gap-2 sm:justify-end">
                            <button
                              type="button"
                              onClick={() => void saveMetadataEdit(examImport.importId)}
                              disabled={savingMetadata || !metadataTitle.trim() || !metadataDate
                                || (metadataTitle.trim() === examImport.title && metadataDate === examImport.examDate)}
                              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                            >
                              <Save className="h-4 w-4" /> Kaydet
                            </button>
                            <button
                              type="button"
                              onClick={cancelMetadataEdit}
                              disabled={savingMetadata}
                              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700"
                            >
                              <X className="h-4 w-4" /> İptal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => beginMetadataEdit(examImport)}
                            disabled={editingImportId !== null}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
                          >
                            <Pencil className="h-4 w-4" /> Düzenle
                          </button>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </>
          )}
        </section>
      ) : (
        <div id="exam-results-enter-panel" role="tabpanel" aria-labelledby="exam-results-enter-tab" className="space-y-5">

      <form onSubmit={submitImportFile} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Upload className="h-4 w-4" /> Toplu deneme sonucu yükle</h2>
        <p className="text-sm text-slate-600">PDF ile Okulistik ve desteklenen diğer Excel (.xlsx) sonuç biçimleri kullanılabilir. Dosya seçilince Excel otomatik analiz edilir ve önizleme hazırlanır; bu aşamada dosya Storage’a yüklenmez ve veritabanına kayıt oluşturulmaz. Kalıcı içe aktarma yalnızca “Kontrol et ve kaydet” ile başlatılır. Yalnızca doğru/yanlış sayıları alınır; net ve puan alanları kullanılmaz.</p>
        <label htmlFor="exam-results-file" className="block text-sm font-medium text-slate-700">
          Sınav PDF veya Excel dosyası (en fazla 20 MB)
          <input ref={fileInputRef} id="exam-results-file" type="file" disabled={busy || parsingExcel} accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx" onChange={(event) => {
            void handleFileChange(event.target.files?.[0] || null);
          }} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        {file && <p className="text-xs text-slate-600">Seçilen dosya: <span className="font-medium text-slate-900">{file.name}</span></p>}
        {parsingExcel && <p role="status" className="text-sm text-slate-600">Excel dosyası okunuyor…</p>}
        {busy && file?.name.toLowerCase().endsWith('.pdf') && !pdfPreview && <p role="status" className="text-sm text-slate-600">PDF okunuyor ve önizleme hazırlanıyor… Bu aşamada kalıcı kayıt oluşturulmaz.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Deneme adı
            <input value={title} disabled={busy || parsingExcel} onChange={(event) => {
              setTitle(event.target.value);
              setPdfPreview(null);
              setOriginalPdfPreviewRows(null);
              setPdfPreviewFileKey(null);
            }} maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="PDF/Excel’den algılanabilir veya siz girebilirsiniz" />
            {((isExcelFile && excelPreview) || pdfPreview) && !title.trim() && (
              <span className="mt-1 block text-xs font-normal text-slate-600">Kaydetmek için deneme adını girin.</span>
            )}
          </label>
          <label className="text-sm font-medium text-slate-700">
            Sınav tarihi
            <input type="date" value={examDate} disabled={busy || parsingExcel} onChange={(event) => {
              setExamDate(event.target.value);
              setPdfPreview(null);
              setOriginalPdfPreviewRows(null);
              setPdfPreviewFileKey(null);
            }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            {((isExcelFile && excelPreview) || pdfPreview) && !examDate && (
              <span className="mt-1 block text-xs font-normal text-slate-600">Kaydetmek için sınav tarihini seçin.</span>
            )}
          </label>
        </div>

        {file?.name.toLowerCase().endsWith('.xlsx') && excelAnalysis && excelMapping && (
          <fieldset disabled={busy || parsingExcel} className="contents">
            {shouldShowExamExcelMappingEditButton(
              excelMapping,
              showExcelMapping,
              hasUnambiguousAutoMapping,
            ) && (
              <button
                type="button"
                onClick={() => setShowExcelMapping(true)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
              >
                Sütun eşleştirmesini düzenle
              </button>
            )}
            {shouldShowExamExcelMappingEditor(
              excelMapping,
              showExcelMapping,
              hasUnambiguousAutoMapping,
            ) && (
          <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-labelledby="excel-mapping-heading">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="excel-mapping-heading" className="font-semibold text-slate-900">Excel sütun eşleştirme (önizleme öncesi)</h3>
                <p className="mt-1 text-xs text-slate-600">Sayfa ve sütunları kontrol edin. Sınıf sütunu yoksa boş bırakabilirsiniz; öğrenci yalnızca okul numarası ve ad-soyad birlikte eşleştiğinde otomatik bağlanır. Belirsiz alanlar tahmin edilmez. Bu adım veritabanına veya Storage’a yazmaz.</p>
              </div>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            </div>

            {(excelAnalysis.issues.length > 0 || selectedExcelSheet?.warnings?.length) && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <ul className="list-disc space-y-1 pl-5">
                  {excelAnalysis.issues.map((issue) => <li key={issue}>{issue}</li>)}
                  {(selectedExcelSheet?.warnings || []).map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Çalışma sayfası
                <select
                  value={excelMapping.sheetName}
                  onChange={(event) => applyExcelSheetSelection(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {excelAnalysis.sheets.map((sheet) => (
                    <option key={sheet.sheetName} value={sheet.sheetName}>
                      {sheet.sheetName}{sheet.compatible ? '' : ' (manuel eşleştirme gerekebilir)'}
                    </option>
                  ))}
                </select>
              </label>
              <p className="self-end text-xs text-slate-500">Sınav adı ve tarih form alanlarından doğrulanır/düzenlenir. Birden fazla uygun sayfa varsa seçim zorunludur.</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {([
                ['studentNumberColumn', 'Öğrenci numarası sütunu'],
                ['studentNameColumn', 'Öğrenci adı sütunu'],
                ['classNameColumn', 'Sınıf sütunu'],
              ] as const).map(([field, label]) => (
                <label key={field} className="text-sm font-medium text-slate-700">
                  {label}
                  <select
                    value={excelMapping[field] ?? ''}
                    onChange={(event) => {
                      const value = event.target.value ? Number(event.target.value) : undefined;
                      updateExcelMapping((current) => ({...current, [field]: value}));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="">{field === 'classNameColumn' ? 'Sınıf sütunu yok' : 'Seçin'}</option>
                    {(selectedExcelSheet?.columnOptions || []).map((option) => (
                      <option key={option.column} value={option.column}>{option.column}. {option.label}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">Ders ve doğru/yanlış sütunları</h4>
              <p className="text-xs text-slate-600">Her ders için ayrı D/Y sütunlarını veya birleşik D/Y sütununu seçin. Başlıkta açık soru sayısı varsa bilgi amaçlı gösterilir; tahmin edilmez. Kayıt, mevcut sistemle uyumlu ders eşleştirmesiyle yapılır.</p>
              <div className="grid gap-3 lg:grid-cols-2">
                {EXAM_SUBJECT_COLUMNS.map(({key, label}) => {
                  const subject = excelMapping.subjects[key] || {};
                  const mode: 'split' | 'combined' = typeof subject.combined === 'number' && typeof subject.correct !== 'number' && typeof subject.incorrect !== 'number'
                    ? 'combined' : 'split';
                  const options = selectedExcelSheet?.columnOptions || [];
                  return (
                    <div key={key} className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">{label}</p>
                        {subject.detectedQuestionCount ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">Algılanan soru sayısı: {subject.detectedQuestionCount}</span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">Soru sayısı başlıkta açık değil</span>
                        )}
                      </div>
                      <label className="mt-2 block text-xs font-medium text-slate-700">
                        Alan biçimi
                        <select
                          value={mode}
                          onChange={(event) => {
                            const nextMode = event.target.value as 'split' | 'combined';
                            updateExcelMapping((current) => ({
                              ...current,
                              subjects: {
                                ...current.subjects,
                                [key]: nextMode === 'combined'
                                  ? {combined: current.subjects[key]?.combined, detectedQuestionCount: current.subjects[key]?.detectedQuestionCount}
                                  : {correct: current.subjects[key]?.correct, incorrect: current.subjects[key]?.incorrect, detectedQuestionCount: current.subjects[key]?.detectedQuestionCount},
                              },
                            }));
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                        >
                          <option value="split">Ayrı Doğru / Yanlış sütunları</option>
                          <option value="combined">Birleşik D/Y sütunu</option>
                        </select>
                      </label>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {mode === 'combined' ? (
                          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                            Birleşik D/Y sütunu
                            <select
                              value={subject.combined ?? ''}
                              onChange={(event) => {
                                const value = event.target.value ? Number(event.target.value) : undefined;
                                updateExcelMapping((current) => ({
                                  ...current,
                                  subjects: {
                                    ...current.subjects,
                                    [key]: {combined: value, detectedQuestionCount: current.subjects[key]?.detectedQuestionCount},
                                  },
                                }));
                              }}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                            >
                              <option value="">Seçin</option>
                              {options.map((option) => <option key={option.column} value={option.column}>{option.column}. {option.label}</option>)}
                            </select>
                          </label>
                        ) : (
                          <>
                            <label className="text-xs font-medium text-slate-700">
                              Doğru sütunu
                              <select
                                value={subject.correct ?? ''}
                                onChange={(event) => {
                                  const value = event.target.value ? Number(event.target.value) : undefined;
                                  updateExcelMapping((current) => ({
                                    ...current,
                                    subjects: {
                                      ...current.subjects,
                                      [key]: {...current.subjects[key], correct: value, combined: undefined},
                                    },
                                  }));
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                              >
                                <option value="">Seçin</option>
                                {options.map((option) => <option key={option.column} value={option.column}>{option.column}. {option.label}</option>)}
                              </select>
                            </label>
                            <label className="text-xs font-medium text-slate-700">
                              Yanlış sütunu
                              <select
                                value={subject.incorrect ?? ''}
                                onChange={(event) => {
                                  const value = event.target.value ? Number(event.target.value) : undefined;
                                  updateExcelMapping((current) => ({
                                    ...current,
                                    subjects: {
                                      ...current.subjects,
                                      [key]: {...current.subjects[key], incorrect: value, combined: undefined},
                                    },
                                  }));
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                              >
                                <option value="">Seçin</option>
                                {options.map((option) => <option key={option.column} value={option.column}>{option.column}. {option.label}</option>)}
                              </select>
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {excelMappingIssues.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-medium">Önizleme öncesi çözülmesi gereken alanlar (tahmin edilmez):</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {excelMappingIssues.map((issue) => <li key={issue}>{issue}</li>)}
                </ul>
              </div>
            )}
          </section>
            )}
          </fieldset>
        )}

        {(!isExcelFile || !excelPreview || error) && <button type="submit" disabled={busy || parsingExcel || !file} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> İşleniyor…</> : file?.name.toLowerCase().endsWith('.xlsx')
            ? <><FileSpreadsheet className="h-4 w-4" /> {excelPreview ? 'Excel’i yeniden önizle' : 'Excel’i önizle'}</>
            : <><FileText className="h-4 w-4" /> PDF’yi önizle</>}
        </button>}
        {file?.name.toLowerCase().endsWith('.pdf') && <p className="text-xs text-slate-500">“PDF’yi önizle” dosyayı yalnızca tarayıcınızda okur ve sunucudan salt okunur önizleme alır; Storage yüklemesi ve veritabanı kaydı yapılmaz. Kalıcı içe aktarma yalnızca aşağıdaki ayrı onay adımıyla başlar.</p>}
      </form>

      {excelPreview && (
        <section className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-5" aria-labelledby="excel-preview-heading">
          <header>
            <h2 id="excel-preview-heading" className="flex items-center gap-2 font-semibold text-slate-900">
              <FileSpreadsheet className="h-4 w-4" /> Excel içeriği ve eşleştirme önizlemesi
            </h2>
            <div className="mt-2 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
              <p><span className="font-medium text-slate-900">Sınav adı:</span> {title.trim() || '—'}</p>
              <p><span className="font-medium text-slate-900">Sınav tarihi:</span> {examDate ? new Date(`${examDate}T00:00:00`).toLocaleDateString('tr-TR') : '—'}</p>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {excelPreview.rows.length} satır · {excelPreview.matchedCount} eşleşti · {excelPreview.pendingCount} inceleme bekliyor · {excelPreview.excludedCount ?? 0} hariç tutuldu
            </p>
            <p className="mt-1 text-sm text-slate-700">
              Başarıyla eşleşenler toplu kaydedilir; eşleşmeyenler aşağıda ayrı listelenir ve kaydetmeden önce manuel eşleştirilebilir.
            </p>
            <p className="mt-1 text-xs text-slate-500">Bu önizleme kalıcı kayıt oluşturmaz. Manuel düzeltmeler sunucuda yeniden doğrulanır ve imzalı önizleme ile kaydedilir. Hariç tutulan satırlar öğrenci sonucu oluşturmaz; denetim amacıyla EXCLUDED durumunda saklanır.</p>
            {excelDirty && <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">Düzeltme yaptınız. Kaydetmeden önce <strong>Düzeltmeleri doğrula</strong> adımı gerekir.</p>}
          </header>
          <ExamReviewNavigation info={excelPageInfo} filter={excelFilter} onFilter={v=>{setExcelFilter(v);setExcelPage(0);}} onPage={setExcelPage} label="Excel sonuçları" disabled={busy}/>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-[1400px] w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="p-2">Satır</th>
                  <th className="p-2">Öğrenci No</th>
                  <th className="p-2">Ad Soyad</th>
                  <th className="p-2">Sınıf</th>
                  {EXAM_SUBJECT_COLUMNS.map((subject) => <th key={subject.key} className="p-2">{subject.label} D / Y / Soru</th>)}
                  <th className="p-2">Eşleşme</th>
                  <th className="p-2">Durum</th>
                </tr>
              </thead>
              <tbody>
                {excelPreviewRowsForDisplay.map(({row, rowIndex, group}, displayIndex) => (
                  <React.Fragment key={`${row.rowNumber}-${row.studentNumber}`}>
                    {(displayIndex === 0 || excelPreviewRowsForDisplay[displayIndex - 1]?.group !== group) && (
                      <tr className="border-t border-slate-200 bg-slate-100">
                        <th colSpan={EXAM_SUBJECT_COLUMNS.length + 6} className="p-2 text-left font-semibold text-slate-800">
                          {group === 'matched'
                            ? `Otomatik eşleşen öğrenciler (${excelPageInfo.counts[group]})`
                            : group === 'unmatched'
                              ? `Manuel eşleştirme gereken öğrenciler (${excelPageInfo.counts[group]})`
                              : `Kayda dahil edilmeyen öğrenciler (${excelPageInfo.counts[group]})`}
                        </th>
                      </tr>
                    )}
                  <tr key={`${row.rowNumber}-${row.studentNumber}`} className={`border-t border-slate-100 ${row.excluded ? 'bg-slate-100/70 text-slate-500' : ''}`}>
                    <td className="p-2">{row.rowNumber}</td>
                    <td className="p-2">{row.studentNumber}</td>
                    <td className="p-2">
                      {row.studentName}
                      {row.manuallyCorrected && <span className="ml-2 inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">Düzeltilmiş</span>}
                    </td>
                    <td className="p-2">{row.className}</td>
                    {EXAM_SUBJECT_COLUMNS.map((subject) => {
                      const score = row.subjects[subject.key];
                      if (!score) {
                        return <td key={subject.key} className="p-2 text-xs text-slate-500">Sonuç yok</td>;
                      }
                      return (
                        <td key={subject.key} className="p-2">
                          <div className="flex items-center gap-1">
                            <input aria-label={`${row.studentNumber} ${subject.label} doğru`} type="number" min={0} value={score.correct}
                              onChange={(e) => {
                                const value = Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0);
                                updateExcelScore(row.rowNumber, subject.key, 'correct', value);
                              }}
                              className="w-14 rounded border border-slate-300 px-1 py-0.5" disabled={busy || row.excluded} />
                            <span>/</span>
                            <input aria-label={`${row.studentNumber} ${subject.label} yanlış`} type="number" min={0} value={score.incorrect}
                              onChange={(e) => {
                                const value = Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0);
                                updateExcelScore(row.rowNumber, subject.key, 'incorrect', value);
                              }}
                              className="w-14 rounded border border-slate-300 px-1 py-0.5" disabled={busy || row.excluded} />
                            <span>/</span>
                            <input aria-label={`${row.studentNumber} ${subject.label} soru sayısı`} type="number" min={1} value={score.questionCount ?? ''}
                              placeholder="—"
                              onChange={(e) => {
                                const raw = e.target.value;
                                const value = raw === '' ? undefined : Math.max(1, Number.parseInt(raw, 10) || 1);
                                updateExcelScore(row.rowNumber, subject.key, 'questionCount', value);
                              }}
                              className="w-14 rounded border border-slate-300 px-1 py-0.5" disabled={busy || row.excluded} />
                          </div>
                        </td>
                      );
                    })}
                    <td className="p-2">
                      <button type="button" aria-label={`${row.studentNumber} öğrenci eşleştirmesi`} disabled={busy||row.excluded}
                        onClick={()=>setMatchTarget({kind:'excel',key:row.rowNumber,label:row.studentNumber,selectedId:row.matchedStudentId})}
                        className="w-48 break-words rounded border border-slate-300 bg-white px-2 py-2 text-left disabled:opacity-50">
                        {matchLabel(row.matchedStudentId,row.matchedStudentName)}
                      </button>
                    </td>
                    <td className="p-2">
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" checked={row.excluded === true} disabled={busy}
                          onChange={(e) => {
                            const excluded = e.target.checked;
                            markExcelRowDirty((rows) => rows.map((r, i) => i !== rowIndex ? r : ({
                              ...r,
                              excluded,
                              manuallyCorrected: true,
                              correctedFields: withCorrectedField(r.correctedFields, 'excluded'),
                            })));
                          }} />
                        <span>Kayda dahil etme</span>
                      </label>
                      {(row.manuallyCorrected || row.excluded) && (
                        <input
                          aria-label={`${row.studentNumber} düzeltme nedeni`}
                          type="text"
                          value={row.correctionReason ?? ''}
                          onChange={(e) => markExcelRowDirty((rows) => rows.map((r, i) => i !== rowIndex ? r : ({
                            ...r,
                            correctionReason: e.target.value.slice(0, 500),
                          })))}
                          placeholder="Düzeltme nedeni"
                          className="mt-2 w-48 rounded border border-slate-300 px-2 py-1"
                          disabled={busy}
                        />
                      )}
                      {row.warning && <p className="mt-1 text-[11px] text-amber-700">{row.warning}</p>}
                    </td>
                  </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={() => void revalidateExcelPreview()} disabled={busy || !excelDirty} className="inline-flex items-center gap-2 rounded-lg border border-blue-700 bg-white px-4 py-2 text-sm font-semibold text-blue-800 disabled:opacity-50">
              <ShieldCheck className="h-4 w-4" /> Düzeltmeleri doğrula
            </button>
            <button type="button" onClick={() => void saveExcelPreview()} disabled={busy || excelDirty || !excelMetadataComplete} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Kaydediliyor…</> : <><Check className="h-4 w-4" /> Kontrol et ve kaydet</>}
            </button>
          </div>
          <p className="text-xs text-slate-500">Manuel düzeltmeler (öğrenci eşleştirmesi, doğru/yanlış, soru sayısı, hariç tutma) kaydedilmeden önce sunucuda doğrulanır; kayıtta denetim bilgisi saklanır. Hariç tutulan satırlar öğrenci sonucu oluşturmaz; denetim amacıyla EXCLUDED durumunda saklanır.</p>
        </section>
      )}

      {pdfPreview && (
        <section className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-5" aria-labelledby="pdf-preview-heading">
          <header>
            <h2 id="pdf-preview-heading" className="flex items-center gap-2 font-semibold text-slate-900">
              <FileText className="h-4 w-4" /> PDF içeriği ve eşleştirme önizlemesi
            </h2>
            <div className="mt-2 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
              <p><span className="font-medium text-slate-900">Sınav adı:</span> {title.trim() || pdfPreview.detectedExamName || '—'}</p>
              <p><span className="font-medium text-slate-900">Sınav tarihi:</span> {(examDate || pdfPreview.detectedExamDate) ? new Date(`${examDate || pdfPreview.detectedExamDate}T00:00:00`).toLocaleDateString('tr-TR') : '—'}</p>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {pdfPreview.rows.length} satır · {pdfPreview.matchedCount} eşleşti · {pdfPreview.pendingCount} inceleme bekliyor · {pdfPreview.excludedCount ?? 0} hariç tutuldu
            </p>
            <p className="mt-1 text-xs text-slate-500">Önizleme kalıcı kayıt oluşturmaz. Manuel düzeltmeler sunucuda yeniden doğrulanır ve imzalı önizleme ile kaydedilir. Hariç tutulan satırlar öğrenci sonucu oluşturmaz; denetim amacıyla EXCLUDED durumunda saklanır. Orijinal (düzeltmesiz) kayıtta sunucu PDF’yi depodan yeniden işler.</p>
            {pdfDirty && <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">Düzeltme yaptınız. Kaydetmeden önce <strong>Düzeltmeleri doğrula</strong> adımı gerekir.</p>}
          </header>
          <ExamReviewNavigation info={pdfPageInfo} filter={pdfFilter} onFilter={v=>{setPdfFilter(v);setPdfPage(0);}} onPage={setPdfPage} label="PDF sonuçları" disabled={busy}/>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-[1400px] w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="p-2">#</th>
                  <th className="p-2">Öğrenci No</th>
                  <th className="p-2">Ad Soyad</th>
                  <th className="p-2">Etiket</th>
                  {pdfPreview.rows[0]?.subjects.map((subject) => <th key={subject.subjectId} className="p-2">{subject.subjectName} D / Y / Soru</th>)}
                  <th className="p-2">Eşleşme</th>
                  <th className="p-2">Durum</th>
                </tr>
              </thead>
              <tbody>
                {pdfPageInfo.items.map(({row,rowIndex}) => (
                  <tr key={`${row.index}-${row.studentLabel}`} className={`border-t border-slate-100 ${row.excluded ? 'bg-slate-100/70 text-slate-500' : ''}`}>
                    <td className="p-2">{row.index}</td>
                    <td className="p-2">{row.studentNumber || '—'}</td>
                    <td className="p-2">
                      {row.studentName}
                      {row.manuallyCorrected && <span className="ml-2 inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">Düzeltilmiş</span>}
                    </td>
                    <td className="p-2">{row.studentLabel}</td>
                    {row.subjects.map((subject, si) => (
                      <td key={subject.subjectId} className="p-2">
                        <div className="flex items-center gap-1">
                          <input aria-label={`${row.studentLabel} ${subject.subjectName} doğru`} type="number" min={0} value={subject.correct}
                            onChange={(e) => {
                              const value = Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0);
                              markPdfRowDirty((rows) => rows.map((r, i) => i !== rowIndex ? r : ({
                                ...r,
                                manuallyCorrected: true,
                                correctedFields: withCorrectedField(r.correctedFields, `${subject.subjectId}.correct`),
                                subjects: r.subjects.map((s, idx) => idx === si ? {...s, correct: value} : s),
                              })));
                            }}
                            className="w-14 rounded border border-slate-300 px-1 py-0.5" disabled={busy || row.excluded} />
                          <span>/</span>
                          <input aria-label={`${row.studentLabel} ${subject.subjectName} yanlış`} type="number" min={0} value={subject.incorrect}
                            onChange={(e) => {
                              const value = Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0);
                              markPdfRowDirty((rows) => rows.map((r, i) => i !== rowIndex ? r : ({
                                ...r,
                                manuallyCorrected: true,
                                correctedFields: withCorrectedField(r.correctedFields, `${subject.subjectId}.incorrect`),
                                subjects: r.subjects.map((s, idx) => idx === si ? {...s, incorrect: value} : s),
                              })));
                            }}
                            className="w-14 rounded border border-slate-300 px-1 py-0.5" disabled={busy || row.excluded} />
                          <span>/</span>
                          <input aria-label={`${row.studentLabel} ${subject.subjectName} soru sayısı`} type="number" min={1} value={subject.questionCount ?? ''}
                            placeholder="—"
                            onChange={(e) => {
                              const raw = e.target.value;
                              const value = raw === '' ? undefined : Math.max(1, Number.parseInt(raw, 10) || 1);
                              markPdfRowDirty((rows) => rows.map((r, i) => i !== rowIndex ? r : ({
                                ...r,
                                manuallyCorrected: true,
                                correctedFields: withCorrectedField(r.correctedFields, `${subject.subjectId}.questionCount`),
                                subjects: r.subjects.map((s, idx) => idx === si ? {
                                  ...s,
                                  ...(value ? {questionCount: value} : {questionCount: undefined}),
                                } : s),
                              })));
                            }}
                            className="w-14 rounded border border-slate-300 px-1 py-0.5" disabled={busy || row.excluded} />
                        </div>
                      </td>
                    ))}
                    <td className="p-2">
                      <button type="button" aria-label={`${row.studentLabel} öğrenci eşleştirmesi`} disabled={busy||row.excluded}
                        onClick={()=>setMatchTarget({kind:'pdf',key:row.index,label:row.studentLabel,selectedId:row.matchedStudentId})}
                        className="w-48 break-words rounded border border-slate-300 bg-white px-2 py-2 text-left disabled:opacity-50">
                        {matchLabel(row.matchedStudentId,row.matchedStudentName)}
                      </button>
                    </td>
                    <td className="p-2">
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" checked={row.excluded === true} disabled={busy}
                          onChange={(e) => {
                            const excluded = e.target.checked;
                            markPdfRowDirty((rows) => rows.map((r, i) => i !== rowIndex ? r : ({
                              ...r,
                              excluded,
                              manuallyCorrected: true,
                              correctedFields: withCorrectedField(r.correctedFields, 'excluded'),
                            })));
                          }} />
                        <span>Kayda dahil etme</span>
                      </label>
                      {row.warning && <p className="mt-1 text-[11px] text-amber-700">{row.warning}</p>}
                      {(row.manuallyCorrected || row.excluded) && (
                        <input
                          aria-label={`${row.studentLabel} düzeltme nedeni`}
                          type="text"
                          value={row.correctionReason ?? ''}
                          onChange={(e) => markPdfRowDirty((rows) => rows.map((r, i) => i !== rowIndex ? r : ({
                            ...r,
                            correctionReason: e.target.value.slice(0, 500),
                          })))}
                          placeholder="Düzeltme nedeni"
                          className="mt-2 w-48 rounded border border-slate-300 px-2 py-1"
                          disabled={busy}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={() => void revalidatePdfPreview()} disabled={busy || !pdfDirty || !pdfPreview.previewToken} className="inline-flex items-center gap-2 rounded-lg border border-blue-700 bg-white px-4 py-2 text-sm font-semibold text-blue-800 disabled:opacity-50">
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Doğrulanıyor…</> : <><ShieldCheck className="h-4 w-4" /> Düzeltmeleri doğrula</>}
            </button>
            <button type="button" onClick={() => void confirmAndSavePdf()} disabled={busy || !file || pdfDirty || !title.trim() || !examDate} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Kaydediliyor…</> : <><Check className="h-4 w-4" /> Kontrol et ve kaydet</>}
            </button>
          </div>
          <p className="text-xs text-slate-600">Düzeltme yaptığınız satırlar sunucuda doğrulanıp imzalanmadan kaydedilemez. Manuel değişiklikler denetim amacıyla saklanır; hariç tutulan satırlar öğrenci sonucu oluşturmaz, yalnızca EXCLUDED denetim durumunda saklanır.</p>
        </section>
      )}

      <section className="space-y-3" aria-labelledby="exam-results-review-heading">
        <header>
          <h2 id="exam-results-review-heading" className="text-lg font-bold text-slate-900">Öğrenci eşleştirme onayı</h2>
          <p className="mt-1 text-sm text-slate-600">Sistemin eşleştiremediği satırları doğru öğrenci profiline bağlayın. Aynı adlar sınıf/şube ve gerektiğinde maskeli okul numarasıyla ayrılır; ayrıştırılamayan adaylar seçilemez.</p>
        </header>
        {!loadingReview&&reviewRows.length>0&&<ExamPageNavigation info={reviewPageInfo} onPage={setReviewPage} label="Onay kuyruğu" disabled={busy}/>}
        {loadingReview ? (
          <p role="status" className="text-sm text-slate-500">Onay kuyruğu yükleniyor…</p>
        ) : reviewRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">Onay bekleyen öğrenci eşleştirmesi yok.</div>
        ) : reviewPageInfo.items.map((row) => (
          <article key={row.id} className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
            <div className="flex items-start gap-3">
              <FileText className="mt-1 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <h3 className="font-semibold text-slate-900">{row.studentLabel}</h3>
                <p className="text-sm text-slate-600">{row.title} · {new Date(`${row.examDate}T00:00:00`).toLocaleDateString('tr-TR')}</p>
                <p className="mt-2 text-xs text-slate-600">{row.subjects.map((subject) => `${subject.subjectName}: ${subject.correct}D / ${subject.incorrect}Y`).join(' · ')}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1 text-sm font-medium text-slate-700">
                Eşleştirilecek öğrenci
                <button type="button" aria-label={`${row.studentLabel} öğrenci eşleştirmesi`} disabled={busy}
                  onClick={()=>setMatchTarget({kind:'review',key:row.id,label:row.studentLabel,selectedId:selectableExamStudent(students,selectedStudents[row.id])?.id})}
                  className="mt-1 w-full break-words rounded-lg border border-slate-300 bg-white px-3 py-2 text-left disabled:opacity-50">
                  {matchLabel(selectableExamStudent(students,selectedStudents[row.id])?.id)}
                </button>
              </div>
              <button type="button" onClick={() => void approveRow(row)} disabled={busy || !selectableExamStudent(students, selectedStudents[row.id])} className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                <Check className="h-4 w-4" /> Onayla ve kaydet
              </button>
            </div>
          </article>
        ))}
      </section>
        </div>
      )}
      {matchTarget&&activeTab==='enter'&&<ExamCandidatePicker students={students} label={matchTarget.label} selectedId={matchTarget.selectedId} onChoose={chooseMatch} onClose={()=>setMatchTarget(null)}/>}
    </section>
  );
};

