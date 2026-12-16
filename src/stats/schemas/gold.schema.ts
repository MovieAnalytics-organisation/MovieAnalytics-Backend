import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const GOLD_TYPES = [
  'genre',
  'language',
  'popularity_rating',
  'kpis',
] as const;

export type GoldType = (typeof GOLD_TYPES)[number];

@Schema({ collection: 'gold', discriminatorKey: 'type', versionKey: false })
export class Gold {
  @Prop({ type: String, required: true, enum: GOLD_TYPES })
  type: GoldType;
}

export type GoldDocument = HydratedDocument<Gold>;

export const GoldSchema = SchemaFactory.createForClass(Gold);
