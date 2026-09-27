import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, actor} = vi.hoisted(() => ({
  client: {from: vi.fn()},
  query: {select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn()},
  actor: vi.fn(),
}));

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: actor}));
import {readSubjects} from './supabaseSubjectsRepository.js';

beforeEach(() => {
  vi.resetAllMocks();
  actor.mockResolvedValue({organizationId: 'kurum-1'});
  client.from.mockReturnValue(query);
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.limit.mockResolvedValue({
    data: [
      {id: 'subject-din', organization_id: 'kurum-1', name: 'Din Kültürü', code: 'DIN', is_active: true},
      {id: 'subject-fen', organization_id: 'kurum-1', name: 'Fen Bilimleri', code: 'FEN', is_active: true},
      {id: 'subject-ingilizce', organization_id: 'kurum-1', name: 'İngilizce', code: 'ING', is_active: true},
      {id: 'subject-matematik', organization_id: 'kurum-1', name: 'Matematik', code: 'MAT', is_active: true},
      {id: 'subject-sosyal', organization_id: 'kurum-1', name: 'Sosyal Bilgiler', code: 'SOS', is_active: true},
      {id: 'subject-turkce', organization_id: 'kurum-1', name: 'Türkçe', code: 'TUR', is_active: true},
    ],
    error: null,
  });
});

describe('Supabase subjects READ repository', () => {
  it('reads active subjects from the actor tenant using canonical IDs', async () => {
    await expect(readSubjects('session-user')).resolves.toEqual([
      {id: 'subject-din', name: 'Din Kültürü', code: 'DIN', colorHex: '#2563EB', isCustom: false},
      {id: 'subject-fen', name: 'Fen Bilimleri', code: 'FEN', colorHex: '#2563EB', isCustom: false},
      {id: 'subject-ingilizce', name: 'İngilizce', code: 'ING', colorHex: '#2563EB', isCustom: false},
      {id: 'subject-matematik', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false},
      {id: 'subject-sosyal', name: 'Sosyal Bilgiler', code: 'SOS', colorHex: '#2563EB', isCustom: false},
      {id: 'subject-turkce', name: 'Türkçe', code: 'TUR', colorHex: '#2563EB', isCustom: false},
    ]);
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'kurum-1');
    expect(query.eq).toHaveBeenCalledWith('is_active', true);
  });
});
