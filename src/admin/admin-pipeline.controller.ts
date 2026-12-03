
import {
    Controller,
    Post,
    UseGuards,
  } from '@nestjs/common';
  
  import { PipelineService } from '../pipeline/pipeline.service';
  import { AdminPipelineGuard } from './admin-pipeline.guard';
  
  @Controller('admin/pipeline')
  
  // Protéger les routes du contrôleur
  @UseGuards(AdminPipelineGuard)
  export class AdminPipelineController {
  
    // Injection de dépendances vue en classe
    constructor(
      private readonly pipelineService: PipelineService,
    ) {}
  
    // Lancement manuel du pipeline Python
    @Post('run')
    async lancerManuellement() {
  
      // Exécuter le pipeline avec le déclencheur manuel
      const execution = await this.pipelineService.executer(
        'manual',
      );
  
      // Retourner les informations de l'exécution
      return {
        id: execution._id.toString(),
        type: execution.type,
        trigger: execution.trigger,
        status: execution.status,
        startedAt: execution.startedAt,
        endedAt: execution.endedAt,
        durationMs: execution.durationMs,
        exitCode: execution.exitCode,
  
        // Volumes réellement communiqués par Python
        counts: execution.counts,
      };
    }
  }
  