import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { PERMISSIONS } from '@app/common-dto';
import { DATE_REGEX } from '../chart/dto/chart.dto';
import { InvoicesService } from './invoices.service';
import { CancelInvoiceDto, CreateInvoiceDto, InvoiceQueryDto, UpdateInvoiceDto } from './dto/invoices.dto';

class AgingQuery {
  @Matches(DATE_REGEX, { message: 'Ngày không hợp lệ (YYYY-MM-DD)' })
  asOf: string;
}

/** 10/12/2026: hoa don ban hang va tuoi no phai thu. */
@ApiTags('Accounting')
@ApiBearerAuth()
@Controller('accounting/invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  list(@CurrentUser('organizationId') organizationId: string, @Query() query: InvoiceQueryDto) {
    return this.invoicesService.list(organizationId, query);
  }

  @Get('aging')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  aging(@CurrentUser('organizationId') organizationId: string, @Query() query: AgingQuery) {
    return this.invoicesService.receivableAging(organizationId, query.asOf);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  get(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoicesService.get(organizationId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  create(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string, @Body() dto: CreateInvoiceDto) {
    return this.invoicesService.create(organizationId, dto, userId);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  update(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateInvoiceDto) {
    return this.invoicesService.update(organizationId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  // 10/12/2026: nguoi xoa ghi vao thung rac/nhat ky xoa.
  remove(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoicesService.remove(organizationId, id, actorId);
  }

  @Post(':id/issue')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  issue(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoicesService.issue(organizationId, id, userId);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  cancel(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelInvoiceDto,
  ) {
    return this.invoicesService.cancel(organizationId, id, dto.reason, userId);
  }
}
