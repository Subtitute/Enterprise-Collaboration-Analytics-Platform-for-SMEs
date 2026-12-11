import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { PERMISSIONS } from '@app/common-dto';
import { ChartService } from './chart.service';
import { CreateAccountDto, CreatePartnerDto, PartnerQueryDto, UpdateAccountDto, UpdatePartnerDto, UpdateSettingsDto } from './dto/chart.dto';

// 10/12/2026: danh muc ke toan. Xem can accounting:view; doi tuong cong no do nguoi lap chung tu quan ly
// (accounting:manage); he thong tai khoan va cau hinh anh huong toan bo so sach nen can accounting:close.

@ApiTags('Accounting')
@ApiBearerAuth()
@Controller('accounting')
export class ChartController {
  constructor(private readonly chartService: ChartService) {}

  @Get('accounts')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  listAccounts(@CurrentUser('organizationId') organizationId: string) {
    return this.chartService.listAccounts(organizationId);
  }

  @Post('accounts')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  createAccount(@CurrentUser('organizationId') organizationId: string, @Body() dto: CreateAccountDto) {
    return this.chartService.createAccount(organizationId, dto);
  }

  @Patch('accounts/:id')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  updateAccount(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountDto) {
    return this.chartService.updateAccount(organizationId, id, dto);
  }

  @Delete('accounts/:id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  // 10/12/2026: nguoi xoa ghi vao thung rac/nhat ky xoa.
  deleteAccount(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.chartService.deleteAccount(organizationId, id, actorId);
  }

  @Get('partners')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  listPartners(@CurrentUser('organizationId') organizationId: string, @Query() query: PartnerQueryDto) {
    return this.chartService.listPartners(organizationId, query);
  }

  @Post('partners')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  createPartner(@CurrentUser('organizationId') organizationId: string, @Body() dto: CreatePartnerDto) {
    return this.chartService.createPartner(organizationId, dto);
  }

  @Patch('partners/:id')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_MANAGE)
  updatePartner(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePartnerDto) {
    return this.chartService.updatePartner(organizationId, id, dto);
  }

  @Get('settings')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_VIEW)
  getSettings(@CurrentUser('organizationId') organizationId: string) {
    return this.chartService.getSettings(organizationId);
  }

  @Put('settings')
  @RequirePermissions(PERMISSIONS.ACCOUNTING_CLOSE)
  updateSettings(@CurrentUser('organizationId') organizationId: string, @Body() dto: UpdateSettingsDto) {
    return this.chartService.updateSettings(organizationId, dto);
  }
}
