export const limitCatalogue = {
  organizationId: 'kurum-1',
  classId: 'class-8a',
  resourceId: 'res-limit-8-fen',
  subjectId: 'subject-fen',
  action: 'limit-homework-catalog-preview',
} as const;

export type LimitCatalogueTest = {
  id: string;
  topic: string;
  number: number;
  questions: number;
  firstPage: number | null;
  lastPage: number | null;
};

export function limitCatalogueTestLabel(test: LimitCatalogueTest) {
  const range = test.firstPage != null && test.lastPage != null ? ` · s. ${test.firstPage}–${test.lastPage}` : '';
  return `${test.topic} · Test ${test.number} · ${test.questions} soru${range}`;
}
