import type {ExamPdfPage, ExamPdfTextItem} from '../types';

export type ClientExamPdfPage = ExamPdfPage;
export type ClientExamPdfTextItem = ExamPdfTextItem;

type PdfjsTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
};

export async function extractExamPdfPagesInBrowser(data: ArrayBuffer): Promise<ExamPdfPage[]> {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
  }

  const task = pdfjsLib.getDocument({data: data.slice(0)});
  const pdf = await task.promise;
  try {
    const pages: ExamPdfPage[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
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
    await pdf.destroy();
  }
}
