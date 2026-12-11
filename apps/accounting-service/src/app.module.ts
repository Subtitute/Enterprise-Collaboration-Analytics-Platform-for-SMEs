// 10/12/2026: thung rac + nhat ky xoa (dung chung).
import { TrashItem, TrashModule } from '@app/common-guard';
import { AccountingTrashHandlers } from './trash/accounting-trash';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TerminusModule } from '@nestjs/terminus';
import { AllExceptionsFilter, InternalAuthGuard, PermissionsGuard } from '@app/common-guard';
import { HttpMetricsInterceptor, MetricsController, MetricsService } from '@app/common-metrics';
import configuration from './config/configuration';
import { Account } from './entities/account.entity';
import { Partner } from './entities/partner.entity';
import { Voucher } from './entities/voucher.entity';
import { VoucherLine } from './entities/voucher-line.entity';
import { LedgerEntry } from './entities/ledger-entry.entity';
import { VoucherSequence } from './entities/voucher-sequence.entity';
import { FiscalPeriod } from './entities/fiscal-period.entity';
import { AccountingSettings } from './entities/accounting-settings.entity';
import { Invoice } from './entities/invoice.entity';
import { BankAccount, BankStatementLine } from './entities/bank.entity';
import { ChartModule } from './chart/chart.module';
import { VouchersModule } from './vouchers/vouchers.module';
import { PeriodsModule } from './periods/periods.module';
import { ReportsModule } from './reports/reports.module';
import { InvoicesModule } from './invoices/invoices.module';
import { BankModule } from './bank/bank.module';
import { AutomationModule } from './automation/automation.module';
import { HealthController } from './health/health.controller';

/**
 * 10/12/2026: Accounting Service - ke toan doanh nghiep nho va vua (Technical_Spec.md muc 35): he thong tai khoan
 * TT133, chung tu va so cai kep, hoa don, cong no, doi soat ngan hang, khoa so/ket chuyen, bao cao B01a/B02-DNN,
 * chung tu tu dong tu CRM/kho/luong. Database rieng tren server PostgreSQL chung.
 */
@Module({
  imports: [
    TrashModule.forRoot({ path: 'trash/accounting' }),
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
        entities: [Account, Partner, Voucher, VoucherLine, LedgerEntry, VoucherSequence, FiscalPeriod, AccountingSettings, Invoice, BankAccount, BankStatementLine, TrashItem],
        synchronize: true,
      }),
    }),
    TerminusModule,
    ChartModule,
    VouchersModule,
    PeriodsModule,
    ReportsModule,
    InvoicesModule,
    BankModule,
    AutomationModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [
    AccountingTrashHandlers,
    { provide: APP_GUARD, useClass: InternalAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    MetricsService,
    { provide: APP_INTERCEPTOR, useClass: HttpMetricsInterceptor },
  ],
})
export class AppModule {}
