
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { PipelineService } from './pipeline.service';
import { PythonExecutionService } from './python-execution.service';
import { PipelineScheduler } from './pipeline.scheduler';
import { PipelineRun, PipelineRunSchema } from './schemas/pipeline-run.schema';
import { PipelineController } from './pipeline.controller';
import { PipelineService } from './pipeline.service';

@Module({
  imports: [
    // Collection MongoDB pipeline_runs
    MongooseModule.forFeature([
      {
        name: PipelineRun.name,
        schema: PipelineRunSchema,
      },
    ]),
  ],

  // Services gérés par NestJS
  providers: [
    PythonExecutionService,
    PipelineService,
    PipelineScheduler,
  ],

  // Services accessibles depuis les autres modules
  exports: [
    MongooseModule,
    PythonExecutionService,
    PipelineService,
  ],
  
  controllers: [PipelineController]
  
})
export class PipelineModule {}
