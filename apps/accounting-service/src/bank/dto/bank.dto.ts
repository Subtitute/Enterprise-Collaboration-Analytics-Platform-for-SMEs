import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { DATE_REGEX } from '../../chart/dto/chart.dto';

// 10/12/2026: DTO ngan hang va doi soat sao ke.

export class CreateBankAccountDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên tài khoản không được để trống' })
  @MaxLength(100)
  name: string;

  @Matches(/^[0-9A-Za-z-]{4,40}$/, { message: 'Số tài khoản không hợp lệ' })
  accountNumber: string;

  @IsString()
  @IsNotEmpty({ message: 'Tên ngân hàng không được để trống' })
  @MaxLength(100)
  bankName: string;

  @Matches(/^112\d*$/, { message: 'Tài khoản kế toán phải là tài khoản tiền gửi (112...)' })
  ledgerAccount: string;
}

export class UpdateBankAccountDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  bankName?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ImportStatementDto {
  @IsUUID()
  bankAccountId: string;

  /** Noi dung tep CSV (web doc tep va gui chuoi; toi da ~1 MB). */
  @IsString()
  @IsNotEmpty({ message: 'Tệp sao kê trống' })
  @MaxLength(1_000_000)
  content: string;
}

export class StatementQueryDto {
  @IsUUID()
  bankAccountId: string;

  @IsOptional()
  @IsIn(['UNMATCHED', 'MATCHED', 'IGNORED'])
  status?: string;

  @IsOptional()
  @Matches(DATE_REGEX)
  from?: string;

  @IsOptional()
  @Matches(DATE_REGEX)
  to?: string;
}

export class MatchLineDto {
  @IsUUID()
  voucherId: string;
}

export class CreateVoucherFromLineDto {
  /** Tai khoan doi ung, vd 131 (khach tra tien), 331 (tra NCC), 6422 (phi ngan hang), 515 (lai tien gui). */
  @Matches(/^\d{3,10}$/, { message: 'Tài khoản đối ứng không hợp lệ' })
  counterAccount: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsUUID()
  invoiceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
