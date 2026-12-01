import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { MovieSilver, MovieSilverSchema } from './schemas/movie-silver.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MovieSilver.name, schema: MovieSilverSchema },
    ]),
  ],
  controllers: [MoviesController],
  providers: [MoviesService],
  exports: [MongooseModule],
})
export class MoviesModule {}
