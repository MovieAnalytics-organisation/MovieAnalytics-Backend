import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GoldGenre, GoldGenreSchema } from './schemas/gold-genre.schema';
import { GoldKpis, GoldKpisSchema } from './schemas/gold-kpis.schema';
import {
  GoldLanguage,
  GoldLanguageSchema,
} from './schemas/gold-language.schema';
import {
  GoldPopularityRating,
  GoldPopularityRatingSchema,
} from './schemas/gold-popularity-rating.schema';
import { Gold, GoldSchema } from './schemas/gold.schema';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';
import { MoviesModule } from '../movies/movies.module';

@Module({
  imports: [
    MoviesModule,
    MongooseModule.forFeature([
      {
        name: Gold.name,
        schema: GoldSchema,
        discriminators: [
          { name: GoldKpis.name, schema: GoldKpisSchema, value: 'kpis' },
          { name: GoldGenre.name, schema: GoldGenreSchema, value: 'genre' },
          {
            name: GoldLanguage.name,
            schema: GoldLanguageSchema,
            value: 'language',
          },
          {
            name: GoldPopularityRating.name,
            schema: GoldPopularityRatingSchema,
            value: 'popularity_rating',
          },
        ],
      },
    ]),
  ],
  controllers: [StatsController],
  providers: [StatsService],
  exports: [MongooseModule],
})
export class StatsModule {}
