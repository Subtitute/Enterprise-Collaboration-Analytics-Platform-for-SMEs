import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FailedEvent } from './failed-event.entity';
import { FailedEventsService } from './failed-events.service';
import { FailedEventsConsumerService } from './failed-events-consumer.service';
import { FailedEventsController } from './failed-events.controller';

/**
 * 28/07/2026: module moi - man hinh quan tri "Danh sach su kien loi" (Technical_Spec.md muc 14 -
 * nang cap Dead Letter Queue). MAU THAM CHIEU: notifications/notifications.module.ts (TypeORM
 * forFeature + controller + service, 10/12/2026 truoc day la Mongoose), khac o cho co them FailedEventsConsumerService (Kafka
 * consumer RIENG cho topic DLQ - xem ghi chu trong failed-events-consumer.service.ts).
 */
@Module({
  imports: [TypeOrmModule.forFeature([FailedEvent])],
  providers: [FailedEventsService, FailedEventsConsumerService],
  controllers: [FailedEventsController],
})
export class FailedEventsModule {}
