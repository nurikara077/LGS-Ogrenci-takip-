import {describe, expect, it, vi} from 'vitest';
const {readShadowClasses} = vi.hoisted(() => ({readShadowClasses: vi.fn()}));
vi.mock('../../api/_lib/supabaseClassesRepository.js', () => ({readShadowClasses}));
import handler from '../../api/shadow-classes';
describe('Supabase class read endpoint', () => {
  it('rejects unsupported methods without reading the database', async () => {
    const response = {status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), setHeader: vi.fn()};
    await handler({method: 'POST'}, response);
    expect(response.status).toHaveBeenCalledWith(405);
    expect(readShadowClasses).not.toHaveBeenCalled();
  });
});
