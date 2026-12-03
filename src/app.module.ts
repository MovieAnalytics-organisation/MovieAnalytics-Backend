import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import Joi from 'joi';
import { AuthModule } from './auth/auth.module';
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
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.string()
          .pattern(/^[1-9]\d*[smhd]$/)
          .default('1h'),
      }),
      validationOptions: {
        libraryOptions: {
          allowUnknown: true,
          abortEarly: false,
        },
      },
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('database.uri'),
        autoIndex: configService.get<string>('NODE_ENV') !== 'production',
      }),
    }),
    HealthModule,
    MoviesModule,
    PipelineModule,
    CollectModule,
    ListsModule,
    StatsModule,
    UsersModule,
    AuthModule,
    WatchlistModule,
  ],
})
export class AppModule {}
