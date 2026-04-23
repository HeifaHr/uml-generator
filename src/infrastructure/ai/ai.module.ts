import { Module, Global } from '@nestjs/common';
import { AiService } from './ai.service';
import { DatasetService } from './dataset.service';
import { DatasetController } from './dataset.controller';

@Global()
@Module({
  controllers: [DatasetController],
  providers: [AiService, DatasetService],
  exports: [AiService, DatasetService],
})
export class AiModule {}
