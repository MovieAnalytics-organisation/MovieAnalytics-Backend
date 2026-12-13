import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { DAILY_LISTS } from './daily-list-bronze.schema';

export const BRONZE_TYPES = ['movie', ...DAILY_LISTS] as const;

export type BronzeType = (typeof BRONZE_TYPES)[number];

@Schema({ collection: 'bronze', discriminatorKey: 'type', versionKey: false })
export class Bronze {
  @Prop({ type: String, required: true, enum: BRONZE_TYPES })
  type: BronzeType;
}

export type BronzeDocument = HydratedDocument<Bronze>;

export const BronzeSchema = SchemaFactory.createForClass(Bronze);

BronzeSchema.index(
  { type: 1, date: 1, region: 1, page: 1 },
  {
    unique: true,
    partialFilterExpression: { type: { $in: [...DAILY_LISTS] } },
  },
);
