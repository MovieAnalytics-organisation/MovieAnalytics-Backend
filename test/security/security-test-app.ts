import { INestApplication, ModuleMetadata, Type } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { hash } from 'bcrypt';
import { Types } from 'mongoose';
import { App } from 'supertest/types';
import { AuthModule } from '../../src/auth/auth.module';
import {
  GLOBAL_THROTTLE,
  THROTTLE_ERROR_MESSAGE,
} from '../../src/config/security.config';
import { configureApp } from '../../src/configure-app';
import { HealthModule } from '../../src/health/health.module';
import type { Role } from '../../src/users/schemas/user.schema';
import { User } from '../../src/users/schemas/user.schema';
import { UsersModule } from '../../src/users/users.module';

export const TEST_JWT_SECRET = 'secret-de-test-pour-jest-0123456789abcdef';
export const OTHER_JWT_SECRET = 'un-autre-secret-de-test-0123456789abcdef';
export const TEST_CLIENT_URL = 'http://localhost:5173';
export const TEST_PASSWORD = 'MotDePasse123';
export const TEST_BCRYPT_COST = 4;

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  role: Role;
  movieIds: number[];
  createdAt: Date;
}

type PublicUser = Omit<StoredUser, 'passwordHash'>;

function withoutPasswordHash(user: StoredUser): PublicUser {
  const { passwordHash: _passwordHash, ...publicUser } = user;
  return publicUser;
}

export class InMemoryUserModel {
  readonly users: StoredUser[] = [];

  create(
    data: Omit<StoredUser, 'id' | 'movieIds' | 'createdAt'>,
  ): Promise<PublicUser> {
    if (this.users.some((user) => user.email === data.email)) {
      return Promise.reject(
        Object.assign(new Error('E11000 duplicate key error'), {
          code: 11000,
        }),
      );
    }

    const user: StoredUser = {
      id: new Types.ObjectId().toHexString(),
      movieIds: [],
      createdAt: new Date(),
      ...data,
    };
    this.users.push(user);
    return Promise.resolve(withoutPasswordHash(user));
  }

  findById(id: string) {
    const user = this.users.find((candidate) => candidate.id === id);
    return {
      exec: () => Promise.resolve(user ? withoutPasswordHash(user) : null),
    };
  }

  findOne(filter: { email: string }) {
    const user = this.users.find(
      (candidate) => candidate.email === filter.email,
    );
    return {
      select: (projection: string) => ({
        exec: () =>
          Promise.resolve(
            !user
              ? null
              : projection === '+passwordHash'
                ? { ...user }
                : withoutPasswordHash(user),
          ),
      }),
    };
  }

  async addUser(email: string, role: Role): Promise<StoredUser> {
    const user: StoredUser = {
      id: new Types.ObjectId().toHexString(),
      email,
      passwordHash: await hash(TEST_PASSWORD, TEST_BCRYPT_COST),
      role,
      movieIds: [],
      createdAt: new Date(),
    };
    this.users.push(user);
    return user;
  }

  removeUser(id: string): void {
    const index = this.users.findIndex((user) => user.id === id);
    this.users.splice(index, 1);
  }
}

export interface SecurityTestApp {
  app: INestApplication<App>;
  userModel: InMemoryUserModel;
  signToken: (
    payload: Record<string, unknown>,
    options?: JwtSignOptions,
  ) => string;
}

export function setTestEnvironment(
  environment: Record<string, string> = {},
): void {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.CLIENT_URL = TEST_CLIENT_URL;
  process.env.TRUST_PROXY_HOPS = '0';
  process.env.PIPELINE_CRON_ENABLED = 'false';
  Object.assign(process.env, environment);
}

export async function createSecurityTestApp(
  extraModules: ModuleMetadata['imports'] = [],
  overrides: { provider: Type | string; useValue: unknown }[] = [],
  environment: Record<string, string> = {},
): Promise<SecurityTestApp> {
  setTestEnvironment(environment);

  const userModel = new InMemoryUserModel();

  let builder = Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      ThrottlerModule.forRoot({
        throttlers: [GLOBAL_THROTTLE],
        errorMessage: THROTTLE_ERROR_MESSAGE,
      }),
      HealthModule,
      UsersModule,
      AuthModule,
      ...extraModules,
    ],
    providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
  })
    .overrideProvider(getModelToken(User.name))
    .useValue(userModel);

  for (const override of overrides) {
    builder = builder
      .overrideProvider(override.provider)
      .useValue(override.useValue);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: false,
  });
  configureApp(app);
  await app.init();

  const jwtService = app.get(JwtService);

  return {
    app,
    userModel,
    signToken: (payload, options) => jwtService.sign(payload, options),
  };
}

export function newObjectId(): string {
  return new Types.ObjectId().toHexString();
}
