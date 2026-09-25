import {describe, expect, it, vi} from 'vitest';
import {compareSubjects} from '../../api/_lib/compareSubjects';

const {sheetsHandler, readShadowOrganization} = vi.hoisted(() => ({
  sheetsHandler: vi.fn(),
  readShadowOrganization: vi.fn(),
}));
vi.mock('../../api/sheets.js', () => ({default: sheetsHandler}));
vi.mock('../../api/_lib/supabaseOrganizationsRepository.js', () => ({readShadowOrganization}));
import handler from '../../api/compare-organizations';
import shadowHandler from '../../api/shadow-organizations';

describe('organization comparison', () => {
  it('uses the existing read-only Sheets list flow and compares id, name and code', async () => {
    sheetsHandler.mockImplementation(async (_req, response) => {
      response.status(200).json({
        success: true,
        data: [{id: 'kurum-1', name: 'Tarhan Koleji', code: 'TAR', logoUrl: 'sheets-logo', createdAt: 'sheets-date'}],
      });
    });
    readShadowOrganization.mockResolvedValue({
      id: 'kurum-1',
      name: 'Tarhan Koleji',
      code: 'TAR',
      logoUrl: 'supabase-logo',
      createdAt: 'supabase-date',
    });
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };

    await handler({method: 'GET', headers: {cookie: 'session'}}, response);

    expect(sheetsHandler).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      body: {action: 'list', entity: 'Kurumlar'},
    }), expect.any(Object));
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      scope: 'kurum-1',
      sheetsCount: 1,
      supabaseCount: 1,
      matches: true,
    }));
  });

  it('keeps the organization shadow endpoint authenticated and read-only', async () => {
    readShadowOrganization.mockResolvedValue({
      id: 'kurum-1',
      name: 'Tarhan Koleji',
      code: 'TAR',
      logoUrl: undefined,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };

    await shadowHandler({method: 'POST'}, response);

    expect(response.status).toHaveBeenCalledWith(405);
    expect(readShadowOrganization).not.toHaveBeenCalled();
  });

  it('compares organization fields without presentation metadata', () => {
    expect(compareSubjects(
      [{id: 'kurum-1', name: 'Tarhan Koleji', code: 'TAR'}],
      [{id: 'kurum-1', name: 'Tarhan Koleji', code: 'TAR'}],
    ).matches).toBe(true);
  });
});
