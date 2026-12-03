import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { QueryPipelineRunsDto } from './dto/query-pipeline-runs.dto';
import { PipelineService } from './pipeline.service';

// TODO : ajouter @UseGuards(JwtAuthGuard, RolesGuard) et @Roles('admin')
// quand l'epic #50 (authentification) sera dans develop.

@ApiTags('Pipeline')
@Controller('admin')
export class PipelineController {
  constructor(private readonly pipelineService: PipelineService) {}

  @Get('pipeline/runs')
  @ApiOperation({
    summary: 'Historique des exécutions du pipeline (administrateur)',
  })
  @ApiOkResponse({
    description:
      "Une page d'exécutions, de la plus récente à la plus ancienne.",
  })
  @ApiBadRequestResponse({ description: 'Paramètres invalides.' })
  findRuns(@Query() query: QueryPipelineRunsDto) {
    return this.pipelineService.findRuns(query);
  }

  @Get('pipeline/runs/:id')
  @ApiOperation({
    summary: "Détail d'une exécution du pipeline (administrateur)",
  })
  @ApiParam({
    name: 'id',
    description: "Identifiant de l'exécution",
    example: '6741a3e4c1d2e3f4a5061930',
  })
  @ApiOkResponse({ description: "L'exécution demandée." })
  @ApiBadRequestResponse({ description: 'Identifiant invalide.' })
  @ApiNotFoundResponse({
    description: 'Aucune exécution avec cet identifiant.',
  })
  findRun(@Param('id') id: string) {
    return this.pipelineService.findRun(id);
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Indicateurs de fonctionnement du pipeline (administrateur)',
  })
  @ApiOkResponse({
    description:
      "Nombre d'exécutions, taux de réussite, durée moyenne, dernière exécution.",
  })
  getAdminStats() {
    return this.pipelineService.getAdminStats();
  }
}
