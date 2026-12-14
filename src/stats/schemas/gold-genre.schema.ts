import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ versionKey: false })
export class GoldGenre {
  type: 'genre';

  @Prop({ type: String, required: true })
  genre: string;

  // Question 1 : genres les plus représentés
  @Prop({ type: Number, default: 0 })
  movieCount: number;

  // Question 3 : genres les mieux notés (films avec au moins minVotes votes)
  @Prop({ type: Number, default: 0 })
  averageRating: number;

  @Prop({ type: Number, default: 0 })
  medianRating: number;

  @Prop({ type: Number, default: 0 })
  ratedMovieCount: number;

  @Prop({ type: Number, default: 0 })
  minVotes: number;

  @Prop({ type: Number, default: 0 })
  totalVotes: number;

  @Prop({ type: Number, default: 0 })
  averagePopularity: number;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

export type GoldGenreDocument = HydratedDocument<GoldGenre>;

export const GoldGenreSchema = SchemaFactory.createForClass(GoldGenre);

GoldGenreSchema.index(
  { type: 1, genre: 1 },
  { unique: true, partialFilterExpression: { type: 'genre' } },
);
