import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Max, Min, ValidateNested } from 'class-validator';

// 10/12/2026: DTO quy trinh ban hang va giai doan.
export class StageInputDto {
  @IsString({ message: 'Tên giai đoạn không hợp lệ' })
  @IsNotEmpty({ message: 'Tên giai đoạn không được để trống' })
  @MaxLength(80, { message: 'Tên giai đoạn tối đa 80 ký tự' })
  name: string;

  @Type(() => Number)
  @IsInt({ message: 'Xác suất chốt phải là số nguyên' })
  @Min(0, { message: 'Xác suất chốt từ 0 đến 100' })
  @Max(100, { message: 'Xác suất chốt từ 0 đến 100' })
  probability: number;
}

export class CreatePipelineDto {
  @IsString({ message: 'Tên quy trình không hợp lệ' })
  @IsNotEmpty({ message: 'Tên quy trình không được để trống' })
  @MaxLength(120, { message: 'Tên quy trình tối đa 120 ký tự' })
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Quy trình cần ít nhất 1 giai đoạn đang theo' })
  @ArrayMaxSize(15, { message: 'Quy trình tối đa 15 giai đoạn đang theo' })
  @ValidateNested({ each: true })
  @Type(() => StageInputDto)
  stages: StageInputDto[];
}

export class UpdatePipelineDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên quy trình không được để trống' })
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateStageDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên giai đoạn không được để trống' })
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  probability?: number;
}

export class ReorderStagesDto {
  @IsArray()
  @IsUUID('4', { each: true })
  stageIds: string[];
}

export class RemoveStageQueryDto {
  @IsOptional()
  @IsUUID('4', { message: 'Giai đoạn đích không hợp lệ' })
  moveTo?: string;
}
