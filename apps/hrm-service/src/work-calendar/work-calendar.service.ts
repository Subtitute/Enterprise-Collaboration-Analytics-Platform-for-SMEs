import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { CalendarEventType, ERROR_CODES } from '@app/common-dto';
import { CalendarEvent } from '../entities/calendar-event.entity';
import { WorkSchedule } from '../entities/work-schedule.entity';
import { WorkScheduleAssignment } from '../entities/work-schedule-assignment.entity';
import { Shift } from '../entities/shift.entity';
import { ShiftAssignment } from '../entities/shift-assignment.entity';
import { DimUser } from '../entities/dim-user.entity';
import { DimDepartment } from '../entities/dim-department.entity';
import { UpdateWorkScheduleDto } from './dto/update-work-schedule.dto';
import {
  CalendarBook,
  CalendarBookEvent,
  HolidayEntry,
  ShiftRule,
  buildCalendarBook,
  computeHoursPerDay,
  countWorkingDays,
  daysInclusive,
  findWorkScheduleError,
  listHolidays,
} from './work-calendar.util';

const MAX_RANGE_DAYS = 366;
const SCHEDULE_FIELDS = ['workingWeekdays', 'workStart', 'workEnd', 'lateGraceMinutes', 'earlyLeaveGraceMinutes', 'breakMinutes'] as const;

export type WorkScheduleView = WorkSchedule & { hoursPerDay: number };

/** 04/11/2026: lich lam viec cua to chuc va bo tra cuu ngay dung chung cho don nghi, so du phep, bang cong. */
@Injectable()
export class WorkCalendarService {
  constructor(
    @InjectRepository(WorkSchedule) private readonly scheduleRepo: Repository<WorkSchedule>,
    @InjectRepository(CalendarEvent) private readonly calendarEventRepo: Repository<CalendarEvent>,
  ) {}

  /**
   * Lich mac dinh cua to chuc (tu tao o lan doc dau tien).
   * 11/12/2026: nhieu lich/to chuc - lay lich isDefault; to chuc cu co 1 lich chua danh dau thi danh dau no la mac dinh.
   * Tao moi trong giao dich co khoa theo to chuc (khong con rang buoc unique de chan tao trung).
   */
  async getOrCreateSchedule(organizationId: string): Promise<WorkSchedule> {
    const existing =
      (await this.scheduleRepo.findOne({ where: { organizationId, isDefault: true } })) ??
      (await this.scheduleRepo.findOne({ where: { organizationId }, order: { createdAt: 'ASC' } }));
    if (existing) {
      if (!existing.isDefault) {
        existing.isDefault = true;
        await this.scheduleRepo.save(existing);
      }
      return existing;
    }
    return this.scheduleRepo.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`work-schedule:${organizationId}`]);
      const raced = await manager.findOne(WorkSchedule, { where: { organizationId, isDefault: true } });
      return raced ?? manager.save(manager.create(WorkSchedule, { organizationId, isDefault: true }));
    });
  }

  async getSchedule(organizationId: string): Promise<WorkScheduleView> {
    return this.toView(await this.getOrCreateSchedule(organizationId));
  }

  async updateSchedule(organizationId: string, dto: UpdateWorkScheduleDto): Promise<WorkScheduleView> {
    const schedule = await this.getOrCreateSchedule(organizationId);
    for (const field of SCHEDULE_FIELDS) {
      if (dto[field] !== undefined) (schedule as unknown as Record<string, unknown>)[field] = dto[field];
    }
    const message = findWorkScheduleError(schedule);
    if (message) throw new BadRequestException({ message, errorCode: ERROR_CODES.WORK_SCHEDULE_INVALID });

    schedule.workingWeekdays = [...schedule.workingWeekdays].sort((a, b) => a - b);
    return this.toView(await this.scheduleRepo.save(schedule));
  }

  /** Nap lich va cac ngay le/lam bu cham vao [from, to] 1 lan; `from`, `to` dang 'YYYY-MM-DD'. */
  async loadBook(organizationId: string, from: string, to: string): Promise<CalendarBook> {
    const schedule = await this.getOrCreateSchedule(organizationId);
    return buildCalendarBook(schedule, await this.loadEvents(organizationId, from, to), from, to);
  }

  async summarizeRange(organizationId: string, startDate: string, endDate: string, userId?: string): Promise<{ workingDays: number; holidays: HolidayEntry[] }> {
    const start = startDate.slice(0, 10);
    const end = endDate.slice(0, 10);
    if (start > end) {
      throw new BadRequestException({ message: 'Ngày bắt đầu không được sau ngày kết thúc', errorCode: ERROR_CODES.LEAVE_DATE_RANGE_INVALID });
    }
    if (daysInclusive(start, end) > MAX_RANGE_DAYS) {
      throw new BadRequestException({
        message: `Khoảng ngày tối đa ${MAX_RANGE_DAYS} ngày`,
        errorCode: ERROR_CODES.VALIDATION_INVALID,
        errorParams: { field: 'endDate' },
      });
    }
    // 11/12/2026: co userId thi dem theo lich rieng cua nguoi do.
    const book = userId ? await this.loadUserBook(organizationId, userId, start, end) : await this.loadBook(organizationId, start, end);
    return { workingDays: countWorkingDays(book, start, end), holidays: listHolidays(book, start, end) };
  }

  /**
   * 11/12/2026: lich rieng cua tung nguoi trong [from, to]: lich gan cho nguoi do, khong co thi lich cua phong ban (di
   * nguoc len phong cha), khong co thi lich mac dinh; cong them bang xep ca (ca hoac "nghi" theo ngay). Ngay le, lam bu
   * dung chung cho ca to chuc.
   */
  async loadUserBooks(organizationId: string, userIds: string[], from: string, to: string): Promise<Map<string, CalendarBook>> {
    const manager = this.scheduleRepo.manager;
    const defaultSchedule = await this.getOrCreateSchedule(organizationId);
    const ids = [...new Set(userIds)];
    const [schedules, assignments, users, departments, rosterRows, shifts, events] = await Promise.all([
      manager.find(WorkSchedule, { where: { organizationId } }),
      manager.find(WorkScheduleAssignment, { where: { organizationId } }),
      ids.length ? manager.find(DimUser, { where: { organizationId, userId: In(ids) } }) : Promise.resolve([]),
      manager.find(DimDepartment, { where: { organizationId } }),
      ids.length ? manager.find(ShiftAssignment, { where: { organizationId, userId: In(ids), workDate: Between(from, to) } }) : Promise.resolve([]),
      manager.find(Shift, { where: { organizationId } }),
      this.loadEvents(organizationId, from, to),
    ]);
    const scheduleById = new Map(schedules.map((schedule) => [schedule.id, schedule]));
    const byUser = new Map(assignments.filter((item) => item.targetType === 'USER').map((item) => [item.targetId, item.scheduleId]));
    const byDepartment = new Map(assignments.filter((item) => item.targetType === 'DEPARTMENT').map((item) => [item.targetId, item.scheduleId]));
    const parentOf = new Map(departments.map((department) => [department.departmentId, department.parentId]));
    const departmentOf = new Map(users.map((user) => [user.userId, user.departmentId]));
    const shiftById = new Map<string, ShiftRule>(shifts.map((shift) => [shift.id, shift]));

    const scheduleFor = (userId: string): WorkSchedule => {
      const own = byUser.get(userId);
      if (own && scheduleById.has(own)) return scheduleById.get(own)!;
      const seen = new Set<string>();
      for (let department = departmentOf.get(userId) ?? null; department && !seen.has(department); department = parentOf.get(department) ?? null) {
        seen.add(department);
        const assigned = byDepartment.get(department);
        if (assigned && scheduleById.has(assigned)) return scheduleById.get(assigned)!;
      }
      return defaultSchedule;
    };

    const books = new Map<string, CalendarBook>();
    const plain = new Map<string, CalendarBook>();
    for (const userId of ids) {
      const schedule = scheduleFor(userId);
      const rows = rosterRows.filter((row) => row.userId === userId);
      if (rows.length === 0) {
        if (!plain.has(schedule.id)) plain.set(schedule.id, buildCalendarBook(schedule, events, from, to));
        books.set(userId, plain.get(schedule.id)!);
        continue;
      }
      const roster = new Map<string, ShiftRule | null>(rows.map((row) => [row.workDate, row.shiftId ? shiftById.get(row.shiftId) ?? null : null]));
      books.set(userId, buildCalendarBook(schedule, events, from, to, roster));
    }
    return books;
  }

  async loadUserBook(organizationId: string, userId: string, from: string, to: string): Promise<CalendarBook> {
    return (await this.loadUserBooks(organizationId, [userId], from, to)).get(userId)!;
  }

  private loadEvents(organizationId: string, from: string, to: string): Promise<CalendarBookEvent[]> {
    return this.calendarEventRepo.find({
      where: {
        organizationId,
        type: In([CalendarEventType.HOLIDAY, CalendarEventType.MAKEUP_WORKDAY]),
        startDate: LessThanOrEqual(to),
        endDate: MoreThanOrEqual(from),
      },
      order: { startDate: 'ASC' },
    });
  }

  private toView(schedule: WorkSchedule): WorkScheduleView {
    return { ...schedule, hoursPerDay: computeHoursPerDay(schedule) };
  }
}
