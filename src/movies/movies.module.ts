import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { MovieSilver, MovieSilverSchema } from './schemas/movie-silver.schema';
import { Silver, SilverSchema } from './schemas/silver.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Silver.name,
        schema: SilverSchema,
        discriminators: [
          { name: MovieSilver.name, schema: MovieSilverSchema, value: 'movie' },
        ],
      },
    ]),
  ],
  controllers: [MoviesController],
  providers: [MoviesService],
  exports: [MongooseModule],
})
export class MoviesModule {}
