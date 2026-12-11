// 10/12/2026: thung rac + nhat ky xoa (dung chung).
import { TrashItem, TrashModule } from '@app/common-guard';
import { HrmTrashHandlers } from './trash/hrm-trash';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import { AllExceptionsFilter, InternalAuthGuard, PermissionsGuard } from '@app/common-guard';
import { HttpMetricsInterceptor, MetricsController, MetricsService } from '@app/common-metrics';
import configuration from './config/configuration';
import { Attendance } from './entities/attendance.entity';
import { LeaveRequest } from './entities/leave-request.entity';
import { CalendarEvent } from './entities/calendar-event.entity';
import { AttendanceAdjustment } from './entities/attendance-adjustment.entity';
import { OvertimeRequest } from './entities/overtime-request.entity';
import { LeavePolicy } from './entities/leave-policy.entity';
import { OutboxEvent } from './entities/outbox-event.entity';
// 26/10/2026: read-model user -> phong ban cho pham vi xem/duyet cua Manager (xem src/user-directory).
import { DimUser } from './entities/dim-user.entity';
// 04/11/2026: lich lam viec, dieu chinh so phep, ky cong - xem src/work-calendar.
import { WorkSchedule } from './entities/work-schedule.entity';
// 11/12/2026: nhieu lich lam viec, ca, bang xep ca, cay phong ban.
import { WorkScheduleAssignment } from './entities/work-schedule-assignment.entity';
import { Shift } from './entities/shift.entity';
import { ShiftAssignment } from './entities/shift-assignment.entity';
import { DimDepartment } from './entities/dim-department.entity';
import { LeaveBalanceAdjustment } from './entities/leave-balance-adjustment.entity';
import { TimesheetPeriod } from './entities/timesheet-period.entity';
import { TimesheetEntry } from './entities/timesheet-entry.entity';
// 10/12/2026: tinh luong, hop dong lao dong, nghi viec.
import { PayrollParameter } from './entities/payroll-parameter.entity';
import { SalaryComponent } from './entities/salary-component.entity';
import { PayrollProfile } from './entities/payroll-profile.entity';
import { PayrollRun } from './entities/payroll-run.entity';
import { Payslip } from './entities/payslip.entity';
import { LaborContract } from './entities/labor-contract.entity';
import { ContractAppendix } from './entities/contract-appendix.entity';
import { OffboardingRequest } from './entities/offboarding-request.entity';
import { PayrollModule } from './payroll/payroll.module';
import { ContractsModule } from './contracts/contracts.module';
import { OffboardingModule } from './offboarding/offboarding.module';
import { WorkCalendarModule } from './work-calendar/work-calendar.module';
import { TimesheetsModule } from './timesheets/timesheets.module';
import { UserDirectoryModule } from './user-directory/user-directory.module';
import { KafkaModule } from './kafka/kafka.module';
import { MinioModule } from './minio/minio.module';
import { OutboxModule } from './outbox/outbox.module';
import { AttendanceModule } from './attendance/attendance.module';
import { LeaveRequestsModule } from './leave-requests/leave-requests.module';
import { CalendarEventsModule } from './calendar-events/calendar-events.module';
import { AttendanceAdjustmentsModule } from './attendance-adjustments/attendance-adjustments.module';
import { OvertimeRequestsModule } from './overtime-requests/overtime-requests.module';
import { LeavePolicyModule } from './leave-policy/leave-policy.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    TrashModule.forRoot({ path: 'trash/hrm' }),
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
          // 10/12/2026: thung rac + nhat ky xoa.
          TrashItem,
          Attendance,
          LeaveRequest,
          CalendarEvent,
          AttendanceAdjustment,
          OvertimeRequest,
          LeavePolicy,
          OutboxEvent,
          DimUser,
          WorkSchedule,
          WorkScheduleAssignment,
          Shift,
          ShiftAssignment,
          DimDepartment,
          LeaveBalanceAdjustment,
          TimesheetPeriod,
          TimesheetEntry,
          PayrollParameter,
          SalaryComponent,
          PayrollProfile,
          PayrollRun,
          Payslip,
          LaborContract,
          ContractAppendix,
          OffboardingRequest,
        ],
        // MVP: dung synchronize thay vi migration thu cong - Technical_Spec.md muc 14 (gioi han da biet).
        synchronize: true,
      }),
    }),
    ScheduleModule.forRoot(),
    // 22/08/2026: can cho HealthController dung TypeOrmHealthIndicator (fix audit /health
    // liveness-only) - xem apps/hrm-service/src/health/health.controller.ts.
    TerminusModule,
    KafkaModule,
    MinioModule,
    OutboxModule,
    AttendanceModule,
    LeaveRequestsModule,
    CalendarEventsModule,
    AttendanceAdjustmentsModule,
    OvertimeRequestsModule,
    LeavePolicyModule,
    WorkCalendarModule,
    TimesheetsModule,
    UserDirectoryModule,
    PayrollModule,
    ContractsModule,
    OffboardingModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [
    HrmTrashHandlers,
    { provide: APP_GUARD, useClass: InternalAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    MetricsService,
    { provide: APP_INTERCEPTOR, useClass: HttpMetricsInterceptor },
  ],
})
export class AppModule {}
