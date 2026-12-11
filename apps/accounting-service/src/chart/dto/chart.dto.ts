import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartnerKind } from '../../entities/partner.entity';

// 10/12/2026: DTO danh muc ke toan (tai khoan, doi tuong cong no, cau hinh).

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const BALANCE_SIDES = ['DEBIT', 'CREDIT', 'BOTH', 'NONE'] as const;

export class CreateAccountDto {
  @Matches(/^\d{3,10}$/, { message: 'Số hiệu tài khoản gồm 3 đến 10 chữ số' })
  code: string;

  @IsString()
  @IsNotEmpty({ message: 'Tên tài khoản không được để trống' })
  @MaxLength(200)
  name: string;

  @IsIn(BALANCE_SIDES)
  balanceSide: (typeof BALANCE_SIDES)[number];

  @IsOptional()
  @IsBoolean()
  tracksPartner?: boolean;
}

export class UpdateAccountDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsIn(BALANCE_SIDES)
  balanceSide?: (typeof BALANCE_SIDES)[number];

  @IsOptional()
  @IsBoolean()
  tracksPartner?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreatePartnerDto {
  @IsOptional()
  @Matches(/^[A-Za-z0-9._-]{1,30}$/, { message: 'Mã đối tượng chỉ gồm chữ, số, dấu chấm, gạch (tối đa 30 ký tự)' })
  code?: string;

  @IsString()
  @IsNotEmpty({ message: 'Tên đối tượng không được để trống' })
  @MaxLength(255)
  name: string;

  @IsEnum(PartnerKind)
  kind: PartnerKind;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email?: string;
}

export class UpdatePartnerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsEnum(PartnerKind)
  kind?: PartnerKind;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PartnerQueryDto {
  @IsOptional()
  @IsEnum(PartnerKind)
  kind?: PartnerKind;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bankInfo?: string;

  @IsOptional()
  @Matches(/^[A-Za-z0-9/-]{1,20}$/, { message: 'Ký hiệu hoá đơn chỉ gồm chữ, số, "/", "-" (tối đa 20 ký tự)' })
  invoiceSeries?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  defaultVatRate?: number;

  @IsOptional()
  @Matches(DATE_REGEX, { message: 'Ngày không hợp lệ (YYYY-MM-DD)' })
  openingDate?: string;

  @IsOptional()
  @IsObject()
  accountMapping?: Record<string, string>;
}
