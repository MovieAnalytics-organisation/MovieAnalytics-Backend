import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PipelineRun, PipelineRunSchema } from './schemas/pipeline-run.schema';
import { PipelineController } from './pipeline.controller';
import { PipelineService } from './pipeline.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PipelineRun.name, schema: PipelineRunSchema },
    ]),
  ],
  exports: [MongooseModule],
  controllers: [PipelineController],
  providers: [PipelineService],
})
export class PipelineModule {}
