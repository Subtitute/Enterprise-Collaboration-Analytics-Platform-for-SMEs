import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** Body cho PATCH /leave-policy - chi Org Admin (PERMISSIONS.ORG_MANAGE) duoc cau hinh. */
export class UpdateLeavePolicyDto {
  @IsOptional()
  @IsInt({ message: 'Số ngày phép cơ bản phải là số nguyên' })
  @Min(0, { message: 'Số ngày phép cơ bản không được âm' })
  @Max(60, { message: 'Số ngày phép cơ bản không hợp lý (tối đa 60)' })
  baseDaysPerYear?: number;

  @IsOptional()
  @IsInt({ message: 'Số năm thâm niên mỗi lần cộng phép phải là số nguyên' })
  @Min(1, { message: 'Số năm thâm niên mỗi lần cộng phép phải ít nhất là 1' })
  @Max(20, { message: 'Số năm thâm niên mỗi lần cộng phép không hợp lý (tối đa 20)' })
  seniorityYearsPerBonusDay?: number;

  // 10/12/2026: tran gio lam them, khong vuot muc luat cho phep (40 gio/thang, 300 gio/nam).
  @IsOptional()
  @IsInt({ message: 'Trần giờ làm thêm theo tháng phải là số nguyên' })
  @Min(1, { message: 'Trần giờ làm thêm theo tháng phải ít nhất 1 giờ' })
  @Max(40, { message: 'Trần giờ làm thêm theo tháng tối đa 40 giờ (Bộ luật Lao động 2019)' })
  overtimeMonthlyCapHours?: number;

  @IsOptional()
  @IsInt({ message: 'Trần giờ làm thêm theo năm phải là số nguyên' })
  @Min(1, { message: 'Trần giờ làm thêm theo năm phải ít nhất 1 giờ' })
  @Max(300, { message: 'Trần giờ làm thêm theo năm tối đa 300 giờ (Bộ luật Lao động 2019)' })
  overtimeYearlyCapHours?: number;
}
