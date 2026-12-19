import {runAdminSchoolPreview} from './_lib/adminSchoolPreview.js';
import {isTeacherPortalPreviewEnabled} from './_lib/teacherPortalPreview.js';
import {verifiedPortalSessionUserId} from './_lib/portalSession.js';
import {requireSupabaseActor, withSupabaseActorRequest, SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';
import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {resolveAssessmentScope, stageAssessmentsEnabled} from './_lib/assessmentAccess.js';
import {withAssessmentRequest} from './_lib/assessmentRequest.js';
import {requireMiddleSchoolPortalAccess} from './_lib/middleSchoolPortalAccess.js';
import {
  approveExamResultImportRow,
  createExamResultUpload,
  ExamResultsRequestError,
  getStudentExamResultRankings,
  isExamResultsFeatureEnabled,
  listExamResultImports,
  listExamResultCandidates,
  listExamResultReviewRows,
  listStudentExamResults,
  previewExamResultExcel,
  previewExamResultPdf,
  processExamResultExcel,
  processExamResultPdf,
  revalidateExamResultExcelPreview,
  revalidateExamResultPdfPreview,
  updateExamResultImportMetadata,
} from './_lib/examResultsRepository.js';

type VercelRequest = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader?: (name: string, value: string) => void;
};
type RequestBody = {
  action?: unknown;
  studentId?: unknown;
  importId?: unknown;
  rowId?: unknown;
  title?: unknown;
  examDate?: unknown;
  rows?: unknown;
  originalRows?: unknown;
  previewToken?: unknown;
  pages?: unknown;
};

function parseBody(value: unknown): RequestBody | null {
  try {
    const body = typeof value === 'string' ? JSON.parse(value) : value;
    return body && typeof body === 'object' && !Array.isArray(body) ? body as RequestBody : null;
  } catch {
    return null;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader?.('Cache-Control', 'no-store');
  try {
    const sessionId = await verifiedPortalSessionUserId(req);
    if (!sessionId) return res.status(401).json({success: false, error: 'Oturum açmanız gerekiyor.'});
    return await withSupabaseActorRequest(async () => {
      // In opt-in staging, a teacher may only use the scoped /api/data exam result route.
      if (isTeacherPortalPreviewEnabled() && !(req.method==='GET' && req.query?.action==='status')) {
        const actor=await requireSupabaseActor(sessionId);
        if(actor.role!=='ADMIN')return res.status(403).json({success:false,error:'Kademe sınav panelini kullanın.'});
        // Legacy PDF/Excel is a middle-school-only workflow in the opt-in environment.
        const access=await runAdminSchoolPreview(sessionId,null,'admin-school-management-access',undefined);
        if(!('allowedLevels' in access)||!access.allowedLevels.includes('MIDDLE_SCHOOL'))return res.status(403).json({success:false,error:'Ortaokul sınav yetkisi gerekli.'});
      }
      if (stageAssessmentsEnabled()) {
        const actorId = await requireCompletedPasswordChange(req, res);
        if (!actorId) return;
        const scope = await resolveAssessmentScope(req, res, actorId);
        if (!scope) return;
        return withAssessmentRequest(scope, () => handleExamRequest(req, res, actorId));
      }
      if (!await requireMiddleSchoolPortalAccess(req, res, sessionId)) return;
      return handleExamRequest(req, res, sessionId);
    });
  } catch (error) {
    if (error instanceof ExamResultsRequestError) {
      return res.status(error.statusCode).json({success: false, error: error.message});
    }
    if (error instanceof SupabaseActorAuthenticationError) {
      return res.status(403).json({success: false, error: 'Bu işlem için etkin hesap yetkisi gerekir.'});
    }
    console.error('EXAM_RESULTS_REQUEST_FAILED', {
      method: req.method,
      name: error instanceof Error ? error.name : 'UnknownError',
    });
    return res.status(500).json({success: false, error: 'Deneme sonuçları şu anda alınamıyor.'});
  }
}

async function handleExamRequest(req: VercelRequest, res: VercelResponse, sessionId: string) {
      if (req.method === 'GET') {
        if (req.query?.action === 'status') {
          return res.status(200).json({success: true, data: {enabled: isExamResultsFeatureEnabled()}});
        }
        if (req.query?.action === 'imports') {
          const imports = await listExamResultImports(sessionId);
          return res.status(200).json({success: true, data: imports});
        }
        if (req.query?.action === 'review') {
          const reviewRows = await listExamResultReviewRows(sessionId);
          return res.status(200).json({success: true, data: reviewRows});
        }
        if (req.query?.action === 'candidates') {
          return res.status(200).json({success: true, data: await listExamResultCandidates(sessionId)});
        }
        if (req.query?.action === 'ranking') {
          const studentId = req.query.studentId;
          const importId = req.query.importId;
          if (Array.isArray(studentId) || Array.isArray(importId)) {
            return res.status(400).json({success: false, error: 'Sınav veya öğrenci seçimi geçersiz.'});
          }
          const rankings = await getStudentExamResultRankings(sessionId, studentId, importId);
          return res.status(200).json({success: true, data: rankings});
        }
        const studentId = req.query?.studentId;
        if (Array.isArray(studentId)) {
          return res.status(400).json({success: false, error: 'Öğrenci seçimi geçersiz.'});
        }
        const results = await listStudentExamResults(sessionId, studentId);
        return res.status(200).json({success: true, data: results});
      }

      if (req.method === 'POST') {
        const body = parseBody(req.body);
        if (!body) return res.status(400).json({success: false, error: 'İstek gövdesi geçerli değil.'});
        if (body.action === 'request-upload') {
          const upload = await createExamResultUpload(sessionId);
          return res.status(201).json({success: true, data: upload});
        }
        if (body.action === 'update-metadata') {
          const metadata = await updateExamResultImportMetadata(sessionId, {
            importId: body.importId,
            title: body.title,
            examDate: body.examDate,
          });
          return res.status(200).json({success: true, data: metadata});
        }
        if (body.action === 'process') {
          const result = await processExamResultPdf(sessionId, {
            importId: body.importId,
            title: body.title,
            examDate: body.examDate,
            previewToken: body.previewToken,
            rows: body.rows,
            pdfSha256: (body as {pdfSha256?: unknown}).pdfSha256,
          });
          return res.status(201).json({success: true, data: result});
        }
        if (body.action === 'preview-excel') {
          const result = await previewExamResultExcel(sessionId, {
            title: body.title,
            examDate: body.examDate,
            rows: body.rows,
          });
          return res.status(200).json({success: true, data: result});
        }
        if (body.action === 'revalidate-excel') {
          const result = await revalidateExamResultExcelPreview(sessionId, {
            previewToken: body.previewToken,
            title: body.title,
            examDate: body.examDate,
            rows: body.rows,
            originalRows: body.originalRows,
          });
          return res.status(200).json({success: true, data: result});
        }
        if (body.action === 'preview-pdf') {
          const result = await previewExamResultPdf(sessionId, {
            title: body.title,
            examDate: body.examDate,
            pages: body.pages,
            importId: body.importId,
            pdfSha256: (body as {pdfSha256?: unknown}).pdfSha256,
          });
          return res.status(200).json({success: true, data: result});
        }
        if (body.action === 'revalidate-pdf') {
          const result = await revalidateExamResultPdfPreview(sessionId, {
            importId: body.importId,
            previewToken: body.previewToken,
            title: body.title,
            examDate: body.examDate,
            rows: body.rows,
            pdfSha256: (body as {pdfSha256?: unknown}).pdfSha256,
            originalRows: body.originalRows,
          });
          return res.status(200).json({success: true, data: result});
        }
        if (body.action === 'process-excel') {
          const result = await processExamResultExcel(sessionId, {
            previewToken: body.previewToken,
            title: body.title,
            examDate: body.examDate,
            rows: body.rows,
          });
          return res.status(201).json({success: true, data: result});
        }
        if (body.action === 'approve') {
          const result = await approveExamResultImportRow(sessionId, body.rowId, body.studentId);
          return res.status(200).json({success: true, data: result});
        }
        return res.status(400).json({success: false, error: 'İşlem geçersiz.'});
      }

      res.setHeader?.('Allow', 'GET, POST');
      return res.status(405).json({success: false, error: 'Yalnızca GET ve POST desteklenir.'});
}


