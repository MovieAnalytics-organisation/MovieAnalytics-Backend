
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Types de déclenchement
export const PIPELINE_TRIGGERS = [
  'scheduled',
  'manual',
] as const;

export type PipelineTrigger =
  (typeof PIPELINE_TRIGGERS)[number];

// Statuts du pipeline
export const PIPELINE_STATUSES = [
  'running',
  'succeeded',
  'failed',
] as const;

export type PipelineStatus =
  (typeof PIPELINE_STATUSES)[number];

// Volumes de données traitées
@Schema({ _id: false, versionKey: false })
export class PipelineRunCounts {
  @Prop({ type: Number, default: 0 })
  fetched: number;

  @Prop({ type: Number, default: 0 })
  inserted: number;

  @Prop({ type: Number, default: 0 })
  updated: number;

  @Prop({ type: Number, default: 0 })
  rejected: number;
}

export const PipelineRunCountsSchema =
  SchemaFactory.createForClass(PipelineRunCounts);

// Collection MongoDB : pipeline_runs
@Schema({
  collection: 'pipeline_runs',
  versionKey: false,
})
export class PipelineRun {

  @Prop({ type: String, default: 'full' })
  type: string;

  @Prop({
    type: Date,
    required: true,
    default: Date.now,
  })
  startedAt: Date;

  @Prop({ type: Date, default: null })
  endedAt: Date | null;

  @Prop({ type: Number, default: null })
  durationMs: number | null;

  @Prop({ type: Number, default: null })
  exitCode: number | null;

  @Prop({
    type: String,
    enum: PIPELINE_TRIGGERS,
    required: true,
  })
  trigger: PipelineTrigger;

  @Prop({
    type: String,
    enum: PIPELINE_STATUSES,
    default: 'running',
  })
  status: PipelineStatus;

  // null signifie que Python n'a pas fourni les volumes
  @Prop({
    type: PipelineRunCountsSchema,
    default: null,
  })
  counts: PipelineRunCounts | null;

  @Prop({ type: [String], default: [] })
  errorMessages: string[];
}

export type PipelineRunDocument =
  HydratedDocument<PipelineRun>;

export const PipelineRunSchema =
  SchemaFactory.createForClass(PipelineRun);

PipelineRunSchema.index({ startedAt: -1 });
