import request from 'supertest';
import {
  createSecurityTestApp,
  SecurityTestApp,
} from './security/security-test-app';

describe('Application (e2e)', () => {
  let testApp: SecurityTestApp;

  beforeAll(async () => {
    testApp = await createSecurityTestApp();
  });

  it('/api/v1/health (GET)', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.body.service).toBe('bookmymovie-api');
  });

  afterAll(async () => {
    await testApp.app.close();
  });
});