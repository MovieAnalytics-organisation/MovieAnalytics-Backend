
import { Module } from '@nestjs/common';

import { PipelineModule } from '../pipeline/pipeline.module';

import { AdminPipelineController } from './admin-pipeline.controller';
import { AdminPipelineGuard } from './admin-pipeline.guard';

@Module({
  // Importer le module qui contient PipelineService
  imports: [
    PipelineModule,
  ],

  // Contrôleur pour lancer le pipeline manuellement
  controllers: [
    AdminPipelineController,
  ],

  // Protection de la route administrateur
  providers: [
    AdminPipelineGuard,
  ],
})
export class AdminModule {}
