import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Coefficients de corrélation entre la popularité et la note
@Schema({ _id: false, versionKey: false })
export class Correlation {
  @Prop({ type: Number, default: null })
  pearson: number | null;

  @Prop({ type: Number, default: null })
  spearman: number | null;

  // Nombre de films utilisés pour le calcul
  @Prop({ type: Number, default: 0 })
  n: number;
}

export const CorrelationSchema = SchemaFactory.createForClass(Correlation);

// Un point du nuage de points (un film)
@Schema({ _id: false, versionKey: false })
export class PopularityRatingPoint {
  @Prop({ type: Number })
  tmdbId: number;

  @Prop({ type: String })
  title: string;

  @Prop({ type: Number })
  popularity: number;

  @Prop({ type: Number })
  voteAverage: number;
}

export const PopularityRatingPointSchema = SchemaFactory.createForClass(
  PopularityRatingPoint,
);

// Collection écrite par le pipeline Python (#33)
// Question 4 : relation entre la popularité et la note
// Un document global (genre: null) et un document par genre
@Schema({ collection: 'gold_popularity_rating', versionKey: false })
export class GoldPopularityRating {
  @Prop({ type: String, default: null })
  genre: string | null;

  @Prop({ type: Number, default: 0 })
  minVotes: number;

  @Prop({ type: CorrelationSchema })
  correlation: Correlation;

  // Échantillon de films pour le nuage de points (au plus maxSampleSize)
  @Prop({ type: [PopularityRatingPointSchema], default: [] })
  data: PopularityRatingPoint[];

  @Prop({ type: Number, default: 0 })
  maxSampleSize: number;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

export type GoldPopularityRatingDocument =
  HydratedDocument<GoldPopularityRating>;

export const GoldPopularityRatingSchema =
  SchemaFactory.createForClass(GoldPopularityRating);