import request from 'supertest';
import {
  createSecurityTestApp,
  newObjectId,
  OTHER_JWT_SECRET,
  SecurityTestApp,
  TEST_PASSWORD,
} from './security-test-app';

const TOKEN_ERROR = 'Jeton manquant, invalide ou expiré.';

function expectUnauthorizedProblem(response: request.Response): void {
  expect(response.status).toBe(401);
  expect(response.headers['content-type']).toMatch(
    /application\/problem\+json/,
  );
  expect(response.headers['www-authenticate']).toBe('Bearer');
  expect(response.body).toMatchObject({
    type: 'about:blank',
    title: 'Non authentifié',
    status: 401,
  });
}

describe('Authentification (401)', () => {
  let testApp: SecurityTestApp;
  let userId: string;

  beforeAll(async () => {
    testApp = await createSecurityTestApp();
    const user = await testApp.userModel.addUser(
      'marie.tremblay@exemple.com',
      'user',
    );
    userId = user.id;
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const server = () => testApp.app.getHttpServer();

  it('refuse GET /users/me sans jeton en Problem Details avec WWW-Authenticate', async () => {
    const response = await request(server()).get('/api/v1/users/me');

    expectUnauthorizedProblem(response);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Non authentifié',
      status: 401,
      detail: TOKEN_ERROR,
      instance: '/api/v1/users/me',
    });
  });

  it('refuse un jeton dont la signature a été modifiée', async () => {
    const token = testApp.signToken({ sub: userId, role: 'user' });
    const [header, payload, signature] = token.split('.');
    const lastCharacter = signature.endsWith('A') ? 'B' : 'A';
    const tamperedToken = `${header}.${payload}.${signature.slice(0, -1)}${lastCharacter}`;

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${tamperedToken}`);

    expectUnauthorizedProblem(response);
    expect(response.body.detail).toBe(TOKEN_ERROR);
  });

  it('refuse un jeton dont le rôle a été changé sans nouvelle signature', async () => {
    const token = testApp.signToken({ sub: userId, role: 'user' });
    const [header, , signature] = token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: userId, role: 'admin' }),
    ).toString('base64url');

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${header}.${forgedPayload}.${signature}`);

    expectUnauthorizedProblem(response);
  });

  it('refuse un jeton signé avec un autre secret', async () => {
    const token = testApp.signToken(
      { sub: userId, role: 'user' },
      { secret: OTHER_JWT_SECRET },
    );

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expectUnauthorizedProblem(response);
  });

  it('refuse un jeton expiré', async () => {
    const token = testApp.signToken(
      { sub: userId, role: 'user' },
      { expiresIn: -60 },
    );

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expectUnauthorizedProblem(response);
  });

  it('refuse un jeton non signé avec l’algorithme none', async () => {
    const header = Buffer.from(
      JSON.stringify({ alg: 'none', typ: 'JWT' }),
    ).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: userId, role: 'admin' }),
    ).toString('base64url');

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${header}.${payload}.`);

    expectUnauthorizedProblem(response);
  });

  it.each([
    ['sans rôle', { sub: newObjectId() }],
    ['avec un rôle inconnu', { sub: newObjectId(), role: 'superadmin' }],
    ['sans identifiant', { role: 'user' }],
    [
      'avec un identifiant qui n’est pas un ObjectId',
      { sub: 'abc', role: 'user' },
    ],
  ])('refuse un jeton bien signé %s', async (_case, payload) => {
    const token = testApp.signToken(payload);

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expectUnauthorizedProblem(response);
  });

  it('refuse un en-tête Authorization qui n’utilise pas le schéma Bearer', async () => {
    const token = testApp.signToken({ sub: userId, role: 'user' });

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Basic ${token}`);

    expectUnauthorizedProblem(response);
  });

  it('répond 404 en Problem Details à une route inconnue sans jeton, car NestJS ne lance pas les guards hors des routes', async () => {
    const response = await request(server()).get('/api/v1/route-inconnue');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(
      /application\/problem\+json/,
    );
    expect(response.headers['www-authenticate']).toBeUndefined();
    expect(response.body).toMatchObject({
      title: 'Ressource introuvable',
      status: 404,
      instance: '/api/v1/route-inconnue',
    });
  });

  it('laisse GET /health accessible sans jeton', async () => {
    const response = await request(server()).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
  });

  it('laisse POST /users passer le guard : un corps vide donne 400', async () => {
    const response = await request(server()).post('/api/v1/users').send({});

    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(
      /application\/problem\+json/,
    );
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        "L'adresse courriel est invalide.",
        'Le mot de passe doit contenir au moins 8 caractères.',
      ]),
    );
  });

  it('laisse POST /auth/tokens passer le guard : un corps vide donne 400', async () => {
    const response = await request(server())
      .post('/api/v1/auth/tokens')
      .send({});

    expect(response.status).toBe(400);
  });

  it('répond 401 sur POST /auth/tokens avec un mauvais mot de passe, sans révéler si le compte existe', async () => {
    const wrongPassword = await request(server())
      .post('/api/v1/auth/tokens')
      .send({
        email: 'marie.tremblay@exemple.com',
        password: 'MauvaisMotDePasse',
      });
    const unknownEmail = await request(server())
      .post('/api/v1/auth/tokens')
      .send({ email: 'inconnu@exemple.com', password: TEST_PASSWORD });

    expectUnauthorizedProblem(wrongPassword);
    expectUnauthorizedProblem(unknownEmail);
    expect(wrongPassword.body.detail).toBe(
      'Courriel ou mot de passe invalide.',
    );
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('refuse le jeton encore valide d’un compte supprimé', async () => {
    const deletedUser = await testApp.userModel.addUser(
      'supprime@exemple.com',
      'user',
    );
    const token = testApp.signToken({ sub: deletedUser.id, role: 'user' });
    testApp.userModel.removeUser(deletedUser.id);

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expectUnauthorizedProblem(response);
    expect(response.body.detail).toBe(TOKEN_ERROR);
  });

  it('refuse à l’inscription un mot de passe de plus de 72 octets, même sous 72 caractères', async () => {
    const response = await request(server())
      .post('/api/v1/users')
      .send({ email: 'accents@exemple.com', password: `${'é'.repeat(36)}A` });

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual([
      'Le mot de passe doit contenir au plus 72 octets (une lettre accentuée compte pour 2 octets).',
    ]);
  });

  it('refuse à la connexion un mot de passe de plus de 72 octets', async () => {
    const response = await request(server())
      .post('/api/v1/auth/tokens')
      .send({ email: 'marie.tremblay@exemple.com', password: 'a'.repeat(73) });

    expect(response.status).toBe(400);
  });

  it('donne un jeton valide qui ouvre GET /users/me sans jamais renvoyer passwordHash', async () => {
    const login = await request(server()).post('/api/v1/auth/tokens').send({
      email: '  Marie.Tremblay@Exemple.com ',
      password: TEST_PASSWORD,
    });

    expect(login.status).toBe(201);
    expect(login.headers['cache-control']).toBe('no-store');
    expect(login.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600 });

    const response = await request(server())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: userId,
      email: 'marie.tremblay@exemple.com',
      role: 'user',
      createdAt: expect.any(String),
    });
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });
});
