import { Module } from '@nestjs/common';
import { OutboxModule } from '../outbox/outbox.module';
import { PipelinesController } from './pipelines.controller';
import { PipelinesService } from './pipelines.service';

/** 10/12/2026: quy trinh ban hang tu cau hinh (nhieu pipeline, giai doan, xac suat chot). */
@Module({
  imports: [OutboxModule],
  providers: [PipelinesService],
  controllers: [PipelinesController],
  exports: [PipelinesService],
})
export class PipelinesModule {}
