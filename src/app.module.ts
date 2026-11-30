import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';
import { MoviesModule } from './movies/movies.module';

@Module({
  imports: [HealthModule, MoviesModule],
})
export class AppModule {}