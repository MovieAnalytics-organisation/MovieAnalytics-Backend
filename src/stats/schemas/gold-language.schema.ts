import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'gold_languages', versionKey: false })
export class GoldLanguage {
  @Prop({ type: String, required: true })
  language: string;

  @Prop({ type: Number, default: 0 })
  movieCount: number;

  @Prop({ type: Number, default: 0 })
  wellRatedCount: number;

  @Prop({ type: Number, default: 0 })
  percentage: number;
}

export type GoldLanguageDocument = HydratedDocument<GoldLanguage>;

export const GoldLanguageSchema = SchemaFactory.createForClass(GoldLanguage);

GoldLanguageSchema.index({ language: 1 }, { unique: true });
