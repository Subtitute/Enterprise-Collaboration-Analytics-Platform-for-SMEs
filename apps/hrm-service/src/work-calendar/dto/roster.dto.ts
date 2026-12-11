import { Type } from 'class-transformer';
import { Allow, ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';
import { UpdateWorkScheduleDto } from './update-work-schedule.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// 11/12/2026: nhieu lich lam viec, ca va bang xep ca.
export class SaveWorkScheduleDto extends UpdateWorkScheduleDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

export class AssignScheduleDto {
  @IsIn(['DEPARTMENT', 'USER'], { message: 'Đối tượng gán lịch không hợp lệ' })
  targetType: 'DEPARTMENT' | 'USER';

  @IsUUID('4', { message: 'Đối tượng gán lịch không hợp lệ' })
  targetId: string;

  /** null = bo gan (dung lich ke thua/mac dinh). */
  @IsOptional()
  @IsUUID('4', { message: 'Lịch làm việc không hợp lệ' })
  scheduleId?: string | null;
}

/** Kiem tra tap trung o findShiftError() (SHIFT_INVALID). */
export class SaveShiftDto {
  @Allow() name?: string;
  @Allow() code?: string;
  @Allow() startTime?: string;
  @Allow() endTime?: string;
  @Allow() breakMinutes?: number;
  @Allow() lateGraceMinutes?: number;
  @Allow() earlyLeaveGraceMinutes?: number;
  @Allow() isActive?: boolean;
}

export class RosterEntryDto {
  @IsUUID('4', { message: 'Nhân viên không hợp lệ' })
  userId: string;

  @Matches(DATE, { message: 'Ngày phải có dạng YYYY-MM-DD' })
  workDate: string;

  /** id ca; null = nghi; 'DEFAULT' = bo xep (theo lich). */
  @IsOptional()
  @IsString()
  shiftId?: string | null;
}

export class SaveRosterDto {
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => RosterEntryDto)
  entries: RosterEntryDto[];
}

export class RosterQueryDto {
  @Matches(DATE, { message: 'Ngày phải có dạng YYYY-MM-DD' })
  from: string;

  @Matches(DATE, { message: 'Ngày phải có dạng YYYY-MM-DD' })
  to: string;
}
