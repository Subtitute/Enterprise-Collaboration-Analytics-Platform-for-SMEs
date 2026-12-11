// 10/12/2026: thung rac + nhat ky xoa (dung chung).
import { TrashItem, TrashModule } from '@app/common-guard';
import { IamTrashHandlers } from './trash/iam-trash';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import { AllExceptionsFilter, InternalAuthGuard, PermissionsGuard, SuperAdminGuard } from '@app/common-guard';
// 04/08/2026: metric Prometheus dung chung (Technical_Spec.md muc 15) - xem
// packages/common-metrics/src/index.ts.
import { HttpMetricsInterceptor, MetricsController, MetricsService } from '@app/common-metrics';
import configuration from './config/configuration';
import { Organization } from './entities/organization.entity';
import { Department } from './entities/department.entity';
import { User } from './entities/user.entity';
import { Role } from './entities/role.entity';
import { Permission } from './entities/permission.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { RolePermissionChangeLog } from './entities/role-permission-change-log.entity';
import { OutboxEvent } from './entities/outbox-event.entity';
// 26/10/2026: danh sach nhan vien & ho so that (Technical_Spec.md muc 27) - nhat ky sua ho so + avatar MinIO.
import { UserProfileChangeLog } from './entities/user-profile-change-log.entity';
// 10/12/2026: bo Redis - thu hoi tai khoan va dem dang nhap sai luu trong Postgres (xem revocation/).
import { RevokedUser } from './entities/revoked-user.entity';
import { LoginAttempt } from './entities/login-attempt.entity';
import { MinioModule } from './minio/minio.module';
import { KafkaModule } from './kafka/kafka.module';
import { RevocationModule } from './revocation/revocation.module';
import { OutboxModule } from './outbox/outbox.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { DepartmentsModule } from './departments/departments.module';
import { RolesModule } from './roles/roles.module';
// 16/09/2026: "Super Admin" (tinh nang moi) - xem platform-admin/ + bootstrap/.
import { PlatformAdminModule } from './platform-admin/platform-admin.module';
import { BootstrapModule } from './bootstrap/bootstrap.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    TrashModule.forRoot({ path: 'trash/iam' }),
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
        entities: [
          Organization,
          Department,
          User,
          Role,
          Permission,
          RefreshToken,
          PasswordResetToken,
          RolePermissionChangeLog,
          OutboxEvent,
          UserProfileChangeLog,
          RevokedUser,
          LoginAttempt,
          TrashItem,
        ],
        // MVP: dung synchronize thay vi migration thu cong - Technical_Spec.md muc 14 (gioi han da biet).
        synchronize: true,
      }),
    }),
    ScheduleModule.forRoot(),
    // 22/08/2026: can cho HealthController dung TypeOrmHealthIndicator (fix audit /health
    // liveness-only) - xem apps/iam-service/src/health/health.controller.ts.
    TerminusModule,
    KafkaModule,
    RevocationModule,
    MinioModule,
    OutboxModule,
    AuthModule,
    UsersModule,
    DepartmentsModule,
    RolesModule,
    PlatformAdminModule,
    BootstrapModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [
    IamTrashHandlers,
    { provide: APP_GUARD, useClass: InternalAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // 16/09/2026: "Super Admin" - guard thu 3, kiem tra @RequireSuperAdmin() (xem
    // platform-admin.controller.ts). Chay SAU InternalAuthGuard (can req.user da duoc gan).
    { provide: APP_GUARD, useClass: SuperAdminGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    MetricsService,
    { provide: APP_INTERCEPTOR, useClass: HttpMetricsInterceptor },
  ],
})
export class AppModule {}
