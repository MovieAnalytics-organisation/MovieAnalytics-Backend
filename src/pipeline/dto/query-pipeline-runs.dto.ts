import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  PIPELINE_STATUSES,
  PIPELINE_TRIGGERS,
} from '../schemas/pipeline-run.schema';
import type {
  PipelineStatus,
  PipelineTrigger,
} from '../schemas/pipeline-run.schema';

export class QueryPipelineRunsDto {
  @ApiPropertyOptional({
    description: 'Numéro de page',
    example: 1,
    minimum: 1,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Exécutions par page',
    example: 20,
    minimum: 1,
    maximum: 50,
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;

  @ApiPropertyOptional({
    description: "Statut de l'exécution",
    enum: PIPELINE_STATUSES,
  })
  @IsOptional()
  @IsIn(PIPELINE_STATUSES)
  status?: PipelineStatus;

  @ApiPropertyOptional({ description: 'Déclencheur', enum: PIPELINE_TRIGGERS })
  @IsOptional()
  @IsIn(PIPELINE_TRIGGERS)
  trigger?: PipelineTrigger;
}
