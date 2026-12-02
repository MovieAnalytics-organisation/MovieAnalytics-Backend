import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Les types de déclenchement
export const PIPELINE_TRIGGERS = ['cron', 'manual'] as const;

export type PipelineTrigger =
  (typeof PIPELINE_TRIGGERS)[number];

// Les statuts possibles
export const PIPELINE_STATUSES = [
  'running',
  'success',
  'failed',
] as const;

export type PipelineStatus =
  (typeof PIPELINE_STATUSES)[number];

// Compteurs du pipeline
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

  // Type de traitement
  @Prop({ type: String, default: 'full' })
  type: string;

  // Date de début
  @Prop({
    type: Date,
    required: true,
    default: Date.now,
  })
  startedAt: Date;

  // Date de fin
  @Prop({ type: Date, default: null })
  endedAt: Date | null;

  // Durée en millisecondes
  @Prop({ type: Number, default: null })
  durationMs: number | null;

  // Code de sortie du script Python
  @Prop({ type: Number, default: null })
  exitCode: number | null;

  // Déclenchement manuel ou automatique
  @Prop({
    type: String,
    enum: PIPELINE_TRIGGERS,
    required: true,
  })
  trigger: PipelineTrigger;

  // État de l'exécution
  @Prop({
    type: String,
    enum: PIPELINE_STATUSES,
    default: 'running',
  })
  status: PipelineStatus;

  // Nombre de films traités
  @Prop({
    type: PipelineRunCountsSchema,
    default: () => ({}),
  })
  counts: PipelineRunCounts;

  // Messages d'erreur
  @Prop({ type: [String], default: [] })
  errorMessages: string[];
}

// Type du document MongoDB
export type PipelineRunDocument =
  HydratedDocument<PipelineRun>;

// Créer le schéma Mongoose
export const PipelineRunSchema =
  SchemaFactory.createForClass(PipelineRun);

// Index pour retrouver les dernières exécutions
PipelineRunSchema.index({ startedAt: -1 });
