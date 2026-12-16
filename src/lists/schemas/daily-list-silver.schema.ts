import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { LIST_DATE_FORMAT } from '../../collect/schemas/daily-list-bronze.schema';
import type { DailyList } from '../../collect/schemas/daily-list-bronze.schema';
import { MovieSilver } from '../../movies/schemas/movie-silver.schema';

@Schema({ versionKey: false })
export class DailyListSilver {
  type: DailyList;

  @Prop({ type: Number, ref: MovieSilver.name, required: true })
  movieId: number;

  @Prop({ type: String, required: true, match: LIST_DATE_FORMAT })
  date: string;

  @Prop({ type: Number, required: true })
  rank: number;
}

export type DailyListSilverDocument = HydratedDocument<DailyListSilver>;

export const DailyListSilverSchema =
  SchemaFactory.createForClass(DailyListSilver);
