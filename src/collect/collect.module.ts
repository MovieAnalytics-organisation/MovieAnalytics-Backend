import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Bronze, BronzeSchema } from './schemas/bronze.schema';
import {
  DAILY_LISTS,
  DailyListBronze,
  DailyListBronzeSchema,
} from './schemas/daily-list-bronze.schema';
import { MovieBronze, MovieBronzeSchema } from './schemas/movie-bronze.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Bronze.name,
        schema: BronzeSchema,
        discriminators: [
          { name: MovieBronze.name, schema: MovieBronzeSchema, value: 'movie' },
          ...DAILY_LISTS.map((list) => ({
            name: `${DailyListBronze.name}_${list}`,
            schema: DailyListBronzeSchema,
            value: list,
          })),
        ],
      },
    ]),
  ],
  exports: [MongooseModule],
})
export class CollectModule {}
