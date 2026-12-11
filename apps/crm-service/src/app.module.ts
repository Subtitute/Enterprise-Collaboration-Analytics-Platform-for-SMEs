import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import { AllExceptionsFilter, InternalAuthGuard, PermissionsGuard } from '@app/common-guard';
import { HttpMetricsInterceptor, MetricsController, MetricsService } from '@app/common-metrics';
import configuration from './config/configuration';
import { Customer } from './entities/customer.entity';
import { Deal } from './entities/deal.entity';
// 10/12/2026: quy trinh ban hang tu cau hinh.
import { SalesPipeline } from './entities/sales-pipeline.entity';
import { PipelineStage } from './entities/pipeline-stage.entity';
import { PipelinesModule } from './pipelines/pipelines.module';
// 10/12/2026: thung rac + nhat ky xoa (dung chung).
import { TrashItem, TrashModule } from '@app/common-guard';
import { OutboxEvent } from './entities/outbox-event.entity';
// 26/10/2026: read-model user -> phong ban cho pham vi xem cua Manager (xem src/user-directory).
import { DimUser } from './entities/dim-user.entity';
import { UserDirectoryModule } from './user-directory/user-directory.module';
import { KafkaModule } from './kafka/kafka.module';
import { OutboxModule } from './outbox/outbox.module';
import { CustomersModule } from './customers/customers.module';
import { DealsModule } from './deals/deals.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.get<string>('db.host'),
        port: config.get<number>('db.port'),
        username: config.get<string>('db.user'),
        password: config.get<string>('db.password'),
        database: config.get<string>('db.name'),
        entities: [Customer, Deal, OutboxEvent, DimUser, SalesPipeline, PipelineStage, TrashItem],
        // MVP: dung synchronize thay vi migration thu cong - Technical_Spec.md muc 14 (gioi han da biet).
        synchronize: true,
      }),
    }),
    ScheduleModule.forRoot(),
    TerminusModule,
    KafkaModule,
    OutboxModule,
    CustomersModule,
    DealsModule,
    PipelinesModule,
    TrashModule.forRoot({ path: 'trash/crm' }),
    UserDirectoryModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [
    { provide: APP_GUARD, useClass: InternalAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    MetricsService,
    { provide: APP_INTERCEPTOR, useClass: HttpMetricsInterceptor },
  ],
})
export class AppModule {}
