import { Controller, Module, Post } from '@nestjs/common';
import request from 'supertest';
import { Roles } from '../../src/common/decorators/roles.decorator';
import { MoviesModule as AdminMoviesModule } from '../../src/modules/movies/movies.module';
import { MoviesService } from '../../src/modules/movies/services/movies/movies.service';
import {
  createSecurityTestApp,
  newObjectId,
  SecurityTestApp,
} from './security-test-app';

@Controller({ path: 'admin-only-actions', version: '1' })
class AdminOnlyActionsController {
  @Post()
  @Roles('admin')
  create() {
    return { created: true };
  }
}

@Module({ controllers: [AdminOnlyActionsController] })
class AdminOnlyActionsModule {}

const fakeMoviesService = {
  findAll: () => [],
  findOne: () => undefined,
  create: () => ({ id: '2' }),
};

const FORBIDDEN_PROBLEM = {
  type: 'about:blank',
  title: 'Accès refusé',
  status: 403,
  detail: 'Accès refusé.',
};

describe('Autorisation par rôle (403)', () => {
  let testApp: SecurityTestApp;
  let userToken: string;
  let adminToken: string;

  beforeAll(async () => {
    testApp = await createSecurityTestApp(
      [AdminMoviesModule, AdminOnlyActionsModule],
      [{ provider: MoviesService, useValue: fakeMoviesService }],
    );
    const user = await testApp.userModel.addUser('user@exemple.com', 'user');
    const admin = await testApp.userModel.addUser('admin@exemple.com', 'admin');
    userToken = testApp.signToken({ sub: user.id, role: 'user' });
    adminToken = testApp.signToken({ sub: admin.id, role: 'admin' });
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const server = () => testApp.app.getHttpServer();

  it('refuse POST /movies à un utilisateur avec le rôle user', async () => {
    const response = await request(server())
      .post('/api/v1/movies')
      .set('Authorization', `Bearer ${userToken}`)
      .send({});

    expect(response.status).toBe(403);
    expect(response.headers['content-type']).toMatch(
      /application\/problem\+json/,
    );
    expect(response.body).toEqual({
      ...FORBIDDEN_PROBLEM,
      instance: '/api/v1/movies',
    });
  });

  it('laisse passer les guards sur POST /movies avec un jeton admin', async () => {
    const response = await request(server())
      .post('/api/v1/movies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});

    expect(response.status).not.toBe(401);
    expect(response.status).not.toBe(403);
  });

  it('refuse une route @Roles(admin) à un utilisateur avec le rôle user', async () => {
    const response = await request(server())
      .post('/api/v1/admin-only-actions')
      .set('Authorization', `Bearer ${userToken}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      ...FORBIDDEN_PROBLEM,
      instance: '/api/v1/admin-only-actions',
    });
  });

  it('accepte la même route @Roles(admin) avec un jeton admin', async () => {
    const response = await request(server())
      .post('/api/v1/admin-only-actions')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ created: true });
  });

  it('refuse un jeton admin dont le compte a été rétrogradé en user dans la base', async () => {
    const demoted = await testApp.userModel.addUser(
      'ancien.admin@exemple.com',
      'user',
    );
    const oldAdminToken = testApp.signToken({
      sub: demoted.id,
      role: 'admin',
    });

    const response = await request(server())
      .post('/api/v1/admin-only-actions')
      .set('Authorization', `Bearer ${oldAdminToken}`);

    expect(response.status).toBe(403);
  });

  it('refuse un jeton admin dont le compte n’existe pas dans la base', async () => {
    const ghostAdminToken = testApp.signToken({
      sub: newObjectId(),
      role: 'admin',
    });

    const response = await request(server())
      .post('/api/v1/admin-only-actions')
      .set('Authorization', `Bearer ${ghostAdminToken}`);

    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Bearer');
  });

  it('répond 401 et non 403 sur une route admin sans jeton', async () => {
    const response = await request(server()).post('/api/v1/movies').send({});

    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Bearer');
  });

  it('laisse les routes publiques des films accessibles sans jeton', async () => {
    const response = await request(server()).get('/api/v1/movies');

    expect(response.status).toBe(200);
  });
});
