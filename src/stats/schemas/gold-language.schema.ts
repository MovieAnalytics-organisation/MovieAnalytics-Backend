import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Collection écrite par le pipeline Python (#31) : une ligne par langue
// Question 2 : langues avec le plus de films bien notés
@Schema({ collection: 'gold_languages', versionKey: false })
export class GoldLanguage {
  // Code ISO 639-1 de la langue originale (ex. « en », « ja »)
  @Prop({ type: String, required: true })
  language: string;

  @Prop({ type: Number, default: 0 })
  movieCount: number;

  // Films bien notés (note ≥ 7 et au moins 100 votes, voir gold_kpis.parameters)
  @Prop({ type: Number, default: 0 })
  wellRatedCount: number;

  // Part des films de cette langue qui sont bien notés, en %
  @Prop({ type: Number, default: 0 })
  percentage: number;
}

export type GoldLanguageDocument = HydratedDocument<GoldLanguage>;

export const GoldLanguageSchema = SchemaFactory.createForClass(GoldLanguage);