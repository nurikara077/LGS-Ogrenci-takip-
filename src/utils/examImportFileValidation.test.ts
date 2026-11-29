import {Workbook} from 'exceljs';
import JSZip from 'jszip';
import {readFile} from 'node:fs/promises';
import {describe, expect, it} from 'vitest';
import {prefixExamWorkbookXml} from '../../tests/fixtures/prefixedExamWorkbook';
import {
  isValidExcelImportFile,
  isValidExamImportFile,
  MAX_IMPORT_BYTES,
  validateExamImportFile,
} from './examImportFileValidation';

async function validWorkbookBuffer(): Promise<ArrayBuffer> {
  const workbook = new Workbook();
  workbook.addWorksheet('Sonuçlar').getCell('A1').value = 'Test';
  return workbook.xlsx.writeBuffer();
}

function asFile(name: string, type: string, data: ArrayBuffer): File {
  return new File([data], name, {type});
}

describe('isValidExcelImportFile', () => {
  it.each([
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/octet-stream',
    'application/zip',
    'application/x-zip-compressed',
    'application/x-unknown-spreadsheet',
    'text/plain',
    '',
  ])('accepts an actual XLSX with browser MIME type "%s" when OpenXML content is valid', async (type) => {
    const file = asFile('results.xlsx', type, await validWorkbookBuffer());
    await expect(isValidExcelImportFile(file)).resolves.toBe(true);
  });

  it('accepts the exact synthetic workbook used by the Staging browser test', async () => {
    const bytes = await readFile(new URL('../../tests/fixtures/PR96-Staging-Sentetik-Deneme-Sonuclari.xlsx', import.meta.url));
    const file = new File([bytes], 'PR96-Staging-Sentetik-Deneme-Sonuclari.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    await expect(isValidExcelImportFile(file)).resolves.toBe(true);
  });

  it('uses the import parser compatibility path for a namespace-prefixed workbook', async () => {
    const data = await prefixExamWorkbookXml(await validWorkbookBuffer());
    await expect(validateExamImportFile(asFile('results.xlsx', '', data))).resolves.toEqual({valid: true});
  });

  it('rejects a ZIP that does not contain an OpenXML workbook', async () => {
    const archive = new JSZip();
    archive.file('data.txt', 'not an OpenXML workbook');
    const file = asFile('not-a-workbook.xlsx', 'text/plain', await archive.generateAsync({type: 'arraybuffer'}));

    await expect(isValidExcelImportFile(file)).resolves.toBe(false);
    await expect(validateExamImportFile(file)).resolves.toMatchObject({
      valid: false,
      reason: expect.stringContaining('[Content_Types].xml'),
    });
  });

  it('rejects a ZIP with OpenXML filenames but invalid workbook XML', async () => {
    const archive = new JSZip();
    archive.file('[Content_Types].xml', '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>');
    archive.file('xl/workbook.xml', 'not XML');
    const file = asFile('fake.xlsx', 'application/zip', await archive.generateAsync({type: 'arraybuffer'}));

    await expect(isValidExcelImportFile(file)).resolves.toBe(false);
  });

  it('rejects unsupported MIME types, wrong extensions, and files over the size limit', async () => {
    const data = await validWorkbookBuffer();

    await expect(isValidExcelImportFile(asFile('results.xlsx', 'text/plain', data))).resolves.toBe(true);
    await expect(isValidExcelImportFile(asFile('results.xls', 'application/zip', data))).resolves.toBe(false);
    await expect(isValidExcelImportFile({
      name: 'results.xlsx',
      type: 'application/zip',
      size: MAX_IMPORT_BYTES + 1,
      arrayBuffer: async () => data,
    } as File)).resolves.toBe(false);
  });

  it('preserves PDF validation and the 20 MB limit', async () => {
    const validPdf = new File(['%PDF-1.7'], 'results.pdf', {type: 'application/pdf'});
    const browserUnknownMimePdf = new File(['%PDF-1.7'], 'results.pdf');
    const invalidPdf = new File(['%PDF-1.7'], 'results.pdf', {type: 'text/plain'});
    const maximumSizePdf = new File([new Uint8Array(MAX_IMPORT_BYTES)], 'maximum.pdf', {type: 'application/pdf'});

    await expect(isValidExamImportFile(validPdf)).resolves.toBe(true);
    await expect(isValidExamImportFile(browserUnknownMimePdf)).resolves.toBe(true);
    await expect(isValidExamImportFile(invalidPdf)).resolves.toBe(false);
    await expect(maximumSizePdf.size).toBe(MAX_IMPORT_BYTES);
    await expect(isValidExamImportFile(maximumSizePdf)).resolves.toBe(true);
    await expect(isValidExamImportFile(new File([new Uint8Array(MAX_IMPORT_BYTES + 1)], 'results.pdf', {type: 'application/pdf'}))).resolves.toBe(false);
    await expect(isValidExamImportFile(new File(['file'], 'results.txt'))).resolves.toBe(false);
  });
});
