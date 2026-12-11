import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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

// 10/12/2026: DTO hoa don ban hang.

export class InvoiceLineDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên hàng hoá, dịch vụ không được để trống' })
  @MaxLength(500)
  description: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  @Max(1_000_000_000)
  quantity: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999)
  unitPrice: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  vatRate: number;
}

export class CreateInvoiceDto {
  @Matches(DATE_REGEX, { message: 'Ngày hoá đơn không hợp lệ (YYYY-MM-DD)' })
  invoiceDate: string;

  @IsOptional()
  @Matches(DATE_REGEX, { message: 'Hạn thanh toán không hợp lệ (YYYY-MM-DD)' })
  dueDate?: string;

  @IsUUID()
  partnerId: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Hoá đơn phải có ít nhất một dòng hàng' })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines: InvoiceLineDto[];

  @IsOptional()
  @Matches(/^\d{3,10}$/, { message: 'Tài khoản doanh thu không hợp lệ' })
  revenueAccount?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class UpdateInvoiceDto extends CreateInvoiceDto {}

export class InvoiceQueryDto {
  @IsOptional()
  @IsIn(['DRAFT', 'ISSUED', 'CANCELLED'])
  status?: string;

  @IsOptional()
  @IsIn(['manual', 'auto'])
  origin?: 'manual' | 'auto';

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @Matches(DATE_REGEX)
  from?: string;

  @IsOptional()
  @Matches(DATE_REGEX)
  to?: string;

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

export class CancelInvoiceDto {
  @IsString()
  @IsNotEmpty({ message: 'Lý do huỷ không được để trống' })
  @MaxLength(500)
  reason: string;
}
