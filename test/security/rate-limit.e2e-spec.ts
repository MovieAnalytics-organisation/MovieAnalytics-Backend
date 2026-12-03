import request from 'supertest';
import { THROTTLE_ERROR_MESSAGE } from '../../src/config/security.config';
import { createSecurityTestApp, SecurityTestApp } from './security-test-app';

describe('Limitation de débit (429)', () => {
  let testApp: SecurityTestApp;

  beforeEach(async () => {
    testApp = await createSecurityTestApp();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const server = () => testApp.app.getHttpServer();

  async function sendRepeatedly(
    count: number,
    send: () => request.Test,
  ): Promise<number[]> {
    const statuses: number[] = [];
    for (let index = 0; index < count; index++) {
      const response = await send();
      statuses.push(response.status);
    }
    return statuses;
  }

  it('répond 429 en Problem Details avec Retry-After à la 6e requête sur POST /auth/tokens', async () => {
    const statuses = await sendRepeatedly(5, () =>
      request(server()).post('/api/v1/auth/tokens').send({}),
    );

    const response = await request(server())
      .post('/api/v1/auth/tokens')
      .send({});

    expect(statuses).toEqual([400, 400, 400, 400, 400]);
    expect(response.status).toBe(429);
    expect(response.headers['content-type']).toMatch(
      /application\/problem\+json/,
    );
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Trop de requêtes',
      status: 429,
      detail: THROTTLE_ERROR_MESSAGE,
      instance: '/api/v1/auth/tokens',
    });
  });

  it('répond 429 à la 6e requête sur POST /users', async () => {
    const statuses = await sendRepeatedly(5, () =>
      request(server()).post('/api/v1/users').send({}),
    );

    const response = await request(server()).post('/api/v1/users').send({});

    expect(statuses).toEqual([400, 400, 400, 400, 400]);
    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBeDefined();
    expect(response.body.detail).toBe(THROTTLE_ERROR_MESSAGE);
  });

  it('ne limite jamais GET /health', async () => {
    const statuses = await sendRepeatedly(120, () =>
      request(server()).get('/api/v1/health'),
    );

    expect(statuses.every((status) => status === 200)).toBe(true);
  });

  it('applique la limite avant le guard JWT : 401 pour 100 requêtes, puis 429', async () => {
    const statuses = await sendRepeatedly(100, () =>
      request(server()).get('/api/v1/users/me'),
    );

    const response = await request(server()).get('/api/v1/users/me');

    expect(statuses.every((status) => status === 401)).toBe(true);
    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBeDefined();
  });
});

describe('Adresse IP derrière un proxy (TRUST_PROXY_HOPS)', () => {
  async function loginStatusesWithForwardedIps(
    testApp: SecurityTestApp,
  ): Promise<number[]> {
    const statuses: number[] = [];
    for (let index = 0; index < 6; index++) {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/v1/auth/tokens')
        .set('X-Forwarded-For', `203.0.113.${index}`)
        .send({});
      statuses.push(response.status);
    }
    return statuses;
  }

  it('ignore X-Forwarded-For par défaut : changer cet en-tête ne contourne pas la limite', async () => {
    const testApp = await createSecurityTestApp();

    const statuses = await loginStatusesWithForwardedIps(testApp);
    await testApp.app.close();

    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('lit X-Forwarded-For quand TRUST_PROXY_HOPS vaut 1', async () => {
    const testApp = await createSecurityTestApp([], [], {
      TRUST_PROXY_HOPS: '1',
    });

    const statuses = await loginStatusesWithForwardedIps(testApp);
    await testApp.app.close();

    expect(statuses).toEqual([400, 400, 400, 400, 400, 400]);
  });
});
