import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';

import { AdminModule } from './admin/admin.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import Joi from 'joi';
import { AuthModule } from './auth/auth.module';
import { CollectModule } from './collect/collect.module';
import databaseConfig from './config/database.config';
import {
  DEFAULT_CLIENT_URL,
  GLOBAL_THROTTLE,
  isValidClientOrigin,
  parseClientOrigins,
  THROTTLE_ERROR_MESSAGE,
} from './config/security.config';
import { HealthModule } from './health/health.module';
import { ListsModule } from './lists/lists.module';
import { MoviesModule } from './movies/movies.module';
import { PipelineModule } from './pipeline/pipeline.module';
import { StatsModule } from './stats/stats.module';
import { UsersModule } from './users/users.module';
import { WatchlistModule } from './watchlist/watchlist.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'test', 'production')
          .default('development'),

        PORT: Joi.number().port().default(3000),

        MONGODB_URI: Joi.string()
          .pattern(/^mongodb(\+srv)?:\/\/\S+$/)
          .required()
          .messages({
            'any.required': 'MONGODB_URI est obligatoire',
            'string.empty': 'MONGODB_URI est obligatoire',
            'string.pattern.base':
              'MONGODB_URI doit commencer par mongodb:// ou mongodb+srv:// et ne contenir aucun espace',
          }),
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.string()
          .pattern(/^[1-9]\d*[smhd]$/)
          .default('1h'),
        CLIENT_URL: Joi.string()
          .custom((value: string, helpers) => {
            const origins = parseClientOrigins(value);

            if (origins.length === 0 || !origins.every(isValidClientOrigin)) {
              return helpers.message({
                custom:
                  'CLIENT_URL doit contenir une ou plusieurs origines http ou https séparées par des virgules, sans chemin ni barre oblique finale',
              });
            }

            return value;
          })
          .when('NODE_ENV', {
            is: 'production',
            then: Joi.required(),
            otherwise: Joi.optional().default(DEFAULT_CLIENT_URL),
          }),
        TRUST_PROXY_HOPS: Joi.number()
          .integer()
          .min(0)
          .when('NODE_ENV', {
            is: 'production',
            then: Joi.required(),
            otherwise: Joi.optional().default(0),
          }),
        PYTHON_BIN: Joi.string().default('python3'),
        PIPELINE_SCRIPT: Joi.string().default('pipeline/run.py'),
        PIPELINE_TIMEOUT_MS: Joi.number().integer().min(1000).default(7200000),
        PIPELINE_CRON_ENABLED: Joi.string()
          .valid('true', 'false')
          .default('false'),
        TMDB_API_KEY: Joi.string().allow('').optional(),
      }),
      validationOptions: {
        libraryOptions: {
          allowUnknown: true,
          abortEarly: false,
        },
      },
    }),

    // Connexion à MongoDB
    ThrottlerModule.forRoot({
      throttlers: [GLOBAL_THROTTLE],
      errorMessage: THROTTLE_ERROR_MESSAGE,
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('database.uri'),
        autoIndex: configService.get<string>('NODE_ENV') !== 'production',
      }),
    }),

    // Activer les tâches automatiques
    ScheduleModule.forRoot(),

    // Modules de l'application
    HealthModule,
    MoviesModule,
    PipelineModule,
    AdminModule,
    CollectModule,
    ListsModule,
    StatsModule,
    UsersModule,
    AuthModule,
    WatchlistModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
