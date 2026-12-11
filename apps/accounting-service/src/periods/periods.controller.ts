import { BadRequestException, Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { PERMISSIONS } from '@app/common-dto';
import { PeriodsService } from './periods.service';
import { MONTH_REGEX, OpeningBalancesDto } from './dto/periods.dto';

function assertMonth(month: string): string {
  if (!MONTH_REGEX.test(month)) throw new BadRequestException('Kỳ không hợp lệ (YYYY-MM)');
  return month;
}

/** 10/12/2026: ky ke toan (khoa so, ket chuyen, mo lai) va so du dau ky - can accounting:close de thay doi. */
@ApiTags('Accounting')
@ApiBearerAuth()
@Controller('accounting')
export class PeriodsController {
  constructor(private readonly periodsService: PeriodsService) {}

  @Get('periods')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  list(@CurrentUser('organizationId') organizationId: string) {
    return this.periodsService.list(organizationId);
  }

  @Post('periods/:month/close')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  close(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string, @Param('month') month: string) {
    return this.periodsService.close(organizationId, assertMonth(month), userId);
  }

  @Post('periods/:month/reopen')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  reopen(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string, @Param('month') month: string) {
    return this.periodsService.reopen(organizationId, assertMonth(month), userId);
  }

  @Get('opening-balances')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  getOpening(@CurrentUser('organizationId') organizationId: string) {
    return this.periodsService.getOpening(organizationId);
  }

  @Put('opening-balances')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  setOpening(@CurrentUser('organizationId') organizationId: string, @Body() dto: OpeningBalancesDto) {
    return this.periodsService.setOpening(organizationId, dto);
  }
}
