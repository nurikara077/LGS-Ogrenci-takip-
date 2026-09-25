import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import handler from '../../api/shadow-subjects';
import {issueSession} from '../../api/session';

const {getClient} = vi.hoisted(() => ({getClient: vi.fn()}));
vi.mock('../../api/_lib/supabase.js', () => ({getSupabaseServerClient: getClient}));

function response() {
  return {status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), setHeader: vi.fn()};
}
function authenticatedRequest(method = 'GET') {
  let cookie = '';
  issueSession({setHeader: (_name, value) => {cookie = value.split(';')[0];}}, {id: 'test-user'});
  return {method, headers: {cookie}};
}

describe('shadow subjects read-only endpoint', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('AUTH_SESSION_SECRET', 'test-only-shadow-secret');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('rejects non-GET requests without accessing Supabase', async () => {
    const res = response();
    await handler(authenticatedRequest('POST'), res);
    expect(res.status).toHaveBeenCalledWith(405);
    expect(res.setHeader).toHaveBeenCalledWith('Allow', 'GET');
    expect(getClient).not.toHaveBeenCalled();
  });

  it.each([undefined, 'ogrenci_takip_session=invalid'])('rejects absent or invalid sessions (%s)', async (cookie) => {
    const res = response();
    await handler({method: 'GET', headers: {cookie}}, res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(getClient).not.toHaveBeenCalled();
  });

  it('selects only shared subjects, bounds the read and maps safe fields', async () => {
    const query = {
      select: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(), limit: vi.fn().mockResolvedValue({
        data: [{id: 'id-1', name: 'Matematik', code: 'MAT', color_hex: '#2563EB', is_custom: false, secret: 'excluded'}],
        error: null,
      }),
    };
    const from = vi.fn().mockReturnValue(query);
    getClient.mockReturnValue({from});
    const res = response();
    await handler(authenticatedRequest(), res);
    expect(from).toHaveBeenCalledWith('subjects');
    expect(query.select).toHaveBeenCalledWith('id,name,code,color_hex,is_custom');
    expect(query.is).toHaveBeenCalledWith('institution_id', null);
    expect(query.order).toHaveBeenCalledWith('id');
    expect(query.limit).toHaveBeenCalledWith(100);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({success: true, scope: 'shared', limit: 100, data: [
      {id: 'id-1', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false},
    ]});
  });

  it.each([false, true])('hides query and configuration errors (throws=%s)', async (throws) => {
    if (throws) getClient.mockImplementation(() => {throw new Error('private configuration');});
    else {
      const query = {select: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({data: null, error: {message: 'private database detail'}})};
      getClient.mockReturnValue({from: vi.fn().mockReturnValue(query)});
    }
    const res = response();
    await handler(authenticatedRequest(), res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({success: false, error: 'Dersler okunamadı.'});
  });
});
