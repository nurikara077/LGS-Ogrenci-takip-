export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const PDF_MIME_TYPE = 'application/pdf';

const EXCEL_MIME_TYPES = new Set([
  '',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/octet-stream',
  'application/zip',
  'application/x-zip-compressed',
]);
const XLSX_WORKBOOK_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';

export async function isValidExamImportFile(file: File): Promise<boolean> {
  const fileName = file.name.toLowerCase();
  if (file.size === 0 || file.size > MAX_IMPORT_BYTES) return false;
  if (fileName.endsWith('.pdf')) return !file.type || file.type === PDF_MIME_TYPE;
  if (!fileName.endsWith('.xlsx')) return false;
  return isValidExcelImportFile(file);
}

export async function isValidExcelImportFile(file: File): Promise<boolean> {
  if (!file.name.toLowerCase().endsWith('.xlsx')
    || file.size === 0
    || file.size > MAX_IMPORT_BYTES
    || !EXCEL_MIME_TYPES.has(file.type.toLowerCase())) {
    return false;
  }

  try {
    const data = await file.arrayBuffer();
    if (data.byteLength !== file.size || data.byteLength > MAX_IMPORT_BYTES) return false;

    const {default: JSZip} = await import('jszip');
    const archive = await JSZip.loadAsync(data);
    const contentTypes = archive.file('[Content_Types].xml');
    const workbook = archive.file('xl/workbook.xml');
    if (!contentTypes || !workbook) return false;

    if (!(await contentTypes.async('string')).includes(XLSX_WORKBOOK_CONTENT_TYPE)) return false;

    const {default: ExcelJS} = await import('exceljs');
    const parsedWorkbook = new ExcelJS.Workbook();
    await parsedWorkbook.xlsx.load(data);
    return parsedWorkbook.worksheets.length > 0;
  } catch {
    return false;
  }
}
