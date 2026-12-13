import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { DAILY_LISTS } from '../../collect/schemas/daily-list-bronze.schema';

export const SILVER_TYPES = ['movie', ...DAILY_LISTS] as const;

export type SilverType = (typeof SILVER_TYPES)[number];

@Schema({ collection: 'silver', discriminatorKey: 'type', versionKey: false })
export class Silver {
  @Prop({ type: String, required: true, enum: SILVER_TYPES })
  type: SilverType;
}

export type SilverDocument = HydratedDocument<Silver>;

export const SilverSchema = SchemaFactory.createForClass(Silver);

const dailyListsOnly = { type: { $in: [...DAILY_LISTS] } };

SilverSchema.index(
  { type: 1, movieId: 1, date: 1 },
  { unique: true, partialFilterExpression: dailyListsOnly },
);
SilverSchema.index(
  { type: 1, date: 1 },
  { partialFilterExpression: dailyListsOnly },
);
