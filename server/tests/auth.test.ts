import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { resetDatabase } from './helpers/db';

function refreshCookieFrom(response: {
  headers: Record<string, string | string[] | undefined>;
}): string {
  const setCookie = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const cookie = cookies.find((value) => value.startsWith('eventsync_refresh='));

  if (!cookie) {
    throw new Error('Refresh cookie was not set');
  }

  return cookie.split(';')[0];
}

const validCustomer = {
  name: 'Test Customer',
  email: 'customer@test.eventsync.dev',
  password: 'Password123',
};

describe('health', () => {
  const app = createApp();

  it('responds to liveness without dependencies', async () => {
    const response = await request(app).get('/health/live').expect(200);
    expect(response.body.status).toBe('ok');
  });

  it('reports readiness for PostgreSQL and Redis', async () => {
    const response = await request(app).get('/health/ready').expect(200);
    expect(response.body.status).toBe('ready');
    expect(response.body.checks).toEqual({ database: 'up', redis: 'up' });
  });
});

describe('authentication', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('registers a customer, sets a refresh cookie, and never returns the password hash', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send(validCustomer)
      .expect(201);

    expect(response.body.data.user).toMatchObject({
      name: validCustomer.name,
      email: validCustomer.email,
      role: 'CUSTOMER',
    });
    expect(response.body.data.user.passwordHash).toBeUndefined();
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(refreshCookieFrom(response)).toContain('eventsync_refresh=');
  });

  it('rejects duplicate email addresses case-insensitively', async () => {
    await request(app).post('/api/v1/auth/register').send(validCustomer).expect(201);

    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validCustomer, email: 'CUSTOMER@TEST.EVENTSYNC.DEV' })
      .expect(409);

    expect(response.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('validates registration input', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validCustomer, password: 'short' })
      .expect(422);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in, returns the current user, and rejects missing tokens', async () => {
    await request(app).post('/api/v1/auth/register').send(validCustomer).expect(201);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: validCustomer.email, password: validCustomer.password })
      .expect(200);

    const token = login.body.data.accessToken as string;

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(me.body.data.user.email).toBe(validCustomer.email);

    await request(app).get('/api/v1/auth/me').expect(401);
    await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer not-a-real-token')
      .expect(401);
  });

  it('uses generic credentials errors and rotates refresh tokens', async () => {
    await request(app).post('/api/v1/auth/register').send(validCustomer).expect(201);

    const wrongPassword = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: validCustomer.email, password: 'WrongPassword123' })
      .expect(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: validCustomer.email, password: validCustomer.password })
      .expect(200);

    const oldCookie = refreshCookieFrom(login);

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', oldCookie)
      .expect(200);

    const newCookie = refreshCookieFrom(refreshed);
    expect(newCookie).not.toBe(oldCookie);

    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', oldCookie)
      .expect(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // Reuse detection revokes the entire refresh-token family.
    await request(app).post('/api/v1/auth/refresh').set('Cookie', newCookie).expect(401);
  });

  it('revokes the refresh token on logout', async () => {
    const register = await request(app)
      .post('/api/v1/auth/register')
      .send(validCustomer)
      .expect(201);

    const cookie = refreshCookieFrom(register);

    await request(app).post('/api/v1/auth/logout').set('Cookie', cookie).expect(204);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('rate-limits repeated auth attempts', async () => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@test.eventsync.dev', password: 'WrongPassword123' })
        .expect(401);
    }

    const limited = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@test.eventsync.dev', password: 'WrongPassword123' })
      .expect(429);

    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('role-based access control', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('allows only admins to list users', async () => {
    const bcrypt = await import('bcryptjs');
    const { prisma } = await import('../src/lib/prisma');

    await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@test.eventsync.dev',
        passwordHash: await bcrypt.hash('AdminPass123', 10),
        role: 'ADMIN',
      },
    });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.eventsync.dev', password: 'AdminPass123' })
      .expect(200);

    const adminResponse = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .expect(200);

    expect(adminResponse.body.data.users).toHaveLength(1);
    expect(adminResponse.body.data.users[0].passwordHash).toBeUndefined();

    const customer = await request(app)
      .post('/api/v1/auth/register')
      .send(validCustomer)
      .expect(201);

    const forbidden = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${customer.body.data.accessToken}`)
      .expect(403);

    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });
});
