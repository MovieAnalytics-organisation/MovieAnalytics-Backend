
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import Joi from 'joi';

import { AdminModule } from './admin/admin.module';
import { CollectModule } from './collect/collect.module';
import databaseConfig from './config/database.config';
import { HealthModule } from './health/health.module';
import { ListsModule } from './lists/lists.module';
import { MoviesModule } from './movies/movies.module';
import { PipelineModule } from './pipeline/pipeline.module';
import { StatsModule } from './stats/stats.module';
import { UsersModule } from './users/users.module';
import { WatchlistModule } from './watchlist/watchlist.module';

@Module({
  imports: [
    // Configuration des variables d'environnement
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'test', 'production')
          .default('development'),

        PORT: Joi.number().port().default(3000),

        MONGODB_URI: Joi.string()
          .uri({ scheme: ['mongodb', 'mongodb+srv'] })
          .required(),
      }),
      validationOptions: {
        libraryOptions: {
          allowUnknown: true,
          abortEarly: false,
        },
      },
    }),

    // Connexion à MongoDB
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('database.uri'),
        autoIndex:
          configService.get<string>('NODE_ENV') !== 'production',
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
    WatchlistModule,
  ],
})
export class AppModule {}
