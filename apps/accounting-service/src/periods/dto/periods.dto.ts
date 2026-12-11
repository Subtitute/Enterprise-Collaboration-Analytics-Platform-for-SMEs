import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsNumber, IsOptional, IsUUID, Matches, Max, Min, ValidateNested } from 'class-validator';
import { DATE_REGEX } from '../../chart/dto/chart.dto';

// 10/12/2026: DTO ky ke toan va so du dau ky.

export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export class OpeningLineDto {
  @Matches(/^\d{3,10}$/, { message: 'Tài khoản không hợp lệ' })
  accountCode: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999_999)
  debit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999_999)
  credit?: number;
}

export class OpeningBalancesDto {
  @Matches(DATE_REGEX, { message: 'Ngày không hợp lệ (YYYY-MM-DD)' })
  date: string;

  @IsArray()
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => OpeningLineDto)
  lines: OpeningLineDto[];
}
