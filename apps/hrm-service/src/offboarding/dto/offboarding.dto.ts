import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { OffboardingStatus } from '../../entities/offboarding-request.entity';
import { DATE_REGEX } from '../../payroll/dto/payroll.dto';

/** 10/12/2026: DTO quy trinh nghi viec (don -> duyet -> ban giao -> chot luong cuoi). */

export class CreateOffboardingDto {
  /** Bo trong = chinh nguoi goi nop don; nhan su lap thay can quyen OFFBOARDING_APPROVE. */
  @IsOptional()
  @IsUUID('4', { message: 'Mã nhân viên không hợp lệ' })
  userId?: string;

  @Matches(DATE_REGEX, { message: 'Ngày nghỉ dự kiến phải có dạng YYYY-MM-DD' })
  requestedLastDay: string;

  @IsString()
  @IsNotEmpty({ message: 'Lý do nghỉ việc không được để trống' })
  @MaxLength(2000)
  reason: string;
}

export class HandoverItemDto {
  @IsString()
  @IsNotEmpty({ message: 'Nội dung bàn giao không được để trống' })
  @MaxLength(200)
  title: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4', { message: 'Người nhận bàn giao không hợp lệ' })
  assigneeId?: string | null;

  @IsBoolean()
  done: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class ApproveOffboardingDto {
  @IsOptional()
  @Matches(DATE_REGEX, { message: 'Ngày làm việc cuối phải có dạng YYYY-MM-DD' })
  lastWorkingDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => HandoverItemDto)
  handoverItems?: HandoverItemDto[];
}

export class RejectOffboardingDto {
  @IsString()
  @IsNotEmpty({ message: 'Lý do từ chối không được để trống' })
  @MaxLength(2000)
  note: string;
}

export class UpdateHandoverDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => HandoverItemDto)
  items: HandoverItemDto[];
}

export class UpdateSettlementDto {
  @IsNumber()
  @Min(0)
  @Max(10_000_000_000)
  severanceAmount: number;

  @IsNumber()
  @Min(0)
  @Max(366)
  unusedLeaveDays: number;

  @IsNumber()
  @Min(0)
  @Max(10_000_000_000)
  unusedLeaveAmount: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class OffboardingQueryDto {
  @IsOptional()
  @IsEnum(OffboardingStatus, { message: 'Trạng thái không hợp lệ' })
  status?: OffboardingStatus;
}
