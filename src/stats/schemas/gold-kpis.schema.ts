
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Paramètres utilisés par le pipeline pour calculer les indicateurs
@Schema({ _id: false, versionKey: false })
export class GoldKpisParameters {
  @Prop({ type: Number })
  minVotes: number;

  @Prop({ type: Number })
  minRating: number;

  @Prop({ type: String })
  topLanguageSelection: string;
}

export const GoldKpisParametersSchema =
  SchemaFactory.createForClass(GoldKpisParameters);

// Collection écrite par le pipeline Python (#34) : l'API ne fait que la lire
@Schema({ collection: 'gold_kpis', versionKey: false })
export class GoldKpis {
  @Prop({ type: Number, default: 0 })
  totalMovies: number;

  @Prop({ type: Number, default: 0 })
  ratedMovies: number;

  @Prop({ type: Number, default: 0 })
  averageRating: number | null;

  @Prop({ type: String, default: null })
  topGenre: string | null;

  @Prop({ type: String, default: null })
  mostRepresentedGenre: string | null;

  @Prop({ type: String, default: null })
  topRatedLanguage: string | null;

  @Prop({ type: Number, default: null })
  nowPlayingCount: number | null;

  @Prop({ type: Date, default: null })
  nowPlayingDate: Date | null;

  @Prop({ type: GoldKpisParametersSchema, default: null })
  parameters: GoldKpisParameters | null;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

export type GoldKpisDocument = HydratedDocument<GoldKpis>;

export const GoldKpisSchema = SchemaFactory.createForClass(GoldKpis);
