import { Resource } from '../types';

export function getResourcePublisherLabel(resource: Pick<Resource, 'publisher'>): string {
  return resource.publisher.trim().toLocaleUpperCase('tr-TR');
}

export function getResourceDisplayTitle(resource: Pick<Resource, 'title' | 'gradeLevel'>): string {
  const title = resource.title.trim();
  const gradeLabel = new RegExp(`\\b${resource.gradeLevel}\\s*\\.?\\s*sınıf\\b|\\b${resource.gradeLevel}[A-Z]\\b`, 'iu');
  return gradeLabel.test(title)
    ? title
    : `${resource.gradeLevel}. Sınıf ${title}`;
}

export function getResourceDisplayName(resource: Pick<Resource, 'publisher' | 'title' | 'gradeLevel'>): string {
  return `${getResourcePublisherLabel(resource)} — ${getResourceDisplayTitle(resource)}`;
}
