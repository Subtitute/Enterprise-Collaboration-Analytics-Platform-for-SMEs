import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Between, DataSource, In } from 'typeorm';
import { ERROR_CODES } from '@app/common-dto';
import { DimUser } from '../entities/dim-user.entity';
import { Shift } from '../entities/shift.entity';
import { ShiftAssignment } from '../entities/shift-assignment.entity';
import { WorkSchedule } from '../entities/work-schedule.entity';
import { WorkScheduleAssignment } from '../entities/work-schedule-assignment.entity';
import { ScopeCaller, resolveScopeUserIds } from '../user-directory/user-directory';
import { PeriodLockService } from './period-lock.service';
import { WorkCalendarService } from './work-calendar.service';
import { AssignScheduleDto, RosterEntryDto, SaveShiftDto, SaveWorkScheduleDto } from './dto/roster.dto';
import { computeHoursPerDay, daysInclusive, findShiftError, findWorkScheduleError, monthProbes } from './work-calendar.util';

const SCHEDULE_FIELDS = ['name', 'workingWeekdays', 'workStart', 'workEnd', 'lateGraceMinutes', 'earlyLeaveGraceMinutes', 'breakMinutes'] as const;
const SHIFT_FIELDS = ['name', 'code', 'startTime', 'endTime', 'breakMinutes', 'lateGraceMinutes', 'earlyLeaveGraceMinutes', 'isActive'] as const;
const MAX_ROSTER_DAYS = 62;

const scheduleInvalid = (message: string) => new BadRequestException({ message, errorCode: ERROR_CODES.WORK_SCHEDULE_INVALID, errorParams: { detail: message } });
const shiftInvalid = (message: string) => new BadRequestException({ message, errorCode: ERROR_CODES.SHIFT_INVALID, errorParams: { detail: message } });

/**
 * 11/12/2026: nhieu lich lam viec (gan theo phong ban/nguoi), ca va bang xep ca theo ngay. Lich va ca do quan tri to
 * chuc cau hinh; bang xep ca do nguoi duyet cong (truong phong) sap cho nguoi trong pham vi cua minh, khong sua duoc
 * thang da khoa ky cong.
 */
@Injectable()
export class WorkRosterService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly workCalendarService: WorkCalendarService,
    private readonly periodLockService: PeriodLockService,
  ) {}

  // ---------------------------------------------------------------- lich lam viec
  async listSchedules(organizationId: string) {
    await this.workCalendarService.getOrCreateSchedule(organizationId);
    const [schedules, assignments] = await Promise.all([
      this.dataSource.getRepository(WorkSchedule).find({ where: { organizationId }, order: { createdAt: 'ASC' } }),
      this.dataSource.getRepository(WorkScheduleAssignment).find({ where: { organizationId } }),
    ]);
    return {
      schedules: schedules.map((schedule) => ({ ...schedule, hoursPerDay: computeHoursPerDay(schedule) })),
      assignments: assignments.map(({ targetType, targetId, scheduleId }) => ({ targetType, targetId, scheduleId })),
    };
  }

  async saveSchedule(organizationId: string, id: string | null, dto: SaveWorkScheduleDto) {
    const repo = this.dataSource.getRepository(WorkSchedule);
    const schedule = id ? await repo.findOne({ where: { id, organizationId } }) : repo.create({ organizationId, isDefault: false });
    if (!schedule) throw new NotFoundException({ message: 'Không tìm thấy lịch làm việc', errorCode: ERROR_CODES.WORK_SCHEDULE_NOT_FOUND });
    for (const field of SCHEDULE_FIELDS) {
      if (dto[field] !== undefined) (schedule as unknown as Record<string, unknown>)[field] = field === 'name' ? String(dto.name).trim() : dto[field];
    }
    if (!schedule.name?.trim()) throw scheduleInvalid('Lịch làm việc cần có tên');
    const message = findWorkScheduleError(schedule);
    if (message) throw scheduleInvalid(message);
    schedule.workingWeekdays = [...schedule.workingWeekdays].sort((a, b) => a - b);
    await repo.save(schedule);
    return this.listSchedules(organizationId);
  }

  async setDefaultSchedule(organizationId: string, id: string) {
    await this.dataSource.transaction(async (manager) => {
      if (!(await manager.exists(WorkSchedule, { where: { id, organizationId } }))) {
        throw new NotFoundException({ message: 'Không tìm thấy lịch làm việc', errorCode: ERROR_CODES.WORK_SCHEDULE_NOT_FOUND });
      }
      await manager.update(WorkSchedule, { organizationId }, { isDefault: false });
      await manager.update(WorkSchedule, { id, organizationId }, { isDefault: true });
    });
    return this.listSchedules(organizationId);
  }

  /** Xoa lich khong phai mac dinh; nguoi/phong dang gan lich nay quay ve lich ke thua/mac dinh. */
  async deleteSchedule(organizationId: string, id: string) {
    await this.dataSource.transaction(async (manager) => {
      const schedule = await manager.findOne(WorkSchedule, { where: { id, organizationId } });
      if (!schedule) throw new NotFoundException({ message: 'Không tìm thấy lịch làm việc', errorCode: ERROR_CODES.WORK_SCHEDULE_NOT_FOUND });
      if (schedule.isDefault) throw scheduleInvalid('Không xoá được lịch mặc định - hãy chọn lịch mặc định khác trước');
      await manager.delete(WorkScheduleAssignment, { organizationId, scheduleId: id });
      await manager.delete(WorkSchedule, { id, organizationId });
    });
    return this.listSchedules(organizationId);
  }

  async assignSchedule(organizationId: string, dto: AssignScheduleDto) {
    const repo = this.dataSource.getRepository(WorkScheduleAssignment);
    if (!dto.scheduleId) {
      await repo.delete({ organizationId, targetType: dto.targetType, targetId: dto.targetId });
    } else {
      if (!(await this.dataSource.getRepository(WorkSchedule).exists({ where: { id: dto.scheduleId, organizationId } }))) {
        throw new NotFoundException({ message: 'Không tìm thấy lịch làm việc', errorCode: ERROR_CODES.WORK_SCHEDULE_NOT_FOUND });
      }
      await repo.upsert({ organizationId, targetType: dto.targetType, targetId: dto.targetId, scheduleId: dto.scheduleId }, ['organizationId', 'targetType', 'targetId']);
    }
    return this.listSchedules(organizationId);
  }

  // ---------------------------------------------------------------- ca
  listShifts(organizationId: string) {
    return this.dataSource.getRepository(Shift).find({ where: { organizationId }, order: { startTime: 'ASC', code: 'ASC' } });
  }

  async saveShift(organizationId: string, id: string | null, dto: SaveShiftDto) {
    const repo = this.dataSource.getRepository(Shift);
    const shift = id ? await repo.findOne({ where: { id, organizationId } }) : repo.create({ organizationId, breakMinutes: 0, lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0, isActive: true });
    if (!shift) throw new NotFoundException({ message: 'Không tìm thấy ca làm việc', errorCode: ERROR_CODES.SHIFT_NOT_FOUND });
    for (const field of SHIFT_FIELDS) {
      if (dto[field] !== undefined) (shift as unknown as Record<string, unknown>)[field] = typeof dto[field] === 'string' ? (dto[field] as string).trim() : dto[field];
    }
    const message = findShiftError(shift);
    if (message) throw shiftInvalid(message);
    try {
      return await repo.save(shift);
    } catch (err) {
      if ((err as { code?: string }).code === '23505' || (err as { driverError?: { code?: string } }).driverError?.code === '23505') throw shiftInvalid('Ký hiệu ca đã được dùng');
      throw err;
    }
  }

  /** Ca da tung duoc xep thi khong xoa (giu lich su cong) - tat ca thay vi xoa. */
  async deleteShift(organizationId: string, id: string) {
    const used = await this.dataSource.getRepository(ShiftAssignment).count({ where: { organizationId, shiftId: id } });
    if (used > 0) {
      throw new ConflictException({ message: `Ca đã được xếp ${used} lượt - hãy tắt ca thay vì xoá`, errorCode: ERROR_CODES.SHIFT_IN_USE, errorParams: { count: used } });
    }
    await this.dataSource.getRepository(Shift).delete({ id, organizationId });
  }

  // ---------------------------------------------------------------- bang xep ca
  async getRoster(organizationId: string, from: string, to: string, caller: ScopeCaller, onlySelf = false) {
    this.assertRange(from, to);
    const scope = onlySelf ? [caller.userId] : await resolveScopeUserIds(this.dataSource, organizationId, caller);
    const where = { organizationId, workDate: Between(from, to), ...(scope ? { userId: In(scope) } : {}) };
    const rows = await this.dataSource.getRepository(ShiftAssignment).find({ where, order: { workDate: 'ASC' } });
    return rows.map(({ userId, workDate, shiftId }) => ({ userId, workDate, shiftId }));
  }

  async saveRoster(organizationId: string, entries: RosterEntryDto[], caller: ScopeCaller) {
    if (entries.length === 0) return { saved: 0 };
    const scope = await resolveScopeUserIds(this.dataSource, organizationId, caller);
    const userIds = [...new Set(entries.map((entry) => entry.userId))];
    if (scope && userIds.some((userId) => !scope.includes(userId))) {
      throw new ForbiddenException({ message: 'Có nhân viên ngoài phạm vi phòng ban của bạn', errorCode: ERROR_CODES.DEPARTMENT_SCOPE_FORBIDDEN });
    }
    const members = await this.dataSource.getRepository(DimUser).count({ where: { organizationId, userId: In(userIds) } });
    if (members !== userIds.length) throw shiftInvalid('Có nhân viên không thuộc tổ chức');
    const shiftIds = [...new Set(entries.map((entry) => entry.shiftId).filter((value): value is string => !!value && value !== 'DEFAULT'))];
    const shifts = shiftIds.length ? await this.dataSource.getRepository(Shift).find({ where: { organizationId, id: In(shiftIds) } }) : [];
    if (shifts.length !== shiftIds.length || shifts.some((shift) => !shift.isActive)) throw shiftInvalid('Có ca không tồn tại hoặc đang tắt');
    const dates = entries.map((entry) => entry.workDate).sort();
    this.assertRange(dates[0], dates[dates.length - 1]);

    await this.dataSource.transaction(async (manager) => {
      await this.periodLockService.assertOpen(organizationId, monthProbes(dates[0], dates[dates.length - 1]), manager);
      for (const entry of entries) {
        if (entry.shiftId === 'DEFAULT' || entry.shiftId === undefined) {
          await manager.delete(ShiftAssignment, { organizationId, userId: entry.userId, workDate: entry.workDate });
        } else {
          await manager.upsert(ShiftAssignment, { organizationId, userId: entry.userId, workDate: entry.workDate, shiftId: entry.shiftId ?? null }, ['organizationId', 'userId', 'workDate']);
        }
      }
    });
    return { saved: entries.length };
  }

  private assertRange(from: string, to: string): void {
    if (from > to || daysInclusive(from, to) > MAX_ROSTER_DAYS) throw shiftInvalid(`Khoảng ngày xếp ca tối đa ${MAX_ROSTER_DAYS} ngày`);
  }
}

