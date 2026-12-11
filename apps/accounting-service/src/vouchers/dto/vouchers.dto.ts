import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
  ValidateNested,
} from 'class-validator';
import { DATE_REGEX } from '../../chart/dto/chart.dto';

// 10/12/2026: DTO chung tu ke toan.

/** Loai chung tu nguoi dung tu lap (CLOSING chi do khoa so sinh ra). */
export const MANUAL_VOUCHER_TYPES = ['RECEIPT', 'PAYMENT', 'BANK_IN', 'BANK_OUT', 'SALES', 'PURCHASE', 'GENERAL'] as const;
export type ManualVoucherType = (typeof MANUAL_VOUCHER_TYPES)[number];

export class VoucherLineDto {
  @Matches(/^\d{3,10}$/, { message: 'Tài khoản Nợ không hợp lệ' })
  debitAccount: string;

  @Matches(/^\d{3,10}$/, { message: 'Tài khoản Có không hợp lệ' })
  creditAccount: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Số tiền không hợp lệ' })
  @Min(0.01)
  @Max(999_999_999_999_999)
  amount: number;

  @IsOptional()
  @IsUUID()
  debitPartnerId?: string;

  @IsOptional()
  @IsUUID()
  creditPartnerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class CreateVoucherDto {
  @IsIn(MANUAL_VOUCHER_TYPES)
  type: ManualVoucherType;

  @Matches(DATE_REGEX, { message: 'Ngày chứng từ không hợp lệ (YYYY-MM-DD)' })
  date: string;

  @IsString()
  @IsNotEmpty({ message: 'Diễn giải không được để trống' })
  @MaxLength(500)
  description: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsUUID()
  invoiceId?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Chứng từ phải có ít nhất một dòng định khoản' })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => VoucherLineDto)
  lines: VoucherLineDto[];

  /** Ghi so ngay sau khi luu. */
  @IsOptional()
  @IsBoolean()
  post?: boolean;
}

export class UpdateVoucherDto extends CreateVoucherDto {}

export class VoucherQueryDto {
  @IsOptional()
  @IsIn(['DRAFT', 'POSTED', 'VOID', 'DISMISSED'])
  status?: string;

  @IsOptional()
  @IsIn([...MANUAL_VOUCHER_TYPES, 'CLOSING'])
  type?: string;

  /** manual = chung tu nhap tay; auto = chung tu he thong sinh (hoa don, kho, CRM, luong, ngan hang, ket chuyen). */
  @IsOptional()
  @IsIn(['manual', 'auto'])
  origin?: 'manual' | 'auto';

  @IsOptional()
  @Matches(DATE_REGEX)
  from?: string;

  @IsOptional()
  @Matches(DATE_REGEX)
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit = 50;
}

export class VoidVoucherDto {
  @IsString()
  @IsNotEmpty({ message: 'Lý do huỷ không được để trống' })
  @MaxLength(500)
  reason: string;
}
