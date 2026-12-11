import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { AuthContext, PERMISSIONS } from '@app/common-dto';
import { toScopeCaller } from '../user-directory/user-directory';
import {
  CreatePayrollParameterDto,
  CreatePayrollRunDto,
  CreateSalaryComponentDto,
  UpdatePayrollParameterDto,
  UpdatePayslipInputsDto,
  UpdateSalaryComponentDto,
  UpsertPayrollProfileDto,
} from './dto/payroll.dto';
import { PayrollService } from './payroll.service';
import { PayrollSettingsService } from './payroll-settings.service';

/** 10/12/2026: tinh luong - ky luong, phieu luong, tham so phap ly, thanh phan luong, ho so thue. */
@ApiTags('Payroll')
@ApiBearerAuth()
@Controller('payroll')
export class PayrollController {
  constructor(
    private readonly payrollService: PayrollService,
    private readonly settings: PayrollSettingsService,
  ) {}

  /** Phieu luong cua chinh minh (ky da khoa) - moi nhan vien deu xem duoc, khong can quyen rieng. */
  @Get('payslips/me')
  myPayslips(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string) {
    return this.payrollService.myPayslips(organizationId, userId);
  }

  @Get('payslips/:id')
  getPayslip(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() caller: AuthContext) {
    return this.payrollService.getPayslip(organizationId, id, toScopeCaller(caller));
  }

  @Get('runs')
  @RequirePermissions(PERMISSIONS.PAYROLL_VIEW)
  listRuns(@CurrentUser('organizationId') organizationId: string) {
    return this.payrollService.listRuns(organizationId);
  }

  @Get('runs/:id')
  @RequirePermissions(PERMISSIONS.PAYROLL_VIEW)
  getRun(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() caller: AuthContext) {
    return this.payrollService.getRun(organizationId, id, toScopeCaller(caller));
  }

  @Post('runs')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  createRun(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Body() dto: CreatePayrollRunDto) {
    return this.payrollService.createRun(organizationId, actorId, dto.month);
  }

  @Post('runs/:id/recalculate')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  recalculate(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.payrollService.recalculate(organizationId, id, actorId);
  }

  @Patch('runs/:id/payslips/:payslipId')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  updatePayslipInputs(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('userId') actorId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('payslipId', ParseUUIDPipe) payslipId: string,
    @Body() dto: UpdatePayslipInputsDto,
  ) {
    return this.payrollService.updatePayslipInputs(organizationId, id, payslipId, actorId, dto);
  }

  @Post('runs/:id/lock')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  lock(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.payrollService.lock(organizationId, id, actorId);
  }

  @Delete('runs/:id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  deleteRun(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.payrollService.deleteRun(organizationId, id, actorId);
  }

  @Get('variables')
  @RequirePermissions(PERMISSIONS.PAYROLL_VIEW)
  variables(@CurrentUser('organizationId') organizationId: string) {
    return this.settings.getVariables(organizationId);
  }

  @Get('parameters')
  @RequirePermissions(PERMISSIONS.PAYROLL_VIEW)
  listParameters(@CurrentUser('organizationId') organizationId: string) {
    return this.settings.listParameters(organizationId);
  }

  @Post('parameters')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  createParameter(@CurrentUser('organizationId') organizationId: string, @Body() dto: CreatePayrollParameterDto) {
    return this.settings.createParameter(organizationId, dto);
  }

  @Patch('parameters/:id')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  updateParameter(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePayrollParameterDto) {
    return this.settings.updateParameter(organizationId, id, dto);
  }

  @Delete('parameters/:id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  deleteParameter(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.settings.deleteParameter(organizationId, id, actorId);
  }

  @Get('components')
  @RequirePermissions(PERMISSIONS.PAYROLL_VIEW)
  listComponents(@CurrentUser('organizationId') organizationId: string) {
    return this.settings.listComponents(organizationId);
  }

  @Post('components')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  createComponent(@CurrentUser('organizationId') organizationId: string, @Body() dto: CreateSalaryComponentDto) {
    return this.settings.createComponent(organizationId, dto);
  }

  @Patch('components/:id')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  updateComponent(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSalaryComponentDto) {
    return this.settings.updateComponent(organizationId, id, dto);
  }

  @Delete('components/:id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  deleteComponent(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') actorId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.settings.deleteComponent(organizationId, id, actorId);
  }

  @Get('profiles')
  @RequirePermissions(PERMISSIONS.PAYROLL_VIEW)
  listProfiles(@CurrentUser('organizationId') organizationId: string) {
    return this.settings.listProfiles(organizationId);
  }

  @Put('profiles/:userId')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  upsertProfile(@CurrentUser('organizationId') organizationId: string, @Param('userId', ParseUUIDPipe) userId: string, @Body() dto: UpsertPayrollProfileDto) {
    return this.settings.upsertProfile(organizationId, userId, dto);
  }
}
