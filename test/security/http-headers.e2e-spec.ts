import request from 'supertest';
import {
  createSecurityTestApp,
  SecurityTestApp,
  TEST_CLIENT_URL,
} from './security-test-app';

describe('En-têtes HTTP de sécurité (Helmet et CORS)', () => {
  let testApp: SecurityTestApp;

  beforeAll(async () => {
    testApp = await createSecurityTestApp();
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const server = () => testApp.app.getHttpServer();

  it('retire X-Powered-By et ajoute les en-têtes de Helmet', async () => {
    const response = await request(server()).get('/api/v1/health');

    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeDefined();
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('ne donne pas Access-Control-Allow-Origin à une origine inconnue', async () => {
    const response = await request(server())
      .options('/api/v1/users/me')
      .set('Origin', 'https://site-malveillant.exemple')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('autorise la préflight de l’origine du client', async () => {
    const response = await request(server())
      .options('/api/v1/users/me')
      .set('Origin', TEST_CLIENT_URL)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(
      TEST_CLIENT_URL,
    );
    expect(response.headers['access-control-allow-headers']).toMatch(
      /Authorization/,
    );
    expect(
      response.headers['access-control-allow-credentials'],
    ).toBeUndefined();
  });
});
