import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DAILY_LISTS } from '../collect/schemas/daily-list-bronze.schema';
import { Silver, SilverSchema } from '../movies/schemas/silver.schema';
import {
  DailyListSilver,
  DailyListSilverSchema,
} from './schemas/daily-list-silver.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Silver.name,
        schema: SilverSchema,
        discriminators: DAILY_LISTS.map((list) => ({
          name: `${DailyListSilver.name}_${list}`,
          schema: DailyListSilverSchema,
          value: list,
        })),
      },
    ]),
  ],
  exports: [MongooseModule],
})
export class ListsModule {}
