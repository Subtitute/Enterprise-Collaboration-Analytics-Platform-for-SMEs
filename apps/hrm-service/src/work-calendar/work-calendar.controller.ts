import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { AuthContext, PERMISSIONS } from '@app/common-dto';
import { WorkRosterService } from './work-roster.service';
import { AssignScheduleDto, RosterQueryDto, SaveRosterDto, SaveShiftDto, SaveWorkScheduleDto } from './dto/roster.dto';
import { toScopeCaller } from '../user-directory/user-directory';
import { WorkCalendarService } from './work-calendar.service';
import { UpdateWorkScheduleDto } from './dto/update-work-schedule.dto';
import { WorkingDaysQueryDto } from './dto/working-days-query.dto';

/** 04/11/2026: lich lam viec cua to chuc va cach dem ngay lam viec. */
@ApiTags('WorkCalendar')
@ApiBearerAuth()
@Controller('work-calendar')
export class WorkCalendarController {
  constructor(
    private readonly workCalendarService: WorkCalendarService,
    private readonly workRosterService: WorkRosterService,
  ) {}

  /** Moi thanh vien deu can biet gio lam va ngay lam cua cong ty. */
  @Get('schedule')
  getSchedule(@CurrentUser('organizationId') organizationId: string) {
    return this.workCalendarService.getSchedule(organizationId);
  }

  @Put('schedule')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  updateSchedule(@CurrentUser('organizationId') organizationId: string, @Body() dto: UpdateWorkScheduleDto) {
    return this.workCalendarService.updateSchedule(organizationId, dto);
  }

  // 11/12/2026: dem theo lich rieng cua nguoi goi (lich duoc gan + bang xep ca).
  @Get('working-days')
  getWorkingDays(@CurrentUser('organizationId') organizationId: string, @CurrentUser('userId') userId: string, @Query() query: WorkingDaysQueryDto) {
    return this.workCalendarService.summarizeRange(organizationId, query.startDate, query.endDate, userId);
  }

  // ---------------------------------------------------------------- 11/12/2026: nhieu lich, ca, bang xep ca
  @Get('schedules')
  listSchedules(@CurrentUser('organizationId') organizationId: string) {
    return this.workRosterService.listSchedules(organizationId);
  }

  @Post('schedules')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  createSchedule(@CurrentUser('organizationId') organizationId: string, @Body() dto: SaveWorkScheduleDto) {
    return this.workRosterService.saveSchedule(organizationId, null, dto);
  }

  @Patch('schedules/:id')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  updateScheduleById(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveWorkScheduleDto) {
    return this.workRosterService.saveSchedule(organizationId, id, dto);
  }

  @Post('schedules/:id/default')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  setDefaultSchedule(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.workRosterService.setDefaultSchedule(organizationId, id);
  }

  @Delete('schedules/:id')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  deleteSchedule(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.workRosterService.deleteSchedule(organizationId, id);
  }

  @Put('assignments')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  assignSchedule(@CurrentUser('organizationId') organizationId: string, @Body() dto: AssignScheduleDto) {
    return this.workRosterService.assignSchedule(organizationId, dto);
  }

  @Get('shifts')
  listShifts(@CurrentUser('organizationId') organizationId: string) {
    return this.workRosterService.listShifts(organizationId);
  }

  @Post('shifts')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  createShift(@CurrentUser('organizationId') organizationId: string, @Body() dto: SaveShiftDto) {
    return this.workRosterService.saveShift(organizationId, null, dto);
  }

  @Patch('shifts/:id')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  updateShift(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveShiftDto) {
    return this.workRosterService.saveShift(organizationId, id, dto);
  }

  @Delete('shifts/:id')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  deleteShift(@CurrentUser('organizationId') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.workRosterService.deleteShift(organizationId, id);
  }

  /** Bang xep ca cua nguoi trong pham vi xem cong. */
  @Get('roster')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_VIEW)
  getRoster(@CurrentUser('organizationId') organizationId: string, @Query() query: RosterQueryDto, @CurrentUser() caller: AuthContext) {
    return this.workRosterService.getRoster(organizationId, query.from, query.to, toScopeCaller(caller));
  }

  /** Ca cua chinh minh - moi nhan vien. */
  @Get('roster/me')
  getMyRoster(@CurrentUser('organizationId') organizationId: string, @Query() query: RosterQueryDto, @CurrentUser() caller: AuthContext) {
    return this.workRosterService.getRoster(organizationId, query.from, query.to, toScopeCaller(caller), true);
  }

  /** Xep ca: nguoi duyet cong (truong phong) cho nguoi trong pham vi cua minh. */
  @Put('roster')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_ADJUSTMENT_APPROVE)
  saveRoster(@CurrentUser('organizationId') organizationId: string, @Body() dto: SaveRosterDto, @CurrentUser() caller: AuthContext) {
    return this.workRosterService.saveRoster(organizationId, dto.entries, toScopeCaller(caller));
  }
}
