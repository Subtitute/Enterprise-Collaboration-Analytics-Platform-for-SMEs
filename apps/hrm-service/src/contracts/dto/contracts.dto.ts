import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { LaborContractType } from '../../entities/labor-contract.entity';
import { DATE_REGEX } from '../../payroll/dto/payroll.dto';

/** 10/12/2026: DTO hop dong lao dong va phu luc. */

const MAX_SALARY = 10_000_000_000;

export class AllowanceDto {
  @Matches(/^PC_[A-Z0-9_]{1,40}$/, { message: 'Mã phụ cấp phải bắt đầu bằng PC_, chỉ gồm chữ in hoa, số và dấu gạch dưới' })
  code: string;

  @IsString()
  @IsNotEmpty({ message: 'Tên phụ cấp không được để trống' })
  @MaxLength(100)
  name: string;

  @IsNumber({}, { message: 'Số tiền phụ cấp phải là số' })
  @Min(0)
  @Max(MAX_SALARY)
  amount: number;
}

export class CreateContractDto {
  @IsUUID('4', { message: 'Mã nhân viên không hợp lệ' })
  userId: string;

  @IsString()
  @IsNotEmpty({ message: 'Số hợp đồng không được để trống' })
  @MaxLength(50)
  contractNumber: string;

  @IsEnum(LaborContractType, { message: 'Loại hợp đồng không hợp lệ' })
  type: LaborContractType;

  @Matches(DATE_REGEX, { message: 'Ngày bắt đầu phải có dạng YYYY-MM-DD' })
  startDate: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DATE_REGEX, { message: 'Ngày kết thúc phải có dạng YYYY-MM-DD' })
  endDate?: string | null;

  @IsNumber({}, { message: 'Lương cơ bản phải là số' })
  @Min(1)
  @Max(MAX_SALARY)
  baseSalary: number;

  @IsNumber({}, { message: 'Lương đóng bảo hiểm phải là số' })
  @Min(0)
  @Max(MAX_SALARY)
  insuranceSalary: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AllowanceDto)
  allowances?: AllowanceDto[];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4', { message: 'Mã tài liệu không hợp lệ' })
  documentId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class UpdateContractDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  contractNumber?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4', { message: 'Mã tài liệu không hợp lệ' })
  documentId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class CreateAppendixDto {
  @IsString()
  @IsNotEmpty({ message: 'Số phụ lục không được để trống' })
  @MaxLength(50)
  appendixNumber: string;

  @Matches(DATE_REGEX, { message: 'Ngày hiệu lực phải có dạng YYYY-MM-DD' })
  effectiveDate: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(MAX_SALARY)
  baseSalary?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_SALARY)
  insuranceSalary?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AllowanceDto)
  allowances?: AllowanceDto[];

  @IsOptional()
  @Matches(DATE_REGEX, { message: 'Ngày kết thúc mới phải có dạng YYYY-MM-DD' })
  endDate?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Mã tài liệu không hợp lệ' })
  documentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class TerminateContractDto {
  @Matches(DATE_REGEX, { message: 'Ngày chấm dứt phải có dạng YYYY-MM-DD' })
  terminatedOn: string;

  @IsString()
  @IsNotEmpty({ message: 'Lý do chấm dứt không được để trống' })
  @MaxLength(2000)
  reason: string;
}

export class ContractQueryDto {
  @IsOptional()
  @IsUUID('4', { message: 'Mã nhân viên không hợp lệ' })
  userId?: string;

  @IsOptional()
  @IsIn(['UPCOMING', 'ACTIVE', 'EXPIRED', 'TERMINATED'])
  state?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  expiringWithinDays?: number;
}
