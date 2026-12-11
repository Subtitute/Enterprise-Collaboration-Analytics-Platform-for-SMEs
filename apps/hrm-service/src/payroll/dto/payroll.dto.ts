import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { SalaryComponentKind } from '../../entities/salary-component.entity';

/** 10/12/2026: DTO cua module tinh luong (ky luong, phieu luong, tham so, thanh phan, ho so thue). */

export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CODE_REGEX = /^[A-Z][A-Z0-9_]{1,59}$/;
const CODE_MESSAGE = 'Mã chỉ gồm chữ in hoa không dấu, số và dấu gạch dưới, bắt đầu bằng chữ cái';

export class CreatePayrollRunDto {
  @Matches(MONTH_REGEX, { message: 'Tháng phải có dạng YYYY-MM' })
  month: string;
}

export class UpdatePayslipInputsDto {
  @IsNumber({}, { message: 'Thưởng phải là số' })
  @Min(0)
  @Max(10_000_000_000)
  bonus: number;

  @IsNumber({}, { message: 'Khấu trừ khác phải là số' })
  @Min(0)
  @Max(10_000_000_000)
  otherDeduction: number;
}

export class CreatePayrollParameterDto {
  @Matches(CODE_REGEX, { message: CODE_MESSAGE })
  code: string;

  @Matches(DATE_REGEX, { message: 'Ngày hiệu lực phải có dạng YYYY-MM-DD' })
  effectiveFrom: string;

  @IsNumber({}, { message: 'Giá trị phải là số' })
  value: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdatePayrollParameterDto {
  @IsOptional()
  @IsNumber({}, { message: 'Giá trị phải là số' })
  value?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class CreateSalaryComponentDto {
  @Matches(CODE_REGEX, { message: CODE_MESSAGE })
  code: string;

  @IsString()
  @IsNotEmpty({ message: 'Tên thành phần không được để trống' })
  @MaxLength(150)
  name: string;

  @IsEnum(SalaryComponentKind, { message: 'Loại thành phần không hợp lệ' })
  kind: SalaryComponentKind;

  @IsString()
  @IsNotEmpty({ message: 'Công thức không được để trống' })
  @MaxLength(1000)
  formula: string;

  @IsOptional()
  @IsBoolean()
  taxable?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateSalaryComponentDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsEnum(SalaryComponentKind, { message: 'Loại thành phần không hợp lệ' })
  kind?: SalaryComponentKind;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  formula?: string;

  @IsOptional()
  @IsBoolean()
  taxable?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpsertPayrollProfileDto {
  @IsInt({ message: 'Số người phụ thuộc phải là số nguyên' })
  @Min(0)
  @Max(20)
  dependents: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\d{10}(\d{3})?$/, { message: 'Mã số thuế gồm 10 hoặc 13 chữ số' })
  taxCode?: string | null;
}
