import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { AuthContext, PERMISSIONS } from '@app/common-dto';
import { toScopeCaller } from '../user-directory/user-directory';
import { ApproveOffboardingDto, CreateOffboardingDto, OffboardingQueryDto, RejectOffboardingDto, UpdateHandoverDto, UpdateSettlementDto } from './dto/offboarding.dto';
import { OffboardingService } from './offboarding.service';

/**
 * 10/12/2026: nghi viec. Nop don cua chinh minh khong can quyen rieng (quyen don phuong cham dut hop dong
 * cua nguoi lao dong); duyet + ban giao can OFFBOARDING_APPROVE; chot luong cuoi can PAYROLL_MANAGE.
 */
@ApiTags('Offboarding')
@ApiBearerAuth()
@Controller('offboarding')
export class OffboardingController {
  constructor(private readonly offboardingService: OffboardingService) {}

  @Post()
  create(@CurrentUser('organizationId') organizationId: string, @Body() dto: CreateOffboardingDto, @CurrentUser() caller: AuthContext) {
    return this.offboardingService.create(organizationId, toScopeCaller(caller), dto);
  }

  @Get('me')
  mine(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string) {
    return this.offboardingService.mine(organizationId, userId);
  }

  /** Nguoi duyet (OFFBOARDING_APPROVE) hoac ke toan (PAYROLL_MANAGE) - kiem tra trong service. */
  @Get()
  list(@CurrentUser('organizationId') organizationId: string, @Query() query: OffboardingQueryDto, @CurrentUser() caller: AuthContext) {
    return this.offboardingService.list(organizationId, query, toScopeCaller(caller));
  }

  @Patch(':id/cancel')
  cancel(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() caller: AuthContext) {
    return this.offboardingService.cancel(organizationId, id, toScopeCaller(caller));
  }

  @Patch(':id/approve')
  @RequirePermissions(PERMISSIONS.OFFBOARDING_APPROVE)
  approve(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveOffboardingDto, @CurrentUser() caller: AuthContext) {
    return this.offboardingService.approve(organizationId, id, toScopeCaller(caller), dto);
  }

  @Patch(':id/reject')
  @RequirePermissions(PERMISSIONS.OFFBOARDING_APPROVE)
  reject(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectOffboardingDto, @CurrentUser() caller: AuthContext) {
    return this.offboardingService.reject(organizationId, id, toScopeCaller(caller), dto);
  }

  @Put(':id/handover')
  @RequirePermissions(PERMISSIONS.OFFBOARDING_APPROVE)
  updateHandover(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHandoverDto, @CurrentUser() caller: AuthContext) {
    return this.offboardingService.updateHandover(organizationId, id, toScopeCaller(caller), dto);
  }

  @Post(':id/handover/complete')
  @RequirePermissions(PERMISSIONS.OFFBOARDING_APPROVE)
  completeHandover(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() caller: AuthContext) {
    return this.offboardingService.completeHandover(organizationId, id, toScopeCaller(caller));
  }

  @Patch(':id/settlement')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  updateSettlement(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSettlementDto) {
    return this.offboardingService.updateSettlement(organizationId, id, dto);
  }

  @Post(':id/complete')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  complete(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.offboardingService.complete(organizationId, id, actorId);
  }
}
