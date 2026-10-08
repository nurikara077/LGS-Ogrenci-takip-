import type { Resource } from '../types';
import { getResourceDisplayName } from './resourceName';

export const filterStudentResources = (
  resources: Resource[],
  subjectId: string,
  searchQuery: string,
): Resource[] => {
  const query = searchQuery.trim().toLocaleLowerCase('tr-TR');

  return resources.filter((resource) => {
    const matchesSubject = subjectId === 'ALL' || resource.subjectId === subjectId;
    const matchesSearch = !query || getResourceDisplayName(resource).toLocaleLowerCase('tr-TR').includes(query);
    return matchesSubject && matchesSearch;
  });
};
