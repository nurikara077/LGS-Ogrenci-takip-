import {describe, expect, it} from 'vitest';
import handler from '../../api/health';

type MockResponse = {
  statusCode?: number;
  body?: unknown;
  status: (code: number) => MockResponse;
  json: (value: unknown) => MockResponse;
};

function response(): MockResponse {
  const result = {} as MockResponse;
  result.status = (code) => {
    result.statusCode = code;
    return result;
  };
  result.json = (value) => {
    result.body = value;
    return result;
  };
  return result;
}

describe('/api/health', () => {
  it('returns a stable JSON health payload for GET', () => {
    const result = response();

    handler({method: 'GET'}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({status: 'ok'});
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', undefined])(
    'rejects unsupported method %s with JSON 405',
    (method) => {
      const result = response();

      handler({method}, result);

      expect(result.statusCode).toBe(405);
      expect(result.body).toEqual({
        success: false,
        error: 'Yalnızca GET istekleri desteklenir.',
      });
    },
  );
});
