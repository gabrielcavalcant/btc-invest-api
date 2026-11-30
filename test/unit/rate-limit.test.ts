import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { loadEnv } from '../../src/config/env';
import { buildInMemoryApp } from '../support/app';

describe('brute-force and bot protection', () => {
  let app: Awaited<ReturnType<typeof buildInMemoryApp>>['app'];

  before(async () => {
    ({ app } = await buildInMemoryApp());
  });

  after(async () => {
    await app.close();
  });

  it('a fake X-Forwarded-For does not reset the login limit', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/login',
        headers: { 'x-forwarded-for': `203.0.113.${i}` },
        payload: { email: 'nobody@example.com', password: 'wrong-password' },
      });
      statuses.push(res.statusCode);
    }
    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401));
    assert.equal(statuses[10], 429);
  });

  it('limits sign-ups per IP', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/account',
        payload: { name: 'Bot', email: `bot${i}@example.com`, password: 'password-123' },
      });
      statuses.push(res.statusCode);
    }
    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(201));
    assert.equal(statuses[10], 429);
  });

  it('TRUST_PROXY: off by default, accepts true or a list of proxies', () => {
    const base = {
      DATABASE_URL: 'postgres://unused:unused@localhost:5432/unused',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: 'test-secret-with-at-least-32-characters!!',
    };
    assert.equal(loadEnv(base).TRUST_PROXY, false);
    assert.equal(loadEnv({ ...base, TRUST_PROXY: 'true' }).TRUST_PROXY, true);
    assert.equal(loadEnv({ ...base, TRUST_PROXY: 'uniquelocal' }).TRUST_PROXY, 'uniquelocal');
  });
});
