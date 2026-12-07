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
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: GoldKpis.name, schema: GoldKpisSchema },
      { name: GoldGenre.name, schema: GoldGenreSchema },
      { name: GoldLanguage.name, schema: GoldLanguageSchema },
      { name: GoldPopularityRating.name, schema: GoldPopularityRatingSchema },
    ]),
  ],
  controllers: [StatsController],
  providers: [StatsService],
  exports: [MongooseModule],
})
export class StatsModule {}