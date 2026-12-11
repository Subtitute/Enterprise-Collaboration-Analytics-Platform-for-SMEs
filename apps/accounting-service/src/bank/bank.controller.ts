import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsUUID, Matches } from 'class-validator';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { PERMISSIONS } from '@app/common-dto';
import { DATE_REGEX } from '../chart/dto/chart.dto';
import { BankService } from './bank.service';
import {
  CreateBankAccountDto,
  CreateVoucherFromLineDto,
  ImportStatementDto,
  MatchLineDto,
  StatementQueryDto,
  UpdateBankAccountDto,
} from './dto/bank.dto';

class SummaryQuery {
  @IsUUID()
  bankAccountId: string;

  @Matches(DATE_REGEX)
  from: string;

  @Matches(DATE_REGEX)
  to: string;
}

/** 10/12/2026: tai khoan ngan hang va doi soat sao ke. */
@ApiTags('Accounting')
@ApiBearerAuth()
@Controller('accounting/bank')
export class BankController {
  constructor(private readonly bankService: BankService) {}

  @Get('accounts')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  listAccounts(@CurrentUser('organizationId') organizationId: string) {
    return this.bankService.listAccounts(organizationId);
  }

  @Post('accounts')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  createAccount(@CurrentUser('organizationId') organizationId: string, @Body() dto: CreateBankAccountDto) {
    return this.bankService.createAccount(organizationId, dto);
  }

  @Patch('accounts/:id')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  updateAccount(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBankAccountDto) {
    return this.bankService.updateAccount(organizationId, id, dto);
  }

  @Post('statements')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  importStatement(@CurrentUser('organizationId') organizationId: string, @Body() dto: ImportStatementDto) {
    return this.bankService.importStatement(organizationId, dto);
  }

  @Get('lines')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  listLines(@CurrentUser('organizationId') organizationId: string, @Query() query: StatementQueryDto) {
    return this.bankService.listLines(organizationId, query);
  }

  @Get('summary')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  summary(@CurrentUser('organizationId') organizationId: string, @Query() q: SummaryQuery) {
    return this.bankService.summary(organizationId, q.bankAccountId, q.from, q.to);
  }

  @Post('accounts/:id/auto-match')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  async autoMatch(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return { matched: await this.bankService.autoMatch(organizationId, id) };
  }

  @Post('lines/:id/match')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  match(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MatchLineDto) {
    return this.bankService.match(organizationId, id, dto.voucherId);
  }

  @Post('lines/:id/unmatch')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  unmatch(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.bankService.setStatus(organizationId, id, 'UNMATCHED');
  }

  @Post('lines/:id/ignore')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  ignore(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.bankService.setStatus(organizationId, id, 'IGNORED');
  }

  @Post('lines/:id/voucher')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  createVoucher(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateVoucherFromLineDto,
  ) {
    return this.bankService.createVoucher(organizationId, id, dto, userId);
  }
}
