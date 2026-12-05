import { ApiProperty } from '@nestjs/swagger';
import {
  PIPELINE_STATUSES,
  PIPELINE_TRIGGERS,
} from '../schemas/pipeline-run.schema';
import type {
  PipelineStatus,
  PipelineTrigger,
} from '../schemas/pipeline-run.schema';

export class PipelineRunStartedDto {
  @ApiProperty({
    description: "Identifiant de l'exécution",
    example: '6741a3e4c1d2e3f4a5061930',
  })
  id: string;

  @ApiProperty({ description: 'Type de traitement', example: 'full' })
  type: string;

  @ApiProperty({
    description: 'Déclencheur',
    enum: PIPELINE_TRIGGERS,
    example: 'manual',
  })
  trigger: PipelineTrigger;

  @ApiProperty({
    description: "Statut de l'exécution au moment de la réponse",
    enum: PIPELINE_STATUSES,
    example: 'running',
  })
  status: PipelineStatus;

  @ApiProperty({
    description: 'Date de début (ISO 8601, UTC)',
    type: String,
    format: 'date-time',
    example: '2026-12-04T20:30:00.000Z',
  })
  startedAt: Date;
}
