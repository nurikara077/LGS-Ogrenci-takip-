import type JSZipArchive from 'jszip';

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const PDF_MIME_TYPE = 'application/pdf';

const XLSX_WORKBOOK_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';

export type ExamImportFileValidation =
  | {valid: true}
  | {valid: false; reason: string};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen dosya okuma hatası.';
}

export async function validateExamImportFile(file: File): Promise<ExamImportFileValidation> {
  const fileName = file.name.toLowerCase();
  if (file.size === 0) return {valid: false, reason: 'Dosya boş.'};
  if (file.size > MAX_IMPORT_BYTES) {
    return {valid: false, reason: `Dosya ${file.size} bayt; sınır ${MAX_IMPORT_BYTES} bayt (20 MiB).`};
  }
  if (fileName.endsWith('.pdf')) {
    return !file.type || file.type === PDF_MIME_TYPE
      ? {valid: true}
      : {valid: false, reason: `PDF MIME türü desteklenmiyor: "${file.type}".`};
  }
  if (!fileName.endsWith('.xlsx')) {
    return {valid: false, reason: `Dosya uzantısı desteklenmiyor: "${file.name}".`};
  }
  return validateExcelImportFile(file);
}

export async function validateExcelImportFile(file: File): Promise<ExamImportFileValidation> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    return {valid: false, reason: `Dosya uzantısı desteklenmiyor: "${file.name}".`};
  }
  if (file.size === 0) return {valid: false, reason: 'Dosya boş.'};
  if (file.size > MAX_IMPORT_BYTES) {
    return {valid: false, reason: `Dosya ${file.size} bayt; sınır ${MAX_IMPORT_BYTES} bayt (20 MiB).`};
  }
  let data: ArrayBuffer;
  try {
    data = await file.arrayBuffer();
  } catch (error) {
    return {valid: false, reason: `Dosya baytları okunamadı: ${errorMessage(error)}`};
  }
  if (data.byteLength > MAX_IMPORT_BYTES) {
    return {valid: false, reason: `Okunan dosya ${data.byteLength} bayt; sınır ${MAX_IMPORT_BYTES} bayt (20 MiB).`};
  }
  if (data.byteLength !== file.size) {
    return {valid: false, reason: `Dosya boyutu tutarsız: File.size=${file.size}, okunan=${data.byteLength} bayt.`};
  }

  let archive: JSZipArchive;
  try {
    const {default: JSZip} = await import('jszip');
    archive = await JSZip.loadAsync(data);
  } catch (error) {
    return {valid: false, reason: `ZIP/OpenXML doğrulaması başarısız oldu: ${errorMessage(error)}`};
  }

  const contentTypes = archive.file('[Content_Types].xml');
  if (!contentTypes) {
    return {valid: false, reason: 'ZIP içinde [Content_Types].xml bulunamadı; dosya OpenXML .xlsx değil.'};
  }
  const workbook = archive.file('xl/workbook.xml');
  if (!workbook) {
    return {valid: false, reason: 'ZIP içinde xl/workbook.xml bulunamadı; dosya Excel çalışma kitabı değil.'};
  }

  let contentTypesXml: string;
  try {
    contentTypesXml = await contentTypes.async('string');
  } catch (error) {
    return {valid: false, reason: `OpenXML içerik türleri okunamadı: ${errorMessage(error)}`};
  }
  if (!contentTypesXml.includes(XLSX_WORKBOOK_CONTENT_TYPE)) {
    return {valid: false, reason: 'OpenXML içerik türlerinde Excel çalışma kitabı tanımı bulunamadı.'};
  }

  try {
    const {default: ExcelJS} = await import('exceljs');
    const parsedWorkbook = new ExcelJS.Workbook();
    await parsedWorkbook.xlsx.load(data);
    if (parsedWorkbook.worksheets.length === 0) {
      return {valid: false, reason: 'Excel çalışma kitabında çalışma sayfası bulunamadı.'};
    }
  } catch (error) {
    return {valid: false, reason: `ExcelJS çalışma kitabını okuyamadı: ${errorMessage(error)}`};
  }
  return {valid: true};
}

export async function isValidExamImportFile(file: File): Promise<boolean> {
  return (await validateExamImportFile(file)).valid;
}

export async function isValidExcelImportFile(file: File): Promise<boolean> {
  return (await validateExcelImportFile(file)).valid;
}
