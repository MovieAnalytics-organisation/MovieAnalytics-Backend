import { Module } from '@nestjs/common';
import { PipelineModule } from '../pipeline/pipeline.module';
import { AdminPipelineController } from './admin-pipeline.controller';

@Module({
  imports: [PipelineModule],
  controllers: [AdminPipelineController],
})
export class AdminModule {}
