import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { PERMISSIONS } from '@app/common-dto';
import { DATE_REGEX } from '../chart/dto/chart.dto';
import { ReportsService } from './reports.service';

// 10/12/2026: so sach va bao cao ke toan (chi doc, accounting:view).

class RangeQuery {
  @Matches(DATE_REGEX, { message: 'Từ ngày không hợp lệ (YYYY-MM-DD)' })
  from: string;

  @Matches(DATE_REGEX, { message: 'Đến ngày không hợp lệ (YYYY-MM-DD)' })
  to: string;
}

class JournalQuery extends RangeQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit = 100;
}

class AccountRangeQuery extends RangeQuery {
  @Matches(/^\d{3,10}$/, { message: 'Tài khoản không hợp lệ' })
  account: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;
}

class DateQuery {
  @Matches(DATE_REGEX, { message: 'Ngày không hợp lệ (YYYY-MM-DD)' })
  date: string;
}

@ApiTags('Accounting')
@ApiBearerAuth()
@Controller('accounting/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /** So nhat ky chung. */
  @Get('journal')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  journal(@CurrentUser('organizationId') organizationId: string, @Query() q: JournalQuery) {
    return this.reportsService.journal(organizationId, q.from, q.to, q.page, q.limit);
  }

  /** So cai / so chi tiet tai khoan (so quy tien mat = TK 111, so tien gui = TK 112). */
  @Get('ledger')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  ledger(@CurrentUser('organizationId') organizationId: string, @Query() q: AccountRangeQuery) {
    return this.reportsService.ledger(organizationId, q.account, q.from, q.to, q.partnerId);
  }

  /** Bang can doi tai khoan (F01-DNN). */
  @Get('trial-balance')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  trialBalance(@CurrentUser('organizationId') organizationId: string, @Query() q: RangeQuery) {
    return this.reportsService.trialBalance(organizationId, q.from, q.to);
  }

  /** Tong hop cong no theo doi tuong cua 1 tai khoan. */
  @Get('partner-balances')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  partnerBalances(@CurrentUser('organizationId') organizationId: string, @Query() q: AccountRangeQuery) {
    return this.reportsService.partnerBalances(organizationId, q.account, q.from, q.to);
  }

  /** Bao cao tinh hinh tai chinh (B01a-DNN). */
  @Get('balance-sheet')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  balanceSheet(@CurrentUser('organizationId') organizationId: string, @Query() q: DateQuery) {
    return this.reportsService.balanceSheet(organizationId, q.date);
  }

  /** Bao cao ket qua hoat dong kinh doanh (B02-DNN). */
  @Get('income-statement')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  incomeStatement(@CurrentUser('organizationId') organizationId: string, @Query() q: RangeQuery) {
    return this.reportsService.incomeStatement(organizationId, q.from, q.to);
  }
}
