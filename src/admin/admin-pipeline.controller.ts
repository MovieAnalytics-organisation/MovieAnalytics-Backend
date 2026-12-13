import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { ProblemDetailsDto } from '../common/dto/problem-details.dto';
import { PipelineRunStartedDto } from '../pipeline/dto/pipeline-run-started.dto';
import {
  PIPELINE_ALREADY_RUNNING_MESSAGE,
  PipelineService,
} from '../pipeline/pipeline.service';

@ApiTags('Pipeline')
@ApiBearerAuth('bearer')
@Roles('admin')
@Controller('admin/pipeline')
export class AdminPipelineController {
  constructor(private readonly pipelineService: PipelineService) {}

  @Post('run')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Lancer le pipeline manuellement (administrateur)',
    description:
      "Crée une exécution avec le déclencheur manual et lance le traitement en arrière-plan. Suivre l'avancement avec GET /admin/pipeline/runs/{id}.",
  })
  @ApiAcceptedResponse({
    description: "L'exécution a été créée et le traitement a commencé.",
    type: PipelineRunStartedDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Jeton manquant, invalide ou expiré.',
    type: ProblemDetailsDto,
  })
  @ApiForbiddenResponse({
    description: 'Réservé au rôle admin.',
    type: ProblemDetailsDto,
  })
  @ApiConflictResponse({
    description: PIPELINE_ALREADY_RUNNING_MESSAGE,
    type: ProblemDetailsDto,
    example: {
      type: 'about:blank',
      title: "Conflit avec l'état actuel",
      status: 409,
      detail: PIPELINE_ALREADY_RUNNING_MESSAGE,
      instance: '/api/v1/admin/pipeline/run',
    },
  })
  startRun(): Promise<PipelineRunStartedDto> {
    return this.pipelineService.startManualRun();
  }

  @Post('run/quick')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Lancer une collecte rapide' })
  @ApiAcceptedResponse({
    description: 'Collecte rapide lancée.',
    type: PipelineRunStartedDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Jeton invalide ou manquant.',
    type: ProblemDetailsDto,
  })
  @ApiForbiddenResponse({
    description: 'Réservé au rôle admin.',
    type: ProblemDetailsDto,
  })
  @ApiConflictResponse({
    description: PIPELINE_ALREADY_RUNNING_MESSAGE,
    type: ProblemDetailsDto,
  })
  startQuickRun(): Promise<PipelineRunStartedDto> {
    return this.pipelineService.startManualRun('quick');
  }
}
