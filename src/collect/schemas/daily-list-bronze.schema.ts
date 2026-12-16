import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export const DAILY_LISTS = ['now_playing', 'upcoming', 'trending'] as const;
export type DailyList = (typeof DAILY_LISTS)[number];

export const LIST_DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

@Schema({ versionKey: false })
export class DailyListBronze {
  type: DailyList;

  @Prop({ type: String, required: true, match: LIST_DATE_FORMAT })
  date: string;

  @Prop({ type: String, default: 'CA' })
  region: string;

  @Prop({ type: Number, required: true })
  page: number;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  raw: Record<string, unknown>;
}

export type DailyListBronzeDocument = HydratedDocument<DailyListBronze>;

export const DailyListBronzeSchema =
  SchemaFactory.createForClass(DailyListBronze);
