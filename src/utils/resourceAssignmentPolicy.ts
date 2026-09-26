import type { Class, ClassResourceAssignment, Resource, StudentProfile, User } from '../types';
import { isResourceVisibleForOrganization, organizationIdsMatch, resolveWriteOrganizationId } from './organizationUtils';

export function assertResourceAssignmentAdmin(actor: User): void {
  if (actor.role !== 'INSTITUTE_ADMIN' || actor.isActive === false) {
    throw new Error('Kaynak atamalarını yalnızca yönetici oluşturabilir, değiştirebilir veya kaldırabilir.');
  }
}

export function assignmentMetadata(actor: User, resource: Resource | undefined) {
  assertResourceAssignmentAdmin(actor);
  if (!resource || resource.isDeleted || resource.isArchived || resource.status === 'ARCHIVED') {
    throw new Error('Kaynak bulunamadı veya atamaya kapalı.');
  }
  if (!isResourceVisibleForOrganization(resource, actor.organizationId)) {
    throw new Error('Farklı kuruma ait kaynak atanamaz.');
  }
  return {
    organizationId: resolveWriteOrganizationId(actor.organizationId),
    assignedBy: actor.id,
    isActive: true,
  };
}

export function assertAssignmentStudent(actor: User, student: StudentProfile | undefined, users: User[]): void {
  assertResourceAssignmentAdmin(actor);
  const user = users.find((item) => item.id === student?.userId);
  if (!student || !user || !organizationIdsMatch(student.organizationId ?? user.organizationId, actor.organizationId)
    || !organizationIdsMatch(user.organizationId, actor.organizationId)) {
    throw new Error('Öğrenci bu kurumda bulunamadı.');
  }
}

export function createClassAssignment(actor: User, resource: Resource | undefined, target: Class | undefined): ClassResourceAssignment {
  const metadata = assignmentMetadata(actor, resource);
  if (!target || !organizationIdsMatch(target.organizationId, actor.organizationId)) {
    throw new Error('Sınıf bu kurumda bulunamadı.');
  }
  const now = new Date().toISOString();
  return {
    ...metadata, id: `cra-${crypto.randomUUID()}`, classId: target.id, resourceId: resource!.id,
    assignedAt: now, createdAt: now, updatedAt: now,
  };
}
