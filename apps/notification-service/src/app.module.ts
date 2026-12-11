import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TerminusModule } from '@nestjs/terminus';
import { AllExceptionsFilter, InternalAuthGuard, PermissionsGuard, RevokedUsersModule } from '@app/common-guard';
// 04/08/2026: metric Prometheus dung chung (Technical_Spec.md muc 15) - xem
// packages/common-metrics/src/index.ts.
import { HttpMetricsInterceptor, MetricsController, MetricsService } from '@app/common-metrics';
import configuration from './config/configuration';
import { Notification } from './notifications/notification.entity';
import { OrgMember } from './org-members/org-member.entity';
import { DepartmentManager } from './department-managers/department-manager.entity';
import { FailedEvent } from './failed-events/failed-event.entity';
import { NotificationsModule } from './notifications/notifications.module';
import { RealtimeModule } from './realtime/realtime.module';
import { KafkaModule } from './kafka/kafka.module';
import { HealthController } from './health/health.controller';
// 28/07/2026: module moi - man hinh quan tri "Danh sach su kien loi" (Technical_Spec.md muc 14 -
// nang cap Dead Letter Queue). Xem failed-events/failed-events.module.ts.
import { FailedEventsModule } from './failed-events/failed-events.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    // 10/12/2026: MongoDB -> PostgreSQL (1 loai CSDL cho ca he thong), cung mau TypeORM voi cac service khac.
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.get<string>('db.host'),
        port: config.get<number>('db.port'),
        username: config.get<string>('db.user'),
        password: config.get<string>('db.password'),
        database: config.get<string>('db.name'),
        entities: [Notification, OrgMember, DepartmentManager, FailedEvent],
        synchronize: true,
      }),
    }),
    TerminusModule,
    // 10/12/2026: thay RedisModule - danh sach tai khoan bi thu hoi lay tu iam-service.
    RevokedUsersModule,
    RealtimeModule,
    NotificationsModule,
    KafkaModule,
    FailedEventsModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [
    // Endpoint REST cua service nay dung InternalAuthGuard giong IAM (header noi bo do
    // Gateway forward). Rieng WebSocket handshake tu verify JWT truc tiep (xem realtime/).
    { provide: APP_GUARD, useClass: InternalAuthGuard },
    // 22/07/2026: bo sung PermissionsGuard con thieu - 4 service con lai (iam/project-task/
    // document/analytics) deu dang ky ca 2 guard nay cung nhau. Hien tai chua route nao cua
    // NotificationsController dung @RequirePermissions nen guard nay luon cho qua (no-op), nhung
    // thieu no se khien 1 @RequirePermissions duoc them trong tuong lai bi lang le bo qua kiem
    // tra quyen thay vi chan request - giu dong bo voi cac service con lai de phong ngua truoc.
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    MetricsService,
    { provide: APP_INTERCEPTOR, useClass: HttpMetricsInterceptor },
  ],
})
export class AppModule {}
