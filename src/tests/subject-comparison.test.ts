import {describe, expect, it, vi} from 'vitest';
import {compareSubjects} from '../../api/_lib/compareSubjects';

const {sheetsHandler, readShadowSubjects} = vi.hoisted(() => ({
  sheetsHandler: vi.fn(),
  readShadowSubjects: vi.fn(),
}));
vi.mock('../../api/sheets.js', () => ({default: sheetsHandler}));
vi.mock('../../api/_lib/supabaseSubjectsRepository.js', () => ({readShadowSubjects}));
import handler from '../../api/compare-subjects';

describe('subject comparison', () => {
  it('uses the existing read-only Sheets list flow and compares the fixed scope', async () => {
    sheetsHandler.mockImplementation(async (_req, response) => {
      response.status(200).json({
        success: true,
        data: [{id: 'mat', name: 'Matematik', code: 'MAT', colorHex: '#000000', isCustom: true}],
      });
    });
    readShadowSubjects.mockResolvedValue([
      {id: 'mat', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false},
    ]);
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };

    await handler({method: 'GET', headers: {cookie: 'session'}}, response);

    expect(sheetsHandler).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      body: {action: 'list', entity: 'Dersler'},
    }), expect.any(Object));
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      scope: 'kurum-1',
      sheetsCount: 1,
      supabaseCount: 1,
      matches: true,
    }));
  });

  it('compares only id, name and code', () => {
    const result = compareSubjects(
      [
        {id: 'same', name: 'Matematik', code: 'MAT'},
        {id: 'sheet-only', name: 'Türkçe', code: 'TUR'},
        {id: 'changed', name: 'Fen', code: 'FEN-OLD'},
      ],
      [
        {id: 'same', name: 'Matematik', code: 'MAT'},
        {id: 'supabase-only', name: 'Sosyal', code: 'SOS'},
        {id: 'changed', name: 'Fen Bilimleri', code: 'FEN'},
      ],
    );

    expect(result).toEqual({
      sheetsCount: 3,
      supabaseCount: 3,
      onlyInSheets: [{id: 'sheet-only', name: 'Türkçe', code: 'TUR'}],
      onlyInSupabase: [{id: 'supabase-only', name: 'Sosyal', code: 'SOS'}],
      mismatched: [{
        id: 'changed',
        sheets: {name: 'Fen', code: 'FEN-OLD'},
        supabase: {name: 'Fen Bilimleri', code: 'FEN'},
      }],
      matches: false,
    });
  });

  it('reports a complete match without considering presentation fields', () => {
    expect(compareSubjects(
      [{id: 'mat', name: 'Matematik', code: 'MAT'}],
      [{id: 'mat', name: 'Matematik', code: 'MAT'}],
    ).matches).toBe(true);
  });
});
