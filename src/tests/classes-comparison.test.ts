import {describe, expect, it, vi} from 'vitest';
import {compareClasses} from '../../api/_lib/compareClasses';

const {sheetsHandler, readShadowClasses} = vi.hoisted(() => ({
  sheetsHandler: vi.fn(),
  readShadowClasses: vi.fn(),
}));
vi.mock('../../api/sheets.js', () => ({default: sheetsHandler}));
vi.mock('../../api/_lib/supabaseClassesRepository.js', () => ({readShadowClasses}));
import handler from '../../api/compare-classes';
import shadowHandler from '../../api/shadow-classes';

describe('class comparison', () => {
  it('uses the Sheets Siniflar list and fixed organization scope', async () => {
    sheetsHandler.mockImplementation(async (_req, response) => {
      response.status(200).json({
        success: true,
        data: [
          {id: 'class-1', organizationId: 'kurum-1', name: '8-A', gradeLevel: 8, academicYear: '2026-2027'},
          {id: 'other', organizationId: 'other', name: '8-B', gradeLevel: 8},
        ],
      });
    });
    readShadowClasses.mockResolvedValue([{
      id: 'class-1', organizationId: 'kurum-1', name: '8-A', gradeLevel: 8, academicYear: '',
    }]);
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };

    await handler({method: 'GET', headers: {cookie: 'session'}}, response);

    expect(sheetsHandler).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      body: {action: 'list', entity: 'Siniflar'},
    }), expect.any(Object));
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      scope: 'kurum-1',
      sheetsCount: 1,
      supabaseCount: 1,
      matches: true,
    }));
  });

  it('keeps the shadow endpoint authenticated and read-only', async () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };
    await shadowHandler({method: 'POST'}, response);
    expect(response.status).toHaveBeenCalledWith(405);
    expect(readShadowClasses).not.toHaveBeenCalled();
  });

  it('compares only id, name and grade level', () => {
    expect(compareClasses(
      [{id: 'class-1', name: '8-A', gradeLevel: 8}],
      [{id: 'class-1', name: '8-A', gradeLevel: 8}],
    ).matches).toBe(true);
  });
});
