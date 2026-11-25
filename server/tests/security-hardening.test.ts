import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { clientOrigins } from '../src/config/env';

describe('security hardening', () => {
  const app = createApp();

  it('exposes a single health probe that checks PostgreSQL and Redis', async () => {
    const response = await request(app).get('/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      checks: { database: 'up', redis: 'up' },
    });
    expect(response.body.timestamp).toEqual(expect.any(String));
  });

  it('sets defensive response headers and hides the framework', async () => {
    const response = await request(app).get('/health').expect(200);

    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");
  });

  it('echoes only allow-listed CORS origins', async () => {
    const allowed = clientOrigins[0];
    const allowedResponse = await request(app)
      .get('/health')
      .set('Origin', allowed)
      .expect(200);
    expect(allowedResponse.headers['access-control-allow-origin']).toBe(allowed);
    expect(allowedResponse.headers['access-control-allow-credentials']).toBe('true');

    const deniedResponse = await request(app)
      .get('/health')
      .set('Origin', 'https://attacker.example')
      .expect(200);
    expect(deniedResponse.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns structured JSON for unknown routes and malformed JSON', async () => {
    const notFound = await request(app).get('/api/v1/does-not-exist').expect(404);
    expect(notFound.body.error).toMatchObject({
      code: 'NOT_FOUND',
      requestId: expect.any(String),
    });
    expect(JSON.stringify(notFound.body)).not.toContain('stack');

    const invalidJson = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(invalidJson.body.error.code).toBe('INVALID_JSON');
  });
});
