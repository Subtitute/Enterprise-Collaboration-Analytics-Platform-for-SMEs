import { IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { DATA_SCOPES, DataScope } from '@app/common-dto';

/** 08/12/2026: doanh nghiep tu tao vai tro (Ke toan, Thu kho...) - ten, mo ta, pham vi du lieu, tap quyen. */
export class CreateRoleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string | null;

  @IsIn(DATA_SCOPES as DataScope[])
  dataScope: DataScope;

  @IsArray()
  @IsString({ each: true })
  permissionKeys: string[];
}

/** 08/12/2026: doi ten/mo ta/pham vi; tap quyen van sua qua PATCH /roles/:id/permissions. */
export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string | null;

  @IsOptional()
  @IsIn(DATA_SCOPES as DataScope[])
  dataScope?: DataScope;
}
