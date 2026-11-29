import JSZip from 'jszip';

const SPREADSHEETML_NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

export async function prefixExamWorkbookXml(data: ArrayBuffer | Uint8Array): Promise<ArrayBuffer> {
  const archive = await JSZip.loadAsync(data);
  const workbookPart = archive.file('xl/workbook.xml');
  const xml = await workbookPart?.async('string');
  const declaration = `xmlns="${SPREADSHEETML_NAMESPACE}"`;
  if (!xml?.includes(declaration)) throw new Error('Expected an unprefixed SpreadsheetML workbook fixture.');

  archive.file('xl/workbook.xml', xml
    .replace(declaration, `xmlns:x="${SPREADSHEETML_NAMESPACE}"`)
    .replace(/<(\/?)([A-Za-z_][\w.-]*)(?=[\s/>])/g, '<$1x:$2'));
  return archive.generateAsync({type: 'arraybuffer'});
}
