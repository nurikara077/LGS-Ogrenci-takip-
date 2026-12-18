import type {ExamPdfPage, ExamPdfTextItem} from '../types';

export type ClientExamPdfPage = ExamPdfPage;
export type ClientExamPdfTextItem = ExamPdfTextItem;

type PdfjsTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
};

export async function extractExamPdfPagesInBrowser(data: ArrayBuffer, limits?: {maxPages:number;maxItemsPerPage:number}): Promise<ExamPdfPage[]> {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
  }

  const task = pdfjsLib.getDocument({data: data.slice(0),isEvalSupported:false});
  try {
    const pdf = await task.promise;
    if(limits&&(pdf.numPages<1||pdf.numPages>limits.maxPages))throw Error('PDF sayfa sınırı aşıldı.');
    const pages: ExamPdfPage[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
      if(limits&&textContent.items.length>limits.maxItemsPerPage)throw Error('PDF metin tablosu çok büyük.');
      const items: ExamPdfTextItem[] = (textContent.items as PdfjsTextItem[])
        .filter((item): item is PdfjsTextItem & {str: string; transform: number[]} =>
          typeof item.str === 'string' && Array.isArray(item.transform) && item.transform.length >= 6)
        .map((item) => {
          const text = item.str;
          if (!text.trim()) return null;
          const x = Number(item.transform[4]);
          const y = Number(item.transform[5]);
          const width = typeof item.width === 'number' ? item.width : 0;
          const height = typeof item.height === 'number' ? item.height : 0;
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) {
            return null;
          }
          const mapped: ExamPdfTextItem = {text, x, y, width};
          if (height > 0) mapped.height = height;
          return mapped;
        })
        .filter((item): item is ExamPdfTextItem => item !== null);
      pages.push({items});
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

