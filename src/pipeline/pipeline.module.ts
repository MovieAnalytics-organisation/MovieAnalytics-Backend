
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { PythonExecutionService } from './python-execution.service';
import { PipelineScheduler } from './pipeline.scheduler';
import {
  PipelineRun,
  PipelineRunSchema,
} from './schemas/pipeline-run.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: PipelineRun.name,
        schema: PipelineRunSchema,
      },
    ]),
  ],

  // Déclaration des services NestJS
  providers: [
    PythonExecutionService,
    PipelineScheduler,
  ],

  exports: [
    MongooseModule,
    PythonExecutionService,
  ],
})
export class PipelineModule {}
