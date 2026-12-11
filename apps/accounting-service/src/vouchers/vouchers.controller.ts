import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { PERMISSIONS } from '@app/common-dto';
import { VouchersService } from './vouchers.service';
import { CreateVoucherDto, UpdateVoucherDto, VoidVoucherDto, VoucherQueryDto } from './dto/vouchers.dto';

/** 10/12/2026: chung tu ke toan (phieu thu/chi, bao co/no, ban/mua hang, nghiep vu khac). */
@ApiTags('Accounting')
@ApiBearerAuth()
@Controller('accounting/vouchers')
export class VouchersController {
  constructor(private readonly vouchersService: VouchersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  list(@CurrentUser('organizationId') organizationId: string, @Query() query: VoucherQueryDto) {
    return this.vouchersService.list(organizationId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  get(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.vouchersService.get(organizationId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  create(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string, @Body() dto: CreateVoucherDto) {
    return this.vouchersService.create(organizationId, dto, userId);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  update(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVoucherDto,
  ) {
    return this.vouchersService.update(organizationId, id, dto, userId);
  }

  @Post(':id/post')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  post(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.vouchersService.post(organizationId, id, userId);
  }

  @Post(':id/void')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  voidVoucher(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidVoucherDto,
  ) {
    return this.vouchersService.voidVoucher(organizationId, id, dto.reason, userId);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  // 10/12/2026: nguoi xoa ghi vao thung rac/nhat ky xoa.
  remove(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.vouchersService.remove(organizationId, id, actorId);
  }
}
