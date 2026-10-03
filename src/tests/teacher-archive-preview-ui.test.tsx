import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import type {DataManagementPreview} from '../types';

vi.mock('../context/AppContext', () => ({useApp: vi.fn()}));
import {TeacherArchivePreviewDetails} from '../components/admin/DataManagementView';

describe('Teacher archive preview rendering', () => {
  it('shows only user/profile/class deactivation and preserves relations/tasks without attributed pages', () => {
    const effects: NonNullable<DataManagementPreview['teacherArchiveEffects']> = {
      deactivated: {users: 1, teachers: 1, activeTeacherClassRelations: 3},
      preserved: {
        activeInstitutionalRelations: 4, activePrivateTutorRelations: 5,
        activeTeacherResourceAssignments: 6, tasks: 7,
      },
      completedPagesAttribution: 'UNAVAILABLE',
    };
    const html = renderToStaticMarkup(<TeacherArchivePreviewDetails effects={effects} />);
    const [affected, preserved] = html.split('Korunacak kayıtlar');
    expect(affected).toContain('Devre dışı bırakılacak');
    expect(affected).toContain('Öğretmen hesabı: 1');
    expect(affected).toContain('Öğretmen profili: 1');
    expect(affected).toContain('Aktif sınıf ilişkileri: 3');
    expect(affected).not.toContain('PRIVATE_TUTOR');
    expect(affected).not.toContain('kaynak atamaları');
    expect(affected).not.toContain('görevleri');
    expect(preserved).toContain('Aktif INSTITUTIONAL ilişkiler: 4');
    expect(preserved).toContain('Aktif PRIVATE_TUTOR ilişkiler: 5');
    expect(preserved).toContain('Aktif öğretmen kaynak atamaları: 6');
    expect(preserved).toContain('Öğretmenin tüm görevleri (arşivlenmiş dahil): 7');
    expect(preserved).toContain('Tamamlanan sayfalar korunur; öğretmen bazında aidiyet doğrulanamadığından sayı gösterilmez.');
    expect(html).not.toContain('Sonlandırılacak');
  });
});
