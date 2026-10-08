import { describe, expect, it } from 'vitest';
import type { Resource } from '../types';
import { filterStudentResources } from '../utils/studentResourceFilters';

const resource = (id: string, subjectId: string, title: string, publisher: string): Resource => ({
  id,
  subjectId,
  title,
  publisher,
  gradeLevel: 8,
  totalPages: 100,
  startPage: 1,
  endPage: 100,
  createdAt: '',
});

describe('filterStudentResources', () => {
  const resources = [
    resource('math', 'math', 'Matematik Soru Bankası', 'Örnek Yayınları'),
    resource('science', 'science', 'Fen Bilimleri', 'Bilim Yayınları'),
  ];

  it('filters by subject and shows resources across all subjects by default', () => {
    expect(filterStudentResources(resources, 'math', '').map((item) => item.id)).toEqual(['math']);
    expect(filterStudentResources(resources, 'ALL', '').map((item) => item.id)).toEqual(['math', 'science']);
  });

  it('searches both publisher and book title case-insensitively with Turkish casing', () => {
    expect(filterStudentResources(resources, 'ALL', 'örnek').map((item) => item.id)).toEqual(['math']);
    expect(filterStudentResources(resources, 'ALL', 'MATEMATİK').map((item) => item.id)).toEqual(['math']);
    expect(filterStudentResources(resources, 'science', 'ÖRNEK')).toEqual([]);
  });
});
