import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const ROLES = ['user', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const MAX_SAVED_MOVIES = 500;

@Schema({
  collection: 'users',
  versionKey: false,
  timestamps: { createdAt: true, updatedAt: false },
})
export class User {
  @Prop({ type: String, required: true, lowercase: true, trim: true })
  email: string;

  @Prop({ type: String, required: true, select: false })
  passwordHash: string;

  @Prop({ type: String, enum: ROLES, default: 'user' })
  role: Role;

  @Prop({
    type: [Number],
    default: [],
    validate: {
      validator: (movieIds: number[]) => movieIds.length <= MAX_SAVED_MOVIES,
      message: `Ma liste peut contenir au plus ${MAX_SAVED_MOVIES} films.`,
    },
  })
  movieIds: number[];

  createdAt: Date;
}

export type UserDocument = HydratedDocument<User>;

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index({ email: 1 }, { unique: true });
